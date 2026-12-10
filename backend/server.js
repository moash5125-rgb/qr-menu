const express = require('express');
const cors = require('cors');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const WebSocket = require('ws');
const multer = require('multer');
const QRCode = require('qrcode');
const nodemailer = require('nodemailer');

const {
  db,
  ensureReady,
  getSettings,
  setSetting,
  bumpSyncVersion,
  hashPassword,
  verifyPassword
} = require('./database');
const EscPosPrinterService = require('./services/esc_pos_service');
const AshrafcasioBridge = require('./services/ashrafcasio_bridge');
const {
  parseJsonMenu,
  parseSpreadsheetMenu,
  parsePdfMenu,
  parseImageMenu,
  parseMenuTextToItems,
  buildSampleSpreadsheet,
  commitMenuToDb
} = require('./services/menu_importer');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);

let server = null;
let wss = null;
if (!IS_VERCEL) {
  server = http.createServer(app);
  wss = new WebSocket.Server({ server });
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ event: 'CONNECTED', message: 'SaliS Dine WebSocket Connected' }));
  });
}

const uploadDir = path.join(__dirname, '..', 'public', 'images');
if (!IS_VERCEL && !fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const memUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });

// Middlewares
app.use(cors());
app.use(express.json({ limit: '15mb' }));

// Single-Link SPA redirects & static files served immediately without waiting on DB cold-start
app.get('/admin.html', (req, res) => res.redirect('/#admin'));
app.get('/kds.html', (req, res) => res.redirect('/#kds'));
app.get('/orders', (req, res) => res.redirect('/#kds'));
app.get('/games.html', (req, res) => res.redirect('/#arcade'));

app.use(express.static(path.join(__dirname, '..', 'public')));

// Ensure self-healing DB readiness on API requests only
app.use('/api', async (req, res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    res.status(503).json({
      success: false,
      error: 'تعذر الاتصال المؤقت بقاعدة البيانات — يرجى المحاولة مرة أخرى',
      details: err.message
    });
  }
});

// ================= SECURITY & SETTINGS HELPERS ================= //
const AUTH_COOKIE = 'salis_adm';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const loginAttempts = new Map();
let cachedSessionSecret = process.env.SESSION_SECRET || '';

async function getSessionSecret() {
  if (cachedSessionSecret && cachedSessionSecret.length >= 32) return cachedSessionSecret;
  const settings = await getSettings();
  let secret = settings.session_secret;
  if (!secret || secret.length < 32) {
    secret = crypto.randomBytes(32).toString('hex');
    await setSetting('session_secret', secret);
  }
  cachedSessionSecret = secret;
  return secret;
}

const ashrafcasioBridge = new AshrafcasioBridge('127.0.0.1', 8888, false);
ensureReady()
  .then(async () => {
    const s = await getSettings();
    ashrafcasioBridge.updateConfig(
      s.ashrafcasio_ip || '127.0.0.1',
      parseInt(s.ashrafcasio_port || '8888', 10),
      !IS_VERCEL && s.ashrafcasio_sync_enabled === '1'
    );
  })
  .catch(() => {});

function sanitizeSettings(settingsObj) {
  const s = { ...(settingsObj || {}) };
  delete s.session_secret;
  delete s.legacy_menu_wiped_20261112;
  const hasGemini = Boolean(s.gemini_api_key && s.gemini_api_key.trim().length > 4);
  s.gemini_api_key = hasGemini ? '••••••••' : '';
  s.has_gemini_key = hasGemini;

  const hasSmtpPass = Boolean(s.smtp_pass && s.smtp_pass.trim().length > 0);
  s.smtp_pass = hasSmtpPass ? '••••••••' : '';
  s.has_smtp_pass = hasSmtpPass;
  return s;
}

function signSessionToken(username, role, secret) {
  const payload = Buffer.from(
    JSON.stringify({
      u: username,
      r: role || 'admin',
      exp: Date.now() + SESSION_TTL_MS
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseCookies(req) {
  const raw = req.headers?.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

async function getAuthenticatedAdmin(req) {
  const token = parseCookies(req)[AUTH_COOKIE];
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const secret = await getSessionSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || !parsed.u || !parsed.exp || Date.now() > parsed.exp) return null;
    const dbUser = await db.get(
      'SELECT id, username, role FROM admin_users WHERE username = ?',
      [parsed.u]
    );
    return dbUser ? { username: dbUser.username, role: dbUser.role } : null;
  } catch (_) {
    return null;
  }
}

function setAuthCookie(req, res, token) {
  const isHttps = Boolean(
    req.secure ||
      String(req.headers['x-forwarded-proto'] || '').includes('https') ||
      IS_VERCEL
  );
  const securePart = isHttps ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${AUTH_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${securePart}`
  );
}

function clearAuthCookie(req, res) {
  const isHttps = Boolean(
    req.secure ||
      String(req.headers['x-forwarded-proto'] || '').includes('https') ||
      IS_VERCEL
  );
  const securePart = isHttps ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${AUTH_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${securePart}`
  );
}

async function requireAdminAuth(req, res, next) {
  try {
    const admin = await getAuthenticatedAdmin(req);
    if (!admin) {
      return res.status(401).json({
        success: false,
        error: 'غير مصرح — يرجى تسجيل الدخول للإدارة / Unauthorized'
      });
    }
    req.adminUser = admin;
    next();
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function broadcast(event, data) {
  if (!wss) return;
  const payload = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  });
}

function safeParseOptions(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

async function buildEnrichedMenu() {
  const [categories, products, sizes, addons] = await Promise.all([
    db.all('SELECT * FROM categories ORDER BY sort_order ASC, id ASC'),
    db.all('SELECT * FROM products ORDER BY sort_order ASC, id ASC'),
    db.all('SELECT * FROM product_sizes ORDER BY id ASC'),
    db.all('SELECT * FROM product_addons ORDER BY id ASC')
  ]);

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const enrichProduct = (p) => {
    const cat = catMap.get(p.category_id);
    return {
      ...p,
      category: cat ? cat.name : 'Menu',
      category_ar: cat ? cat.name_ar || cat.name : 'القائمة',
      sizes: sizes.filter((s) => s.product_id === p.id),
      addons: addons.filter((a) => a.product_id === p.id),
      options: safeParseOptions(p.options_json),
      tags: p.tags ? String(p.tags).split(',').map((t) => t.trim()).filter(Boolean) : []
    };
  };

  const allProducts = products.map(enrichProduct);
  const activeCategories = categories.filter((c) => Number(c.is_active ?? 1) !== 0);
  const activeCatIds = new Set(activeCategories.map((c) => c.id));

  const menu = activeCategories.map((cat) => ({
    ...cat,
    products: allProducts.filter(
      (p) => p.category_id === cat.id && Number(p.is_available ?? 1) !== 0
    )
  }));

  const uncategorized = allProducts.filter(
    (p) => (!p.category_id || !activeCatIds.has(p.category_id)) && Number(p.is_available ?? 1) !== 0
  );
  if (uncategorized.length) {
    menu.push({
      id: 0,
      name: 'Menu',
      name_ar: 'القائمة',
      icon: 'restaurant_menu',
      sort_order: 9999,
      is_active: 1,
      products: uncategorized
    });
  }

  return { menu, allCategories: categories, allProducts };
}

function formatPhoneForWhatsapp(rawPhone = '') {
  let digits = String(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Normalize local Egyptian 01xxxxxxxxx -> 201xxxxxxxxx
  if (digits.length === 11 && digits.startsWith('01')) {
    digits = '2' + digits;
  }
  return digits;
}

function buildOrderSummaryText(order, settings) {
  const brand = settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine';
  const cur = settings.currency_ar || settings.currency || 'ج.م';
  const typeLabel =
    order.order_type === 'delivery'
      ? 'دليفري / توصيل'
      : order.order_type === 'takeaway'
      ? 'تيك أواي / استلام'
      : `داخل المطعم (طاولة ${order.table_number})`;

  const lines = [
    `طلب جديد - ${brand}`,
    `رقم الطلب: ${order.order_number}`,
    `نوع الطلب: ${typeLabel}`
  ];
  if (order.customer_name) lines.push(`العميل: ${order.customer_name}`);
  if (order.customer_phone) lines.push(`الهاتف: ${order.customer_phone}`);
  if (order.customer_address) lines.push(`العنوان: ${order.customer_address}`);
  lines.push('--- الأصناف ---');

  for (const item of order.items || []) {
    const qty = Number(item.quantity || 1);
    const name = item.product_name || item.name || '';
    const lineTotal = ((Number(item.unit_price ?? item.price) || 0) * qty).toFixed(2);
    lines.push(`• ${qty}x ${name} — ${lineTotal} ${cur}`);
    if (item.size_name) lines.push(`   الاختيارات: ${item.size_name}`);
    if (Array.isArray(item.addons) && item.addons.length) {
      lines.push(
        `   إضافات: ${item.addons.map((a) => a.name_ar || a.name).join('، ')}`
      );
    }
    if (item.notes) lines.push(`   ملاحظات: ${item.notes}`);
  }

  lines.push('---------------');
  const payMap = { cash: 'نقدي / كاش', card: 'فيزا / بطاقة بنكية', wallet: 'محفظة إلكترونية (فودافون كاش)', instapay: 'إنستاباي (InstaPay)' };
  lines.push(`وسيلة الدفع: ${payMap[order.payment_method] || payMap.cash}`);
  if (order.discount > 0) {
    lines.push(`الخصم: -${Number(order.discount).toFixed(2)} ${cur}`);
  }
  lines.push(`الإجمالي النهائي: ${Number(order.total).toFixed(2)} ${cur}`);
  if (order.notes) lines.push(`ملاحظة الطلب: ${order.notes}`);
  return lines.join('\n');
}

function getSmtpTransporter(settings) {
  const host = String(settings.smtp_host || process.env.SMTP_HOST || '').trim();
  const port = parseInt(settings.smtp_port || process.env.SMTP_PORT || '587', 10) || 587;
  const user = String(settings.smtp_user || process.env.SMTP_USER || '').trim();
  const pass = String(settings.smtp_pass || process.env.SMTP_PASS || '').trim();
  if (!host || !user || !pass) return null;
  return {
    user,
    transporter: nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 7000
    })
  };
}

function buildCustomerWhatsappUrl(order, statusText, settings) {
  const waNumber = formatPhoneForWhatsapp(order?.customer_phone || '');
  if (!waNumber) return '';
  const brand = settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine';
  const cur = settings.currency_ar || settings.currency || 'ج.م';
  const msg = [
    `مرحباً ${order.customer_name || 'عميلنا العزيز'} 💛`,
    `تحديث بخصوص طلبك رقم ${order.order_number} من ${brand}:`,
    `الحالة الحالية: *${statusText}*`,
    `الإجمالي: ${Number(order.total || 0).toFixed(2)} ${cur}`
  ].join('\n');
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
}

function buildStyledInvoiceEmailHtml(order, settings) {
  const brand = settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine';
  const cur = settings.currency_ar || settings.currency || 'ج.م';
  const payMap = { cash: 'نقدي / كاش', card: 'فيزا / بطاقة بنكية', wallet: 'محفظة إلكترونية (فودافون كاش)', instapay: 'إنستاباي (InstaPay)' };
  const typeMap = { delivery: 'توصيل / دليفري', takeaway: 'استلام / تيك أواي', dine_in: `داخل المطعم (طاولة ${order.table_number})` };
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const rowsHtml = (order.items || []).map((it) => {
    const qty = Number(it.quantity || 1);
    const up = Number(it.unit_price ?? it.price ?? 0);
    const sub = (qty * up).toFixed(2);
    const name = esc(it.product_name || it.name || '');
    const opt = it.size_name ? `<div style="font-size:11px;color:#64748b">${esc(it.size_name)}</div>` : '';
    const note = it.notes ? `<div style="font-size:11px;color:#ea580c">ملاحظة: ${esc(it.notes)}</div>` : '';
    return `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-weight:700">${name}${opt}${note}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:center">${qty}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:left;font-weight:700">${sub} ${esc(cur)}</td>
      </tr>
    `;
  }).join('');

  return `
  <div dir="rtl" style="font-family:'Cairo',Arial,sans-serif;background:#f1f5f9;padding:24px;color:#0f172a">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #cbd5e1;box-shadow:0 10px 30px rgba(15,23,42,0.08)">
      <div style="background:linear-gradient(135deg,#ff7a00,#ea580c);padding:22px 24px;color:#ffffff">
        <div style="font-size:12px;opacity:0.9">إشعار استلام طلب وصورة فاتورة إلكترونية</div>
        <div style="font-size:22px;font-weight:800;margin-top:4px">${esc(brand)}</div>
        <div style="display:inline-block;margin-top:10px;background:rgba(255,255,255,0.2);padding:6px 14px;border-radius:999px;font-weight:800;font-size:14px">
          رقم الفاتورة: ${esc(order.order_number)}
        </div>
      </div>
      <div style="padding:20px 24px;font-size:13px">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;margin-bottom:16px;line-height:1.9">
          <div><strong>حالة الطلب:</strong> تم استلام طلبك بنجاح ✓</div>
          <div><strong>نوع الطلب:</strong> ${esc(typeMap[order.order_type] || typeMap.dine_in)}</div>
          <div><strong>وسيلة الدفع:</strong> ${esc(payMap[order.payment_method] || payMap.cash)}</div>
          ${order.customer_name ? `<div><strong>العميل:</strong> ${esc(order.customer_name)}</div>` : ''}
          ${order.customer_phone ? `<div><strong>الهاتف:</strong> ${esc(order.customer_phone)}</div>` : ''}
          ${order.customer_address ? `<div><strong>العنوان:</strong> ${esc(order.customer_address)}</div>` : ''}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#f8fafc;color:#475569;font-size:11px">
              <th style="padding:8px;text-align:right">الصنف</th>
              <th style="padding:8px;text-align:center">الكمية</th>
              <th style="padding:8px;text-align:left">الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div style="margin-top:14px;padding-top:12px;border-top:2px dashed #cbd5e1;font-size:13px;line-height:1.8">
          <div style="display:flex;justify-content:space-between"><span>المجموع الفرعي:</span><span>${Number(order.subtotal || 0).toFixed(2)} ${esc(cur)}</span></div>
          ${Number(order.service_charge) > 0 ? `<div>الخدمة: ${Number(order.service_charge).toFixed(2)} ${esc(cur)}</div>` : ''}
          ${Number(order.tax) > 0 ? `<div>الضريبة: ${Number(order.tax).toFixed(2)} ${esc(cur)}</div>` : ''}
          ${Number(order.discount) > 0 ? `<div style="color:#059669">الخصم: -${Number(order.discount).toFixed(2)} ${esc(cur)}</div>` : ''}
          <div style="font-size:17px;font-weight:800;color:#ea580c;margin-top:6px">الإجمالي النهائي: ${Number(order.total || 0).toFixed(2)} ${esc(cur)}</div>
        </div>
        <div style="margin-top:18px;padding:12px;background:#ecfdf5;border-radius:12px;color:#065f46;font-size:12px;text-align:center;font-weight:700">
          احتفظ برقم الفاتورة (${esc(order.order_number)}) لمتابعة حالة طلبك أو تعديله من الموقع في أي وقت.
        </div>
      </div>
    </div>
  </div>`;
}

async function sendCustomerStatusEmail(order, statusText, settings) {
  const to = String(order?.customer_email || '').trim();
  if (!to || !to.includes('@')) return { sent: false, skipped: true };
  const smtp = getSmtpTransporter(settings);
  if (!smtp) return { sent: false, skipped: true };
  const brand = settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine';
  const cur = settings.currency_ar || settings.currency || 'ج.م';
  const html = `<div dir="rtl" style="font-family:Arial,sans-serif;background:#f8fafc;padding:20px;color:#0f172a">
    <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;border:1px solid #e2e8f0">
      <h2 style="margin:0 0 8px;color:#ea580c">${brand} — تحديث طلبك ${order.order_number}</h2>
      <p style="font-size:15px;font-weight:700;margin:8px 0">الحالة الحالية: ${String(statusText || '').replace(/</g, '&lt;')}</p>
      <p style="font-size:13px;color:#475569">الإجمالي: ${Number(order.total || 0).toFixed(2)} ${cur}</p>
    </div>
  </div>`;
  await smtp.transporter.sendMail({
    from: `"${settings.restaurant_name || 'SaliS Dine'}" <${smtp.user}>`,
    to,
    subject: `${brand} — تحديث حالة طلبك ${order.order_number}`,
    text: `تحديث طلبك ${order.order_number} من ${brand}: ${statusText} (الإجمالي: ${Number(order.total || 0).toFixed(2)} ${cur})`,
    html
  });
  return { sent: true };
}

function normalizeDbTimestamp(ts) {
  if (!ts) return '';
  if (ts instanceof Date) return ts.toISOString();
  const s = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    return s.replace(' ', 'T') + 'Z';
  }
  return s;
}

async function enrichOrderRecord(o) {
  if (!o) return null;
  const [items, messages] = await Promise.all([
    db.all('SELECT * FROM order_items WHERE order_id = ?', [o.id]),
    db.all('SELECT * FROM order_messages WHERE order_id = ? ORDER BY id ASC', [o.id])
  ]);
  let pendingEdit = null;
  if (o.pending_edit_json) {
    try { pendingEdit = JSON.parse(o.pending_edit_json); } catch (_) {}
  }
  return {
    ...o,
    created_at: normalizeDbTimestamp(o.created_at),
    updated_at: normalizeDbTimestamp(o.updated_at),
    paid_at: normalizeDbTimestamp(o.paid_at),
    items,
    messages,
    pending_edit: pendingEdit
  };
}

async function sendOrderEmail(order, settings) {
  const enabled = settings.order_email_enabled === '1';
  const to = String(settings.order_email_to || '').trim();
  const smtp = getSmtpTransporter(settings);

  if (!enabled || !to || !smtp) {
    return { sent: false, skipped: true };
  }

  const transporter = smtp.transporter;
  const user = smtp.user;

  const summaryText = buildOrderSummaryText(order, settings);
  const htmlBody = `<div dir="rtl" style="font-family:Arial,sans-serif;background:#f8fafc;padding:20px;color:#111">
    <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;padding:24px;border:1px solid #e2e8f0">
      <h2 style="margin:0 0 12px;color:#ea580c">${settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine'} — طلب جديد ${order.order_number}</h2>
      <pre style="font-family:inherit;white-space:pre-wrap;line-height:1.8;font-size:14px;background:#f8fafc;padding:16px;border-radius:12px">${summaryText.replace(/</g, '&lt;')}</pre>
    </div>
  </div>`;

  await transporter.sendMail({
    from: `"${settings.restaurant_name || 'SaliS Dine'}" <${user}>`,
    to,
    subject: `New Order ${order.order_number} — ${settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine'}`,
    text: summaryText,
    html: htmlBody
  });

  return { sent: true };
}

// ================= MEDIA SERVING ================= //

app.get('/api/media/:id', async (req, res) => {
  try {
    const asset = await db.get(
      'SELECT mime_type, data_base64 FROM media_assets WHERE id = ?',
      [req.params.id]
    );
    if (!asset) return res.status(404).send('Not found');
    const buf = Buffer.from(asset.data_base64, 'base64');
    res.setHeader('Content-Type', asset.mime_type || 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SYNC POLLING (VERCEL LIVE SYNC) ================= //

app.get('/api/sync-state', async (req, res) => {
  try {
    const rows = await db.all(
      "SELECT key, value FROM settings WHERE key IN ('menu_version', 'settings_version', 'orders_version', 'offers_version')"
    );
    const map = {};
    for (const r of rows) map[r.key] = r.value;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      success: true,
      menuVersion: map.menu_version || '1',
      settingsVersion: map.settings_version || '1',
      ordersVersion: map.orders_version || '1',
      offersVersion: map.offers_version || '1'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= ADMIN AUTH ROUTES ================= //

app.get('/api/admin/session', async (req, res) => {
  try {
    const admin = await getAuthenticatedAdmin(req);
    res.json({ success: true, authenticated: Boolean(admin), user: admin });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/login', async (req, res) => {
  try {
    const remoteAddr = req.socket?.remoteAddress || req.ip || 'local';
    const isLoopback =
      remoteAddr === '127.0.0.1' ||
      remoteAddr === '::1' ||
      remoteAddr === '::ffff:127.0.0.1';
    const vercelIp = IS_VERCEL
      ? String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '')
          .split(',')[0]
          .trim()
      : '';
    const cfIp = isLoopback ? String(req.headers['cf-connecting-ip'] || '').trim() : '';
    const clientIp = vercelIp || cfIp || remoteAddr;

    const now = Date.now();
    const state = loginAttempts.get(clientIp) || { count: 0, strikes: 0, lockedUntil: 0 };

    if (state.lockedUntil > now) {
      const waitSec = Math.ceil((state.lockedUntil - now) / 1000);
      return res.status(429).json({
        success: false,
        lockedForSeconds: waitSec,
        error: `تم قفل محاولات الدخول مؤقتاً للحماية (${waitSec} ثانية متبقية)`
      });
    }

    const { username, password } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, error: 'يرجى إدخال كلمة المرور' });
    }

    const targetUser = String(username || 'admin').trim();
    const user = await db.get('SELECT * FROM admin_users WHERE username = ?', [targetUser]);
    if (user && verifyPassword(String(password), user.password)) {
      loginAttempts.delete(clientIp);
      const secret = await getSessionSecret();
      const token = signSessionToken(user.username, user.role, secret);
      setAuthCookie(req, res, token);
      return res.json({ success: true, message: 'Authenticated successfully', role: user.role });
    }

    state.count += 1;
    if (state.count >= 5) {
      state.strikes += 1;
      state.count = 0;
      const lockMs = state.strikes >= 2 ? 15 * 60 * 1000 : 5 * 60 * 1000;
      state.lockedUntil = now + lockMs;
      loginAttempts.set(clientIp, state);
      const waitSec = Math.ceil(lockMs / 1000);
      return res.status(429).json({
        success: false,
        lockedForSeconds: waitSec,
        error: `محاولات خاطئة متكررة — تم قفل الدخول مؤقتاً لمدة ${Math.ceil(lockMs / 60000)} دقائق`
      });
    }

    loginAttempts.set(clientIp, state);
    const remaining = 5 - state.count;
    return res.status(401).json({
      success: false,
      remainingAttempts: remaining,
      error: `كلمة المرور غير صحيحة (${remaining} محاولات متبقية)`
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ success: true });
});

app.post('/api/admin/change-password', requireAdminAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const user = await db.get('SELECT * FROM admin_users WHERE username = ?', [
      req.adminUser.username
    ]);
    if (!user || !verifyPassword(String(currentPassword || ''), user.password)) {
      return res.status(403).json({ success: false, error: 'كلمة المرور الحالية غير صحيحة' });
    }
    const cleanNext = String(newPassword || '').trim();
    if (cleanNext.length < 4) {
      return res.status(400).json({
        success: false,
        error: 'كلمة المرور الجديدة يجب أن تكون 4 أحرف/أرقام على الأقل'
      });
    }
    await db.run('UPDATE admin_users SET password = ? WHERE id = ?', [
      hashPassword(cleanNext),
      user.id
    ]);
    const secret = await getSessionSecret();
    const token = signSessionToken(user.username, user.role, secret);
    setAuthCookie(req, res, token);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= MENU & CATEGORIES ================= //

app.get('/api/menu', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const data = await buildEnrichedMenu();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/categories', requireAdminAuth, async (req, res) => {
  try {
    const { id, name, name_ar, icon, sort_order, is_active } = req.body;
    if (!name && !name_ar) {
      return res.status(400).json({ success: false, error: 'Category name required' });
    }
    if (id) {
      await db.run(
        'UPDATE categories SET name = ?, name_ar = ?, icon = ?, sort_order = ?, is_active = ? WHERE id = ?',
        [name || name_ar, name_ar || name, icon || 'restaurant', sort_order ?? 0, is_active ?? 1, id]
      );
    } else {
      await db.run(
        'INSERT INTO categories (name, name_ar, icon, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
        [name || name_ar, name_ar || name, icon || 'restaurant', sort_order ?? 0]
      );
    }
    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/categories/:id', requireAdminAuth, async (req, res) => {
  try {
    await db.run('DELETE FROM categories WHERE id = ?', [req.params.id]);
    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/products', requireAdminAuth, async (req, res) => {
  try {
    const {
      id,
      category_id,
      sku,
      name,
      name_ar,
      description,
      description_ar,
      price,
      image_url,
      tags,
      prep_time,
      calories,
      is_available,
      sizes,
      addons,
      options,
      options_json
    } = req.body;

    const cleanTags = Array.isArray(tags) ? tags.join(',') : tags || '';
    const rawImg = String(image_url || '').trim();
    const cleanImg = rawImg.includes('dish_placeholder.svg') ? '' : rawImg;
    let parsedOptionsJson = '[]';
    if (Array.isArray(options)) {
      parsedOptionsJson = JSON.stringify(options);
    } else if (typeof options_json === 'string' && options_json.trim()) {
      parsedOptionsJson = JSON.stringify(safeParseOptions(options_json));
    }

    const targetId = await db.transaction(async (tx) => {
      let tid = id ? parseInt(id, 10) : null;
      if (tid) {
        await tx.run(
          `UPDATE products
           SET category_id = ?, sku = ?, name = ?, name_ar = ?, description = ?, description_ar = ?,
               price = ?, image_url = ?, tags = ?, prep_time = ?, calories = ?, is_available = ?, options_json = ?
           WHERE id = ?`,
          [
            category_id || null,
            sku || '',
            name,
            name_ar || name,
            description || '',
            description_ar || description || '',
            parseFloat(price) || 0,
            cleanImg,
            cleanTags,
            prep_time || '10 min',
            parseInt(calories || '0', 10),
            is_available === undefined ? 1 : is_available ? 1 : 0,
            parsedOptionsJson,
            tid
          ]
        );
      } else {
        const result = await tx.run(
          `INSERT INTO products (category_id, sku, name, name_ar, description, description_ar, price, image_url, tags, prep_time, calories, is_available, options_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            category_id || null,
            sku || '',
            name,
            name_ar || name,
            description || '',
            description_ar || description || '',
            parseFloat(price) || 0,
            cleanImg,
            cleanTags,
            prep_time || '10 min',
            parseInt(calories || '0', 10),
            is_available === undefined ? 1 : is_available ? 1 : 0,
            parsedOptionsJson
          ]
        );
        tid = Number(result.lastInsertRowid);
      }

      if (Array.isArray(sizes)) {
        await tx.run('DELETE FROM product_sizes WHERE product_id = ?', [tid]);
        for (let idx = 0; idx < sizes.length; idx++) {
          const s = sizes[idx];
          if (s && (s.name || s.name_ar)) {
            await tx.run(
              'INSERT INTO product_sizes (product_id, name, name_ar, price_delta, is_default) VALUES (?, ?, ?, ?, ?)',
              [tid, s.name || s.name_ar, s.name_ar || s.name, parseFloat(s.price_delta || 0), s.is_default || idx === 0 ? 1 : 0]
            );
          }
        }
      }

      if (Array.isArray(addons)) {
        await tx.run('DELETE FROM product_addons WHERE product_id = ?', [tid]);
        for (const a of addons) {
          if (a && (a.name || a.name_ar)) {
            await tx.run(
              'INSERT INTO product_addons (product_id, name, name_ar, price, is_selected_default) VALUES (?, ?, ?, ?, ?)',
              [tid, a.name || a.name_ar, a.name_ar || a.name, parseFloat(a.price || 0), a.is_selected_default ? 1 : 0]
            );
          }
        }
      }
      return tid;
    });

    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true, id: targetId });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch('/api/products/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await db.get('SELECT * FROM products WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Product not found' });

    const body = req.body || {};
    const nextImg =
      body.image_url !== undefined
        ? String(body.image_url).trim().includes('dish_placeholder.svg')
          ? ''
          : String(body.image_url).trim()
        : existing.image_url;

    const nextOptionsJson =
      body.options !== undefined
        ? JSON.stringify(Array.isArray(body.options) ? body.options : [])
        : body.options_json !== undefined
        ? JSON.stringify(safeParseOptions(body.options_json))
        : existing.options_json || '[]';

    const next = {
      category_id:
        body.category_id !== undefined ? parseInt(body.category_id, 10) : existing.category_id,
      sku: body.sku !== undefined ? String(body.sku) : existing.sku,
      name: body.name !== undefined ? String(body.name) : existing.name,
      name_ar: body.name_ar !== undefined ? String(body.name_ar) : existing.name_ar,
      description:
        body.description !== undefined ? String(body.description) : existing.description,
      description_ar:
        body.description_ar !== undefined
          ? String(body.description_ar)
          : existing.description_ar,
      price:
        body.price !== undefined
          ? Math.max(0, parseFloat(body.price) || 0)
          : existing.price,
      image_url: nextImg,
      tags:
        body.tags !== undefined
          ? Array.isArray(body.tags)
            ? body.tags.join(',')
            : String(body.tags)
          : existing.tags,
      prep_time: body.prep_time !== undefined ? String(body.prep_time) : existing.prep_time,
      is_available:
        body.is_available !== undefined
          ? body.is_available
            ? 1
            : 0
          : existing.is_available,
      options_json: nextOptionsJson
    };

    await db.run(
      `UPDATE products
       SET category_id = ?, sku = ?, name = ?, name_ar = ?, description = ?, description_ar = ?,
           price = ?, image_url = ?, tags = ?, prep_time = ?, is_available = ?, options_json = ?
       WHERE id = ?`,
      [
        next.category_id,
        next.sku,
        next.name,
        next.name_ar,
        next.description,
        next.description_ar,
        next.price,
        next.image_url,
        next.tags,
        next.prep_time,
        next.is_available,
        next.options_json,
        id
      ]
    );

    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch('/api/products/:id/toggle-stock', requireAdminAuth, async (req, res) => {
  try {
    const prod = await db.get('SELECT is_available FROM products WHERE id = ?', [req.params.id]);
    if (!prod) return res.status(404).json({ success: false, error: 'Product not found' });

    const newStatus = Number(prod.is_available) === 1 ? 0 : 1;
    await db.run('UPDATE products SET is_available = ? WHERE id = ?', [newStatus, req.params.id]);
    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true, is_available: newStatus });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/products/:id/duplicate', requireAdminAuth, async (req, res) => {
  try {
    const orig = await db.get('SELECT * FROM products WHERE id = ?', [req.params.id]);
    if (!orig) return res.status(404).json({ success: false, error: 'Product not found' });

    const sizes = await db.all('SELECT * FROM product_sizes WHERE product_id = ?', [orig.id]);
    const addons = await db.all('SELECT * FROM product_addons WHERE product_id = ?', [orig.id]);

    const newId = await db.transaction(async (tx) => {
      const ins = await tx.run(
        `INSERT INTO products (category_id, sku, name, name_ar, description, description_ar, price, image_url, tags, is_available, prep_time, calories, options_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orig.category_id,
          orig.sku ? `${orig.sku}-COPY` : '',
          `${orig.name} (Copy)`,
          `${orig.name_ar || orig.name} (نسخة)`,
          orig.description,
          orig.description_ar,
          orig.price,
          orig.image_url,
          orig.tags,
          orig.is_available,
          orig.prep_time,
          orig.calories || 0,
          orig.options_json || '[]'
        ]
      );
      const nid = Number(ins.lastInsertRowid);
      for (const s of sizes) {
        await tx.run(
          'INSERT INTO product_sizes (product_id, name, name_ar, price_delta, is_default) VALUES (?, ?, ?, ?, ?)',
          [nid, s.name, s.name_ar, s.price_delta, s.is_default]
        );
      }
      for (const a of addons) {
        await tx.run(
          'INSERT INTO product_addons (product_id, name, name_ar, price, is_selected_default) VALUES (?, ?, ?, ?, ?)',
          [nid, a.name, a.name_ar, a.price, a.is_selected_default]
        );
      }
      return nid;
    });

    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true, id: newId });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/products/:id', requireAdminAuth, async (req, res) => {
  try {
    await db.run('DELETE FROM products WHERE id = ?', [req.params.id]);
    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SMART MENU BULK IMPORTER & EXPORTER ================= //

app.post(
  '/api/menu/import/preview',
  requireAdminAuth,
  memUpload.array('files', 10),
  async (req, res) => {
    try {
      const mode = (req.body.mode || 'auto').toLowerCase();
      const rawText = req.body.rawText || req.body.json || '';
      const files = req.files || [];
      const settings = await getSettings();

      let result = { items: [], warnings: [], rawText: '' };

      if (
        mode === 'json' ||
        (!files.length && rawText.trim().startsWith('{')) ||
        (!files.length && rawText.trim().startsWith('['))
      ) {
        const source = files[0] ? files[0].buffer.toString('utf8') : rawText;
        result = parseJsonMenu(source);
      } else if (mode === 'text' && rawText.trim()) {
        const items = parseMenuTextToItems(rawText);
        result = {
          items,
          warnings: items.length ? [] : ['No dish + price lines detected in text.'],
          rawText
        };
      } else if (
        mode === 'spreadsheet' ||
        (files[0] && /\.(xlsx|xls|csv)$/i.test(files[0].originalname))
      ) {
        if (!files[0]) {
          return res.status(400).json({
            success: false,
            error: 'Please upload an Excel (.xlsx/.xls) or CSV file.'
          });
        }
        result = parseSpreadsheetMenu(files[0].buffer);
      } else if (mode === 'pdf' || (files[0] && /\.pdf$/i.test(files[0].originalname))) {
        if (!files[0]) {
          return res.status(400).json({ success: false, error: 'Please upload a PDF file.' });
        }
        result = await parsePdfMenu(files[0].buffer, settings);
      } else if (
        mode === 'image' ||
        files.some((f) => /\.(png|jpe?g|webp|bmp)$/i.test(f.originalname))
      ) {
        if (!files.length) {
          return res.status(400).json({
            success: false,
            error: 'Please upload at least one clear menu photo.'
          });
        }
        result = await parseImageMenu(files, settings);
      } else if (files[0] && /\.json$/i.test(files[0].originalname)) {
        result = parseJsonMenu(files[0].buffer.toString('utf8'));
      } else if (rawText.trim()) {
        const items = parseMenuTextToItems(rawText);
        result = { items, warnings: [], rawText };
      } else {
        return res.status(400).json({ success: false, error: 'No file or payload provided.' });
      }

      res.json({
        success: true,
        items: result.items,
        warnings: result.warnings || [],
        rawText: result.rawText || '',
        count: result.items.length
      });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  }
);

app.post('/api/menu/import/commit', requireAdminAuth, async (req, res) => {
  try {
    const { items, mode } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'No items provided to publish.' });
    }
    const stats = await commitMenuToDb(db, items, mode === 'replace' ? 'replace' : 'merge');
    await bumpSyncVersion('menu_version');
    broadcast('MENU_UPDATED', {});
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/menu/export/json', requireAdminAuth, async (req, res) => {
  try {
    const [{ allCategories, allProducts }, settings] = await Promise.all([
      buildEnrichedMenu(),
      getSettings()
    ]);
    const payload = {
      menu_version: '4.0.0',
      exported_at: new Date().toISOString(),
      restaurant_name: settings.restaurant_name || 'SaliS Dine',
      currency: settings.currency || '$',
      categories: allCategories.map((c) => ({
        id: c.id,
        name: c.name,
        name_ar: c.name_ar,
        icon: c.icon
      })),
      items: allProducts.map((p) => ({
        sku: p.sku || '',
        category: p.category,
        category_ar: p.category_ar,
        name: p.name,
        name_ar: p.name_ar,
        description: p.description,
        description_ar: p.description_ar,
        price: p.price,
        prep_time: p.prep_time,
        tags: p.tags.join(','),
        is_available: p.is_available === 1,
        image_url: p.image_url,
        options: p.options || [],
        sizes: p.sizes.map((s) => ({ name: s.name, name_ar: s.name_ar, price_delta: s.price_delta })),
        addons: p.addons.map((a) => ({ name: a.name, name_ar: a.name_ar, price: a.price }))
      }))
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="salis_menu_export.json"');
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/menu/template/:fmt', requireAdminAuth, (req, res) => {
  try {
    const fmt = req.params.fmt === 'csv' ? 'csv' : 'xlsx';
    const buf = buildSampleSpreadsheet(fmt);
    if (fmt === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="salis_menu_template.csv"');
    } else {
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="salis_menu_template.xlsx"');
    }
    res.send(buf);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= TABLES & FLOOR ZONES ================= //

app.get('/api/tables', async (req, res) => {
  try {
    const tables = await db.all(
      'SELECT * FROM restaurant_tables ORDER BY LENGTH(table_number) ASC, table_number ASC'
    );
    res.json({ success: true, tables });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/tables/qrs', requireAdminAuth, async (req, res) => {
  try {
    const tables = await db.all(
      'SELECT * FROM restaurant_tables ORDER BY LENGTH(table_number) ASC, table_number ASC'
    );
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0];
    const baseUrl = (req.query.origin || `${proto}://${req.get('host')}`).replace(/\/+$/, '');
    const darkColor = req.query.dark || '#101419';
    const lightColor = req.query.light || '#ffffff';

    const enriched = await Promise.all(
      tables.map(async (t) => {
        const url = `${baseUrl}/?table=${encodeURIComponent(t.table_number)}`;
        const svg = await QRCode.toString(url, {
          type: 'svg',
          margin: 1,
          width: 240,
          color: { dark: darkColor, light: lightColor }
        });
        return { ...t, url, svg };
      })
    );

    const takeawayUrl = `${baseUrl}/?mode=takeaway`;
    const takeawaySvg = await QRCode.toString(takeawayUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: { dark: darkColor, light: lightColor }
    });

    res.json({
      success: true,
      tables: enriched,
      takeawayQr: {
        table_number: 'takeaway',
        hall_name: 'Takeaway Express',
        hall_name_ar: 'طلبات التيك أواي',
        url: takeawayUrl,
        svg: takeawaySvg
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/batch-tables', requireAdminAuth, async (req, res) => {
  try {
    const { count, hallName, hallNameAr, zones } = req.body;

    await db.transaction(async (tx) => {
      await tx.exec('DELETE FROM restaurant_tables;');

      if (Array.isArray(zones) && zones.length > 0) {
        let num = 1;
        for (const z of zones) {
          const zCount = Math.min(100, Math.max(0, parseInt(z.count, 10) || 0));
          for (let i = 0; i < zCount; i++) {
            await tx.run(
              'INSERT INTO restaurant_tables (table_number, hall_name, hall_name_ar, seats) VALUES (?, ?, ?, ?)',
              [
                String(num).padStart(2, '0'),
                z.name || 'Main Dining Hall',
                z.name_ar || z.name || 'الصالة الرئيسية',
                parseInt(z.seats || '4', 10)
              ]
            );
            num++;
          }
        }
      } else {
        const tableCount = parseInt(count, 10);
        if (!tableCount || tableCount < 1 || tableCount > 150) {
          throw new Error('Invalid table count (1-150)');
        }
        for (let i = 1; i <= tableCount; i++) {
          const numStr = String(i).padStart(2, '0');
          const hall =
            i <= Math.ceil(tableCount * 0.6)
              ? hallName || 'Main Dining Hall'
              : 'VIP Terrace & Lounge';
          const hallAr =
            i <= Math.ceil(tableCount * 0.6)
              ? hallNameAr || 'الصالة الرئيسية'
              : 'تراس كبار الشخصيات';
          await tx.run(
            'INSERT INTO restaurant_tables (table_number, hall_name, hall_name_ar, seats) VALUES (?, ?, ?, ?)',
            [numStr, hall, hallAr, i % 3 === 0 ? 6 : i % 2 === 0 ? 4 : 2]
          );
        }
      }
    });

    const updated = await db.all(
      'SELECT * FROM restaurant_tables ORDER BY LENGTH(table_number) ASC, table_number ASC'
    );
    broadcast('TABLES_UPDATED', { tables: updated });
    res.json({ success: true, tables: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// ================= ORDERS & KDS + EMAIL / WHATSAPP DISPATCH ================= //

app.post('/api/orders', async (req, res) => {
  try {
    const {
      table_number,
      items,
      notes,
      discount,
      coupon_code,
      order_type,
      customer_name,
      customer_phone,
      customer_address,
      customer_email,
      payment_method
    } = req.body;

    if (!items || !items.length) {
      return res.status(400).json({ success: false, error: 'Order items required' });
    }

    const resolvedType =
      order_type ||
      (String(table_number || '').toLowerCase() === 'takeaway'
        ? 'takeaway'
        : String(table_number || '').toLowerCase() === 'delivery'
        ? 'delivery'
        : table_number
        ? 'dine_in'
        : 'takeaway');

    const settings = await getSettings();
    if (resolvedType === 'delivery' && settings.delivery_enabled === '0') {
      return res.status(403).json({ success: false, error: 'طلبات الدليفري متوقفة حالياً من الإدارة' });
    }
    if (resolvedType === 'takeaway' && settings.takeaway_enabled === '0') {
      return res.status(403).json({ success: false, error: 'طلبات التيك أواي متوقفة حالياً من الإدارة' });
    }
    if (resolvedType === 'dine_in' && settings.dine_in_enabled === '0') {
      return res.status(403).json({ success: false, error: 'طلبات الصالة متوقفة حالياً من الإدارة' });
    }

    const resolvedTable = String(
      table_number ||
        (resolvedType === 'delivery'
          ? 'Delivery'
          : resolvedType === 'takeaway'
          ? 'Takeaway'
          : 'Online')
    ).trim();

    const safePay = ['cash', 'card', 'wallet', 'instapay'].includes(String(payment_method || '').toLowerCase())
      ? String(payment_method).toLowerCase()
      : 'cash';

    const taxRate = settings.show_tax === '0' ? 0 : parseFloat(settings.tax_rate || '0.05');
    const serviceRate = settings.show_service === '0' ? 0 : parseFloat(settings.service_rate || '0.00');

    // Validate item prices & availability (86 check) against live catalog
    const productIds = [...new Set(items.map((it) => parseInt(it.product_id, 10)).filter((n) => Number.isFinite(n) && n > 0))];
    const prodMap = new Map();
    if (productIds.length > 0) {
      const placeholders = productIds.map(() => '?').join(',');
      const [dbProds, dbSizes, dbAddons] = await Promise.all([
        db.all(`SELECT * FROM products WHERE id IN (${placeholders})`, productIds),
        db.all(`SELECT * FROM product_sizes WHERE product_id IN (${placeholders})`, productIds),
        db.all(`SELECT * FROM product_addons WHERE product_id IN (${placeholders})`, productIds)
      ]);
      for (const p of dbProds) {
        prodMap.set(Number(p.id), {
          ...p,
          sizes: dbSizes.filter((s) => Number(s.product_id) === Number(p.id)),
          addons: dbAddons.filter((a) => Number(a.product_id) === Number(p.id)),
          options: safeParseOptions(p.options_json)
        });
      }
    }

    const activeOffers = await db.all('SELECT * FROM signature_offers WHERE is_active = 1');
    const offerById = new Map((activeOffers || []).map((o) => [Number(o.id), o]));

    const validatedItems = [];
    let subtotal = 0;

    for (const item of items) {
      const qty = Math.min(99, Math.max(1, parseInt(item.quantity || 1, 10) || 1));
      const pid = parseInt(item.product_id, 10);
      const offerId = parseInt(item.offer_id, 10);
      const dbProd = Number.isFinite(pid) ? prodMap.get(pid) : null;
      const dbOffer = Number.isFinite(offerId) ? offerById.get(offerId) : null;

      if (dbProd && Number(dbProd.is_available ?? 1) === 0) {
        return res.status(400).json({
          success: false,
          sold_out: true,
          error: `عذراً، الصنف "${dbProd.name_ar || dbProd.name}" غير متوفر حالياً (نفد من المطبخ)`
        });
      }

      let unitPrice = Math.max(0, parseFloat(item.unit_price ?? item.price) || 0);
      let prodName = String(item.product_name || item.name || '').trim();

      if (dbOffer) {
        unitPrice = Math.max(0, Number(dbOffer.price || 0));
        if (!prodName) prodName = dbOffer.title_ar || dbOffer.title_en || 'Special Offer';
      } else if (dbProd) {
        if (!prodName) prodName = dbProd.name_ar || dbProd.name;
        const basePrice = Math.max(0, Number(dbProd.price || 0));
        const clientPrice = Math.max(0, parseFloat(item.unit_price ?? item.price) || basePrice);
        // Compute max allowable option delta from product's configured groups/sizes/addons
        let maxPositiveDelta = 0;
        let minNegativeDelta = 0;
        const walkGroups = (groups) => {
          for (const g of groups || []) {
            let groupMax = 0;
            let groupMin = 0;
            for (const opt of g.options || []) {
              const d = Number(opt.price_delta || 0);
              if (g.type === 'multi') {
                if (d > 0) groupMax += d;
                else groupMin += d;
              } else {
                if (d > groupMax) groupMax = d;
                if (d < groupMin) groupMin = d;
              }
              if (Array.isArray(opt.sub_groups) && opt.sub_groups.length) {
                walkGroups(opt.sub_groups);
              }
            }
            maxPositiveDelta += groupMax;
            minNegativeDelta += groupMin;
          }
        };
        walkGroups(dbProd.options);
        for (const sz of dbProd.sizes || []) {
          const d = Number(sz.price_delta || 0);
          if (d > maxPositiveDelta) maxPositiveDelta += d;
          if (d < minNegativeDelta) minNegativeDelta += d;
        }
        for (const ad of dbProd.addons || []) {
          const d = Number(ad.price || 0);
          if (d > 0) maxPositiveDelta += d;
        }
        const minAllowed = Math.max(0, basePrice + minNegativeDelta);
        const maxAllowed = basePrice + maxPositiveDelta;
        unitPrice = (clientPrice >= minAllowed && clientPrice <= maxAllowed) ? clientPrice : basePrice;
      }

      if (!prodName) prodName = 'Item';
      subtotal += unitPrice * qty;
      validatedItems.push({
        ...item,
        product_id: dbProd ? dbProd.id : (item.product_id || null),
        product_name: prodName,
        quantity: qty,
        unit_price: unitPrice
      });
    }

    let safeDiscount = 0;
    const cleanCoupon = String(coupon_code || '').trim();
    if (cleanCoupon && settings.quiz_code && cleanCoupon.toUpperCase() === String(settings.quiz_code).trim().toUpperCase()) {
      const pct = Math.min(80, Math.max(0, parseFloat(settings.quiz_discount_percent || '10') || 10));
      safeDiscount = Math.min(subtotal, Number(((subtotal * pct) / 100).toFixed(2)));
    } else if (discount) {
      safeDiscount = Math.max(0, Math.min(subtotal, parseFloat(discount || 0) || 0));
    }

    const serviceCharge = Number((subtotal * serviceRate).toFixed(2));
    const tax = Number((subtotal * taxRate).toFixed(2));
    const total = Number(Math.max(0, subtotal + serviceCharge + tax - safeDiscount).toFixed(2));

    const { orderId, orderNumber } = await db.transaction(async (tx) => {
      const tempCode = `TMP-${crypto.randomBytes(5).toString('hex')}`;
      const orderRes = await tx.run(
        `INSERT INTO orders (order_number, table_number, status, status_label, subtotal, service_charge, tax, discount, coupon_code, total, notes, order_type, customer_name, customer_phone, customer_address, customer_email, payment_method, payment_status)
         VALUES (?, ?, 'received', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid')`,
        [
          tempCode,
          resolvedTable,
          subtotal,
          serviceCharge,
          tax,
          safeDiscount,
          cleanCoupon,
          total,
          notes || '',
          resolvedType,
          String(customer_name || '').trim(),
          String(customer_phone || '').trim(),
          String(customer_address || '').trim(),
          String(customer_email || '').trim(),
          safePay
        ]
      );

      const oid = Number(orderRes.lastInsertRowid);
      const numCode = `#SB-${1000 + oid}`;
      await tx.run('UPDATE orders SET order_number = ? WHERE id = ?', [numCode, oid]);

      for (const item of validatedItems) {
        const unitPrice = item.unit_price;
        const qty = item.quantity;
        await tx.run(
          `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, size_name, addons_json, doneness, notes, subtotal)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            oid,
            item.product_id || null,
            item.product_name,
            qty,
            unitPrice,
            item.size_name || '',
            JSON.stringify(item.addons || []),
            item.doneness || '',
            item.notes || '',
            Number((unitPrice * qty).toFixed(2))
          ]
        );
      }

      if (resolvedType === 'dine_in' && resolvedTable !== 'Online') {
        await tx.run('UPDATE restaurant_tables SET status = ? WHERE table_number = ?', [
          'occupied',
          resolvedTable
        ]);
      }

      return { orderId: oid, orderNumber: numCode };
    });

    await bumpSyncVersion('orders_version');

    const fullOrder = {
      id: orderId,
      order_number: orderNumber,
      table_number: resolvedTable,
      order_type: resolvedType,
      status: 'received',
      status_label: '',
      payment_method: safePay,
      payment_status: 'unpaid',
      paid_at: '',
      subtotal,
      service_charge: serviceCharge,
      tax,
      discount: safeDiscount,
      coupon_code: cleanCoupon,
      total,
      notes: notes || '',
      customer_name: String(customer_name || '').trim(),
      customer_phone: String(customer_phone || '').trim(),
      customer_address: String(customer_address || '').trim(),
      customer_email: String(customer_email || '').trim(),
      edit_request_status: '',
      pending_edit: null,
      messages: [],
      items: validatedItems,
      created_at: new Date().toISOString()
    };

    broadcast('NEW_ORDER', fullOrder);

    // Thermal Printer (Local network only)
    if (!IS_VERCEL && settings.printer_enabled === '1' && settings.printer_ip) {
      const ticketBuffer = EscPosPrinterService.buildOrderTicket(fullOrder, settings.restaurant_name);
      EscPosPrinterService.sendRaw(
        settings.printer_ip,
        parseInt(settings.printer_port || '9100', 10),
        ticketBuffer
      ).catch((err) => console.error('[Thermal Printer Error]', err.message));
    }

    // Ashrafcasio Bridge (Local network only)
    if (!IS_VERCEL && settings.ashrafcasio_sync_enabled === '1') {
      const syncResult = ashrafcasioBridge.forwardOrder(fullOrder);
      if (syncResult.forwarded) {
        await db.run('UPDATE orders SET synced_with_pos = 1 WHERE id = ?', [orderId]);
      }
    }

    // Email Dispatch (non-blocking on persistent servers; quick race on serverless so checkout never stalls)
    let emailSent = false;
    if (settings.order_email_enabled === '1' && settings.order_email_to) {
      if (IS_VERCEL) {
        try {
          const mailRes = await Promise.race([
            sendOrderEmail(fullOrder, settings),
            new Promise((resolve) => setTimeout(() => resolve({ sent: false, timeout: true }), 1800))
          ]);
          emailSent = Boolean(mailRes?.sent);
        } catch (mailErr) {
          console.error('[Order Email Error]', mailErr.message);
        }
      } else {
        emailSent = true;
        sendOrderEmail(fullOrder, settings).catch((mailErr) => {
          console.error('[Order Email Error]', mailErr.message);
        });
      }
    }

    // WhatsApp Dispatch URL
    let whatsappUrl = '';
    if (settings.order_whatsapp_enabled === '1' && settings.order_whatsapp_number) {
      const waNumber = formatPhoneForWhatsapp(settings.order_whatsapp_number);
      if (waNumber) {
        const text = buildOrderSummaryText(fullOrder, settings);
        whatsappUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(text)}`;
      }
    }

    res.json({
      success: true,
      order: fullOrder,
      email_sent: emailSent,
      whatsapp_url: whatsappUrl
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/orders/test-email', requireAdminAuth, async (req, res) => {
  try {
    const settings = await getSettings();
    const to = String(req.body?.to || settings.order_email_to || '').trim();
    const host = String(req.body?.host || settings.smtp_host || '').trim();
    const port = parseInt(req.body?.port || settings.smtp_port || '587', 10) || 587;
    const user = String(req.body?.user || settings.smtp_user || '').trim();
    const rawPass = req.body?.pass;
    const pass =
      rawPass && rawPass !== '••••••••'
        ? String(rawPass).trim()
        : String(settings.smtp_pass || '').trim();

    if (!to || !host || !user || !pass) {
      return res.status(400).json({
        success: false,
        error: 'يرجى استكمال بيانات البريد الإلكتروني و SMTP أولاً (المستلم، الخادم، المستخدم، كلمة المرور)'
      });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: 7000
    });

    await transporter.sendMail({
      from: `"${settings.restaurant_name || 'SaliS Dine'}" <${user}>`,
      to,
      subject: `SaliS Dine SMTP Test — OK`,
      text: `تجربة ربط البريد الإلكتروني منيو ${settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine'} تمت بنجاح!`
    });

    res.json({ success: true, message: 'تم إرسال رسالة الاختبار بنجاح!' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/orders', requireAdminAuth, async (req, res) => {
  try {
    const orders = await db.all(`
      SELECT * FROM orders
      WHERE status IN ('received', 'preparing', 'ready')
      ORDER BY id DESC
    `);

    const enrichedOrders = await Promise.all(orders.map((o) => enrichOrderRecord(o)));
    res.json({ success: true, orders: enrichedOrders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/orders/history', requireAdminAuth, async (req, res) => {
  try {
    const history = await db.all(`
      SELECT * FROM orders
      WHERE status IN ('delivered', 'completed', 'cancelled')
      ORDER BY id DESC LIMIT 30
    `);
    const enriched = await Promise.all(history.map((o) => enrichOrderRecord(o)));
    res.json({ success: true, orders: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Public Customer Order Lookup by Order Number (#SB-1001 or 1001) or Customer Phone
app.get('/api/orders/lookup', async (req, res) => {
  try {
    const raw = String(req.query.q || '').trim();
    if (!raw) return res.json({ success: true, orders: [] });
    const normCode = raw.startsWith('#')
      ? raw.toUpperCase()
      : /^\d+$/.test(raw) && raw.length <= 6
      ? `#SB-${raw}`
      : `#${raw.toUpperCase()}`;
    const phoneDigits = formatPhoneForWhatsapp(raw);
    const matches = await db.all(
      `SELECT * FROM orders
       WHERE UPPER(order_number) = ? OR UPPER(order_number) = ?
          OR (customer_phone != '' AND (customer_phone = ? OR customer_phone = ?))
       ORDER BY id DESC LIMIT 10`,
      [raw.toUpperCase(), normCode, raw, phoneDigits]
    );
    const enriched = await Promise.all(matches.map((o) => enrichOrderRecord(o)));
    res.json({ success: true, orders: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Customer Request Order Modification (Queued for Staff Approval)
app.post('/api/orders/:orderNumber/request-edit', async (req, res) => {
  try {
    const settings = await getSettings();
    if (settings.allow_customer_order_edit === '0') {
      return res.status(403).json({ success: false, error: 'Customer order editing is currently disabled' });
    }
    const key = decodeURIComponent(req.params.orderNumber || '').trim();
    const order = await db.get(
      'SELECT * FROM orders WHERE UPPER(order_number) = ? OR id = ?',
      [key.toUpperCase(), parseInt(key, 10) || -1]
    );
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    if (['completed', 'cancelled', 'delivered'].includes(order.status)) {
      return res.status(400).json({ success: false, error: 'Cannot edit a completed or cancelled order' });
    }

    const reqItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!reqItems.length) {
      return res.status(400).json({ success: false, error: 'Order must contain at least 1 item' });
    }

    const taxRate = settings.show_tax === '0' ? 0 : parseFloat(settings.tax_rate || '0.05');
    const serviceRate = settings.show_service === '0' ? 0 : parseFloat(settings.service_rate || '0.00');
    let subtotal = 0;
    const cleanItems = reqItems.map((it) => {
      const qty = Math.max(1, parseInt(it.quantity || 1, 10));
      const unitPrice = Math.max(0, parseFloat(it.unit_price ?? it.price) || 0);
      subtotal += qty * unitPrice;
      return {
        product_id: it.product_id || null,
        product_name: String(it.product_name || it.name || 'Item').trim(),
        quantity: qty,
        unit_price: unitPrice,
        size_name: String(it.size_name || ''),
        addons: Array.isArray(it.addons) ? it.addons : [],
        doneness: String(it.doneness || ''),
        notes: String(it.notes || '')
      };
    });
    const discount = Math.min(subtotal, Number(order.discount || 0));
    const serviceCharge = subtotal * serviceRate;
    const tax = subtotal * taxRate;
    const total = Math.max(0, subtotal + serviceCharge + tax - discount);

    const pendingPayload = {
      items: cleanItems,
      subtotal,
      service_charge: serviceCharge,
      tax,
      total,
      note: String(req.body?.note || '').trim(),
      requested_at: new Date().toISOString()
    };

    await db.run(
      `UPDATE orders SET pending_edit_json = ?, edit_request_status = 'pending', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [JSON.stringify(pendingPayload), order.id]
    );
    await bumpSyncVersion('orders_version');
    const updated = await enrichOrderRecord(await db.get('SELECT * FROM orders WHERE id = ?', [order.id]));
    broadcast('ORDER_EDIT_REQUESTED', updated);
    res.json({ success: true, order: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Staff Approve or Reject Customer Edit Request
app.patch('/api/orders/:id/review-edit', requireAdminAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const decision = req.body?.decision === 'approve' ? 'approve' : 'reject';
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

    if (decision === 'approve' && order.pending_edit_json) {
      const edit = JSON.parse(order.pending_edit_json);
      await db.transaction(async (tx) => {
        await tx.run('DELETE FROM order_items WHERE order_id = ?', [id]);
        for (const it of edit.items || []) {
          await tx.run(
            `INSERT INTO order_items (order_id, product_id, product_name, quantity, unit_price, size_name, addons_json, doneness, notes, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              it.product_id || null,
              it.product_name,
              it.quantity,
              it.unit_price,
              it.size_name || '',
              JSON.stringify(it.addons || []),
              it.doneness || '',
              it.notes || '',
              Number(it.unit_price) * Number(it.quantity)
            ]
          );
        }
        await tx.run(
          `UPDATE orders SET subtotal = ?, service_charge = ?, tax = ?, total = ?, edit_request_status = 'approved', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [edit.subtotal, edit.service_charge, edit.tax, edit.total, id]
        );
        await tx.run(
          `INSERT INTO order_messages (order_id, sender, message) VALUES (?, 'staff', ?)`,
          [id, 'تمت الموافقة على تعديل الفاتورة وتحديث الطلب بنجاح ✓']
        );
      });
    } else {
      await db.run(
        `UPDATE orders SET edit_request_status = 'rejected', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [id]
      );
      await db.run(
        `INSERT INTO order_messages (order_id, sender, message) VALUES (?, 'staff', ?)`,
        [id, String(req.body?.staff_note || 'عذراً، تعذر تنفيذ تعديل الفاتورة لأن الطلب دخل مرحلة متقدمة.')]
      );
    }

    await bumpSyncVersion('orders_version');
    const updated = await enrichOrderRecord(await db.get('SELECT * FROM orders WHERE id = ?', [id]));
    broadcast('ORDER_STATUS_CHANGED', updated);
    res.json({ success: true, order: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Customer Requests Digital Receipt / Invoice Copy + Order Notification Sent to Their Gmail
app.post('/api/orders/:orderNumber/send-invoice-email', async (req, res) => {
  try {
    const key = decodeURIComponent(req.params.orderNumber || '').trim();
    const email = String(req.body?.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, error: 'يرجى كتابة بريد إلكتروني (Gmail) صحيح' });
    }

    const row = await db.get(
      'SELECT * FROM orders WHERE UPPER(order_number) = ? OR id = ?',
      [key.toUpperCase(), parseInt(key, 10) || -1]
    );
    if (!row) return res.status(404).json({ success: false, error: 'الفاتورة غير موجودة' });

    await db.run('UPDATE orders SET customer_email = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      email,
      row.id
    ]);
    const order = await enrichOrderRecord(await db.get('SELECT * FROM orders WHERE id = ?', [row.id]));
    const settings = await getSettings();
    const smtp = getSmtpTransporter(settings);
    if (!smtp) {
      return res.json({
        success: false,
        smtp_unconfigured: true,
        saved_email: true,
        order,
        error: 'تم حفظ بريدك في الفاتورة، لكن إرسال البريد الآلي يتطلب ضبط إعدادات SMTP في لوحة المطعم.'
      });
    }

    const brand = settings.restaurant_name_ar || settings.restaurant_name || 'SaliS Dine';
    const html = buildStyledInvoiceEmailHtml(order, settings);
    const text = buildOrderSummaryText(order, settings);

    await smtp.transporter.sendMail({
      from: `"${settings.restaurant_name || 'SaliS Dine'}" <${smtp.user}>`,
      to: email,
      subject: `إيصال فاتورة طلبك ${order.order_number} — ${brand}`,
      text,
      html
    });

    await bumpSyncVersion('orders_version');
    res.json({ success: true, sent: true, email, order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Two-Way Customer <-> Staff Live Order Chat
app.get('/api/orders/:id/messages', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    const reqNum = String(req.query.order_number || '').trim().toUpperCase();
    const isStaff = Boolean(await getAuthenticatedAdmin(req));
    if (!isStaff && (!reqNum || reqNum !== String(order.order_number).toUpperCase())) {
      return res.status(401).json({ success: false, error: 'Order verification required' });
    }
    const messages = await db.all('SELECT * FROM order_messages WHERE order_id = ? ORDER BY id ASC', [id]);
    res.json({ success: true, messages });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/orders/:id/messages', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    const text = String(req.body?.message || '').trim();
    if (!text) return res.status(400).json({ success: false, error: 'Message text required' });

    const isStaff = Boolean(await getAuthenticatedAdmin(req));
    const reqNum = String(req.body?.order_number || '').trim().toUpperCase();
    const sender = req.body?.sender === 'staff' && isStaff ? 'staff' : 'customer';
    if (sender === 'customer' && (!reqNum || reqNum !== String(order.order_number).toUpperCase())) {
      return res.status(401).json({ success: false, error: 'Order verification required' });
    }

    const ins = await db.run(
      'INSERT INTO order_messages (order_id, sender, message) VALUES (?, ?, ?)',
      [id, sender, text]
    );
    await db.run('UPDATE orders SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    await bumpSyncVersion('orders_version');
    const msg = await db.get('SELECT * FROM order_messages WHERE id = ?', [ins.lastInsertRowid]);
    broadcast('ORDER_CHAT_MESSAGE', { order_id: id, order_number: order.order_number, message: msg });
    res.json({ success: true, message: msg });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/orders/active/:tableNumber', async (req, res) => {
  try {
    const order = await db.get(
      `SELECT * FROM orders
       WHERE table_number = ? AND status NOT IN ('completed', 'cancelled')
       ORDER BY id DESC LIMIT 1`,
      [req.params.tableNumber]
    );

    if (!order) {
      return res.json({ success: true, order: null });
    }

    const enriched = await enrichOrderRecord(order);
    res.json({ success: true, order: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch('/api/orders/:id/status', requireAdminAuth, async (req, res) => {
  try {
    const { status, status_label, payment_status, payment_method } = req.body;
    const validStatus = ['received', 'preparing', 'ready', 'delivered', 'completed', 'cancelled'].includes(status)
      ? status
      : undefined;
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Order not found' });

    const nextStatus = validStatus || existing.status;
    const nextLabel = status_label !== undefined ? String(status_label || '').trim() : existing.status_label || '';
    const nextPayMethod = ['cash', 'card', 'wallet', 'instapay'].includes(String(payment_method || '').toLowerCase())
      ? String(payment_method).toLowerCase()
      : (existing.payment_method || 'cash');
    const nextPayStatus = payment_status
      ? (payment_status === 'paid' ? 'paid' : 'unpaid')
      : (nextStatus === 'completed' || nextStatus === 'delivered' ? 'paid' : (existing.payment_status || 'unpaid'));
    const nextPaidAt = nextPayStatus === 'paid'
      ? (existing.paid_at || new Date().toISOString())
      : '';

    await db.run(
      'UPDATE orders SET status = ?, status_label = ?, payment_method = ?, payment_status = ?, paid_at = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [nextStatus, nextLabel, nextPayMethod, nextPayStatus, nextPaidAt, req.params.id]
    );
    const order = await enrichOrderRecord(await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]));

    if (order && (nextStatus === 'completed' || nextStatus === 'delivered' || nextStatus === 'cancelled')) {
      const activeCount = await db.get(
        `SELECT COUNT(*) as c FROM orders WHERE table_number = ? AND status IN ('received', 'preparing', 'ready')`,
        [order.table_number]
      );
      if (Number(activeCount?.c || 0) === 0) {
        await db.run('UPDATE restaurant_tables SET status = ? WHERE table_number = ?', [
          'available',
          order.table_number
        ]);
      }
    }

    const statusArMap = {
      received: 'تم استلام طلبك بنجاح',
      preparing: 'طلبك قيد التجهيز الآن 🔥',
      ready: 'طلبك جاهز — تفضل بالحساب / الاستلام 💳🍽️',
      delivered: 'تم تسليم الطلب بالهناء والشفاء ✨',
      completed: 'تمت المحاسبة وإغلاق الفاتورة بنجاح ✓',
      cancelled: 'تم إلغاء الطلب'
    };
    const displayStatus = nextLabel || statusArMap[nextStatus] || nextStatus;

    const settings = await getSettings();
    const whatsappCustomerUrl = buildCustomerWhatsappUrl(order, displayStatus, settings);

    await bumpSyncVersion('orders_version');
    broadcast('ORDER_STATUS_CHANGED', order);

    // Non-blocking customer status email so kitchen Fire/Bump/Recall/Pay responds immediately
    const hasCustEmail = Boolean(String(order?.customer_email || '').trim());
    if (hasCustEmail) {
      sendCustomerStatusEmail(order, displayStatus, settings).catch((err) => {
        console.warn('[Status Email Async]', err?.message || err);
      });
    }

    res.json({
      success: true,
      order,
      customer_email_sent: hasCustEmail,
      whatsapp_customer_url: whatsappCustomerUrl
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Refire ticket back to kitchen prep & optionally reprint thermal slip
app.post('/api/orders/:id/refire', requireAdminAuth, async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Order not found' });

    const notePrefix = '[REFIRE 🔥]';
    const nextNotes = String(existing.notes || '').includes(notePrefix)
      ? existing.notes
      : `${notePrefix} ${existing.notes || ''}`.trim();

    await db.run(
      `UPDATE orders SET status = 'preparing', status_label = ?, notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      ['إعادة تحضير الآن 🔥', nextNotes, req.params.id]
    );
    const order = await enrichOrderRecord(await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]));
    const settings = await getSettings();
    if (!IS_VERCEL && settings.printer_enabled === '1' && settings.printer_ip) {
      const buf = EscPosPrinterService.buildOrderTicket(order, `${settings.restaurant_name || 'SaliS Dine'} [REFIRE]`);
      EscPosPrinterService.sendRaw(settings.printer_ip, parseInt(settings.printer_port || '9100', 10), buf).catch(() => {});
    }
    await bumpSyncVersion('orders_version');
    broadcast('ORDER_STATUS_CHANGED', order);
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Floor Map: update individual table occupancy status
app.patch('/api/tables/:tableNumber/status', requireAdminAuth, async (req, res) => {
  try {
    const status = ['available', 'occupied', 'reserved'].includes(req.body?.status)
      ? req.body.status
      : 'available';
    await db.run('UPDATE restaurant_tables SET status = ? WHERE table_number = ?', [
      status,
      req.params.tableNumber
    ]);
    const tables = await db.all(
      'SELECT * FROM restaurant_tables ORDER BY LENGTH(table_number) ASC, table_number ASC'
    );
    broadcast('TABLES_UPDATED', { tables });
    res.json({ success: true, tables });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/orders/test-print', requireAdminAuth, async (req, res) => {
  try {
    const settings = await getSettings();
    if (!settings.printer_ip) {
      return res.status(400).json({ success: false, error: 'Printer IP is not configured in settings' });
    }
    const sampleOrder = {
      order_number: '#TEST-01',
      table_number: '12',
      subtotal: 25,
      tax: 1.25,
      total: 26.25,
      created_at: new Date().toISOString(),
      items: [
        { quantity: 1, product_name: 'SaliS Printer Sync Test', size_name: 'Standard', notes: 'ESC/POS OK' }
      ]
    };
    const buffer = EscPosPrinterService.buildOrderTicket(sampleOrder, settings.restaurant_name);
    const printRes = await EscPosPrinterService.sendRaw(
      settings.printer_ip,
      parseInt(settings.printer_port || '9100', 10),
      buffer
    );
    res.json(printRes);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/orders/:id/reprint', requireAdminAuth, async (req, res) => {
  try {
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });

    order.items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    const settings = await getSettings();
    if (!settings.printer_ip) {
      return res.status(400).json({ success: false, error: 'Printer IP is not configured in settings' });
    }

    const buffer = EscPosPrinterService.buildOrderTicket(order, settings.restaurant_name);
    const printRes = await EscPosPrinterService.sendRaw(
      settings.printer_ip,
      parseInt(settings.printer_port || '9100', 10),
      buffer
    );
    res.json(printRes);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= WAITER CALLS ================= //

app.get('/api/waiter-calls', requireAdminAuth, async (req, res) => {
  try {
    const calls = await db.all(
      "SELECT * FROM waiter_calls WHERE status = 'pending' ORDER BY id DESC LIMIT 20"
    );
    res.json({ success: true, calls });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/waiter-call', async (req, res) => {
  try {
    const { table_number, type, notes } = req.body;
    const info = await db.run(
      'INSERT INTO waiter_calls (table_number, type, notes) VALUES (?, ?, ?)',
      [String(table_number || 'General'), type || 'call_server', notes || '']
    );
    await bumpSyncVersion('orders_version');
    const alert = {
      id: Number(info.lastInsertRowid),
      table_number: String(table_number || 'General'),
      type: type || 'call_server',
      notes: notes || '',
      status: 'pending',
      created_at: new Date().toISOString()
    };
    broadcast('WAITER_CALLED', alert);
    res.json({ success: true, alert });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch('/api/waiter-calls/:id/ack', requireAdminAuth, async (req, res) => {
  try {
    await db.run("UPDATE waiter_calls SET status = 'acknowledged' WHERE id = ?", [req.params.id]);
    await bumpSyncVersion('orders_version');
    broadcast('WAITER_CALL_ACKED', { id: parseInt(req.params.id, 10) });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= TRIVIA QUIZ & REWARD APIs ================= //

app.get('/api/trivia', async (req, res) => {
  try {
    const allQ = await db.all('SELECT * FROM trivia_questions');
    // Shuffle in JS so SQL is 100% identical across SQLite & Postgres
    for (let i = allQ.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allQ[i], allQ[j]] = [allQ[j], allQ[i]];
    }
    const questions = allQ.slice(0, 5);
    const settings = await getSettings();
    res.json({
      success: true,
      questions,
      reward: {
        enabled: settings.quiz_reward_enabled === '1',
        reward_ar: settings.quiz_reward_ar || 'خصم 10% على طلبك القادم',
        reward_en: settings.quiz_reward_en || '10% Discount on your next order',
        code: settings.quiz_code || 'WINNER10',
        discountPercent: parseInt(settings.quiz_discount_percent || '10', 10),
        minScore: parseInt(settings.quiz_min_score || '4', 10)
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SETTINGS & PERSISTENT IMAGE UPLOADS ================= //

app.get('/api/settings', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const safeSettings = sanitizeSettings(await getSettings());
    const bridgeStatus = ashrafcasioBridge.getStatus();
    res.json({ success: true, settings: safeSettings, ashrafcasio: bridgeStatus });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/settings', requireAdminAuth, async (req, res) => {
  try {
    const entries = req.body || {};
    for (const [key, value] of Object.entries(entries)) {
      if (key === 'session_secret' || key === 'legacy_menu_wiped_20261112') continue;
      if (key === 'gemini_api_key' && value === '••••••••') continue;
      if (key === 'smtp_pass' && value === '••••••••') continue;
      await setSetting(key, String(value ?? ''));
    }

    const latest = await getSettings();
    if (
      entries.ashrafcasio_ip !== undefined ||
      entries.ashrafcasio_port !== undefined ||
      entries.ashrafcasio_sync_enabled !== undefined
    ) {
      ashrafcasioBridge.updateConfig(
        latest.ashrafcasio_ip || '127.0.0.1',
        parseInt(latest.ashrafcasio_port || '8888', 10),
        !IS_VERCEL && latest.ashrafcasio_sync_enabled === '1'
      );
    }

    await bumpSyncVersion('settings_version');
    const safeLatest = sanitizeSettings(latest);
    broadcast('SETTINGS_UPDATED', safeLatest);
    res.json({ success: true, settings: safeLatest, ashrafcasio: ashrafcasioBridge.getStatus() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function saveUploadedAsset(file) {
  const mime = String(file.mimetype || 'image/png').startsWith('image/')
    ? file.mimetype
    : 'image/png';
  const id = `img-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const b64 = file.buffer.toString('base64');
  await db.run(
    'INSERT INTO media_assets (id, mime_type, data_base64) VALUES (?, ?, ?)',
    [id, mime, b64]
  );
  return `/api/media/${id}`;
}

app.post('/api/upload-logo', requireAdminAuth, imageUpload.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image uploaded' });
    const relativeUrl = await saveUploadedAsset(req.file);
    await setSetting('logo_url', relativeUrl);
    await bumpSyncVersion('settings_version');
    broadcast('SETTINGS_UPDATED', sanitizeSettings(await getSettings()));
    res.json({ success: true, logo_url: relativeUrl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/upload-image', requireAdminAuth, imageUpload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: 'No image uploaded' });
    const relativeUrl = await saveUploadedAsset(req.file);
    res.json({ success: true, image_url: relativeUrl });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SIGNATURE OFFERS CRUD API ================= //
app.get('/api/offers', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const includeAll = req.query.all === '1' && Boolean(await getAuthenticatedAdmin(req));
    const rows = includeAll
      ? await db.all('SELECT * FROM signature_offers ORDER BY sort_order ASC, id DESC')
      : await db.all('SELECT * FROM signature_offers WHERE is_active = 1 ORDER BY sort_order ASC, id DESC');
    res.json({ success: true, offers: rows || [] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/offers', requireAdminAuth, async (req, res) => {
  try {
    const b = req.body || {};
    const id = b.id ? parseInt(b.id, 10) : null;
    const titleAr = String(b.title_ar || b.title_en || '').trim();
    const titleEn = String(b.title_en || b.title_ar || '').trim();
    if (!titleAr) {
      return res.status(400).json({ success: false, error: 'يرجى كتابة عنوان العرض' });
    }

    const price = Math.max(0, parseFloat(b.price) || 0);
    const oldPrice = Math.max(0, parseFloat(b.old_price) || 0);
    let discountAr = String(b.discount_ar || '').trim();
    let discountEn = String(b.discount_en || '').trim();
    if (!discountAr && oldPrice > price && oldPrice > 0) {
      const pct = Math.round(((oldPrice - price) / oldPrice) * 100);
      if (pct > 0) {
        discountAr = `وفر ${pct}%`;
        discountEn = discountEn || `Save ${pct}%`;
      }
    }
    if (!discountEn && discountAr) discountEn = discountAr;

    const params = [
      b.product_id ? parseInt(b.product_id, 10) : null,
      titleAr,
      titleEn,
      String(b.badge_ar || 'عرض خاص 🔥').trim(),
      String(b.badge_en || b.badge_ar || 'Special Offer 🔥').trim(),
      discountAr,
      discountEn,
      String(b.desc_ar || '').trim(),
      String(b.desc_en || b.desc_ar || '').trim(),
      String(b.tags_ar || '').trim(),
      String(b.tags_en || b.tags_ar || '').trim(),
      price,
      oldPrice,
      String(b.image_url || '').trim(),
      String(b.rating || '5.0 ★').trim(),
      b.is_active === false || b.is_active === 0 || b.is_active === '0' ? 0 : 1,
      parseInt(b.sort_order || '0', 10) || 0
    ];

    let targetId = id;
    if (id) {
      await db.run(
        `UPDATE signature_offers
         SET product_id = ?, title_ar = ?, title_en = ?, badge_ar = ?, badge_en = ?,
             discount_ar = ?, discount_en = ?, desc_ar = ?, desc_en = ?,
             tags_ar = ?, tags_en = ?, price = ?, old_price = ?, image_url = ?,
             rating = ?, is_active = ?, sort_order = ?
         WHERE id = ?`,
        [...params, id]
      );
    } else {
      const ins = await db.run(
        `INSERT INTO signature_offers
         (product_id, title_ar, title_en, badge_ar, badge_en, discount_ar, discount_en,
          desc_ar, desc_en, tags_ar, tags_en, price, old_price, image_url, rating, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params
      );
      targetId = Number(ins.lastInsertRowid);
    }

    await bumpSyncVersion('offers_version');
    const saved = await db.get('SELECT * FROM signature_offers WHERE id = ?', [targetId]);
    broadcast('OFFERS_UPDATED', { offer: saved });
    res.json({ success: true, offer: saved });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.patch('/api/offers/:id/toggle', requireAdminAuth, async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM signature_offers WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ success: false, error: 'Offer not found' });
    const nextActive = Number(existing.is_active) === 1 ? 0 : 1;
    await db.run('UPDATE signature_offers SET is_active = ? WHERE id = ?', [nextActive, req.params.id]);
    await bumpSyncVersion('offers_version');
    broadcast('OFFERS_UPDATED', {});
    res.json({ success: true, is_active: nextActive });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/offers/:id', requireAdminAuth, async (req, res) => {
  try {
    await db.run('DELETE FROM signature_offers WHERE id = ?', [req.params.id]);
    await bumpSyncVersion('offers_version');
    broadcast('OFFERS_UPDATED', {});
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= SALES & PAYMENT REPORTS API ================= //
function parseOrderDateCairo(rawDateStr) {
  if (!rawDateStr) return new Date();
  const s = String(rawDateStr).trim();
  // SQLite CURRENT_TIMESTAMP produces 'YYYY-MM-DD HH:MM:SS' in UTC without 'Z'
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) {
    return new Date(s.replace(' ', 'T') + 'Z');
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

function formatDateKeyCairo(dateObj) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(dateObj);
  } catch (_) {
    return dateObj.toISOString().slice(0, 10);
  }
}

app.get('/api/admin/reports', requireAdminAuth, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const [allOrders, allItems] = await Promise.all([
      db.all('SELECT * FROM orders ORDER BY id DESC'),
      db.all('SELECT * FROM order_items ORDER BY id ASC')
    ]);

    const itemsByOrder = new Map();
    for (const it of allItems) {
      if (!itemsByOrder.has(it.order_id)) itemsByOrder.set(it.order_id, []);
      itemsByOrder.get(it.order_id).push(it);
    }

    const todayKey = formatDateKeyCairo(new Date());
    const currentMonthKey = todayKey.slice(0, 7);
    const reqMonth = String(req.query.month || '').trim();
    const reqDay = String(req.query.day || '').trim();

    const emptyPayBuckets = () => ({
      cash: { total: 0, count: 0 },
      card: { total: 0, count: 0 },
      instapay: { total: 0, count: 0 },
      wallet: { total: 0, count: 0 }
    });

    const addPayBucket = (buckets, method, amount) => {
      const m = ['cash', 'card', 'instapay', 'wallet'].includes(method) ? method : 'cash';
      buckets[m].total += amount;
      buckets[m].count += 1;
    };

    const settledOrders = [];
    const activeUnpaidOrders = [];
    const availableMonthsSet = new Set([currentMonthKey]);

    for (const o of allOrders) {
      if (o.status === 'cancelled') continue;
      const isSettled = o.payment_status === 'paid' || o.status === 'completed' || o.status === 'delivered';
      const refDate = parseOrderDateCairo(o.paid_at || o.created_at);
      const dayKey = formatDateKeyCairo(refDate);
      const monthKey = dayKey.slice(0, 7);
      availableMonthsSet.add(monthKey);

      const enriched = {
        ...o,
        day_key: dayKey,
        month_key: monthKey,
        pay_method_norm: ['cash', 'card', 'instapay', 'wallet'].includes(String(o.payment_method || '').toLowerCase())
          ? String(o.payment_method).toLowerCase()
          : 'cash',
        items: itemsByOrder.get(o.id) || []
      };

      if (isSettled) settledOrders.push(enriched);
      else activeUnpaidOrders.push(enriched);
    }

    const selectedMonth = reqMonth || currentMonthKey;

    let todaySales = 0;
    let todayOrdersCount = 0;
    let monthSales = 0;
    let monthOrdersCount = 0;
    let allTimeSales = 0;
    const allTimePayments = emptyPayBuckets();
    const monthPayments = emptyPayBuckets();
    const todayPayments = emptyPayBuckets();
    const dailyMap = new Map();
    const monthlyMap = new Map();

    for (const o of settledOrders) {
      const amt = Number(o.total || 0);
      allTimeSales += amt;
      addPayBucket(allTimePayments, o.pay_method_norm, amt);

      if (o.day_key === todayKey) {
        todaySales += amt;
        todayOrdersCount += 1;
        addPayBucket(todayPayments, o.pay_method_norm, amt);
      }

      if (!monthlyMap.has(o.month_key)) {
        monthlyMap.set(o.month_key, {
          month: o.month_key,
          total: 0,
          count: 0,
          payments: emptyPayBuckets()
        });
      }
      const mRec = monthlyMap.get(o.month_key);
      mRec.total += amt;
      mRec.count += 1;
      addPayBucket(mRec.payments, o.pay_method_norm, amt);

      if (selectedMonth === 'all' || o.month_key === selectedMonth) {
        monthSales += amt;
        monthOrdersCount += 1;
        addPayBucket(monthPayments, o.pay_method_norm, amt);

        if (!reqDay || o.day_key === reqDay) {
          if (!dailyMap.has(o.day_key)) {
            dailyMap.set(o.day_key, {
              date: o.day_key,
              total: 0,
              count: 0,
              payments: emptyPayBuckets(),
              orders: []
            });
          }
          const dRec = dailyMap.get(o.day_key);
          dRec.total += amt;
          dRec.count += 1;
          addPayBucket(dRec.payments, o.pay_method_norm, amt);
          dRec.orders.push(o);
        }
      }
    }

    const dailySummaries = Array.from(dailyMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    const monthlySummaries = Array.from(monthlyMap.values()).sort((a, b) => b.month.localeCompare(a.month));
    const availableMonths = Array.from(availableMonthsSet).sort((a, b) => b.localeCompare(a));

    const openOrdersTotal = activeUnpaidOrders.reduce((s, o) => s + Number(o.total || 0), 0);

    // Mise Sales Analytics: Quarter-hour / Hourly buckets & Best Sellers & Thermal Z-Report Totals
    const targetDateKey = reqDay || (dailySummaries[0]?.date || todayKey);
    const periodOrders = settledOrders.filter((o) =>
      reqDay ? o.day_key === reqDay : (selectedMonth === 'all' || o.month_key === selectedMonth)
    );
    const chartOrders = settledOrders.filter((o) => o.day_key === targetDateKey);

    const hourlyMap = new Map();
    for (const o of chartOrders) {
      const refDate = parseOrderDateCairo(o.paid_at || o.created_at);
      let label = '12:00';
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Africa/Cairo',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).formatToParts(refDate);
        const hh = parts.find((p) => p.type === 'hour')?.value || '12';
        const mmNum = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
        const qMin = String(Math.floor(mmNum / 15) * 15).padStart(2, '0');
        label = `${hh}:${qMin}`;
      } catch (_) {}
      if (!hourlyMap.has(label)) {
        hourlyMap.set(label, { slot: label, orders: 0, sales: 0 });
      }
      const b = hourlyMap.get(label);
      b.orders += 1;
      b.sales += Number(o.total || 0);
    }
    const timeBuckets = Array.from(hourlyMap.values()).sort((a, b) => a.slot.localeCompare(b.slot));

    const dishStatsMap = new Map();
    let periodSubtotal = 0;
    let periodTax = 0;
    let periodService = 0;
    let periodDiscount = 0;
    let periodGross = 0;
    for (const o of periodOrders) {
      periodSubtotal += Number(o.subtotal || 0);
      periodTax += Number(o.tax || 0);
      periodService += Number(o.service_charge || 0);
      periodDiscount += Number(o.discount || 0);
      periodGross += Number(o.total || 0);
      for (const it of o.items || []) {
        const key = String(it.product_name || 'Item').trim();
        if (!dishStatsMap.has(key)) {
          dishStatsMap.set(key, { name: key, qty: 0, revenue: 0 });
        }
        const rec = dishStatsMap.get(key);
        const q = Number(it.quantity || 1);
        rec.qty += q;
        rec.revenue += Number(it.subtotal || (Number(it.unit_price || 0) * q));
      }
    }
    const bestSellers = Array.from(dishStatsMap.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 8);

    const zReport = {
      scopeLabel: reqDay ? reqDay : (selectedMonth === 'all' ? 'All Time' : selectedMonth),
      checks: periodOrders.length,
      grossSales: periodGross,
      netSales: Math.max(0, periodSubtotal - periodDiscount),
      taxTotal: periodTax,
      serviceTotal: periodService,
      discountTotal: periodDiscount,
      avgCheck: periodOrders.length > 0 ? periodGross / periodOrders.length : 0,
      payments: reqDay ? (dailySummaries[0]?.payments || monthPayments) : (selectedMonth === 'all' ? allTimePayments : monthPayments)
    };

    res.json({
      success: true,
      todayKey,
      selectedMonth,
      selectedDay: reqDay || '',
      availableMonths,
      summary: {
        todaySales,
        todayOrders: todayOrdersCount,
        monthSales,
        monthOrders: monthOrdersCount,
        allTimeSales,
        allTimeOrders: settledOrders.length,
        avgOrderValue: monthOrdersCount > 0 ? monthSales / monthOrdersCount : 0,
        openOrdersCount: activeUnpaidOrders.length,
        openOrdersTotal
      },
      paymentBreakdown: {
        period: monthPayments,
        today: todayPayments,
        allTime: allTimePayments
      },
      timeBuckets,
      chartDateKey: targetDateKey,
      bestSellers,
      zReport,
      monthlySummaries,
      dailySummaries
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ================= GUEST SOCIAL WALL & REVIEWS API ================= //
app.get('/api/guest-moments', async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const rows = await db.all(
      "SELECT * FROM guest_moments WHERE status = 'approved' ORDER BY id DESC LIMIT 100"
    );
    res.json({ success: true, moments: rows || [] });
  } catch (err) {
    res.json({ success: true, moments: [] });
  }
});

app.get('/api/admin/guest-moments', requireAdminAuth, async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM guest_moments ORDER BY id DESC LIMIT 150');
    res.json({ success: true, moments: rows || [] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/guest-moments', imageUpload.single('image'), async (req, res) => {
  try {
    let imageUrl = '';
    if (req.file) {
      imageUrl = await saveUploadedAsset(req.file);
    } else if (req.body.image_base64) {
      const b64 = String(req.body.image_base64).replace(/^data:image\/\w+;base64,/, '');
      const id = `img-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      await db.run(
        'INSERT INTO media_assets (id, mime_type, data_base64) VALUES (?, ?, ?)',
        [id, 'image/jpeg', b64]
      );
      imageUrl = `/api/media/${id}`;
    }

    const guestName = String(req.body.guest_name || '').trim() || 'ضيفنا العزيز';
    const caption = String(req.body.caption || '').trim();
    const tableNumber = String(req.body.table_number || '').trim();
    const ratingRaw = parseInt(req.body.rating ?? '5', 10);
    const rating = Number.isFinite(ratingRaw) ? Math.min(5, Math.max(1, ratingRaw)) : 5;
    const entryType = imageUrl ? 'photo' : 'review';

    if (!imageUrl && !caption) {
      return res.status(400).json({ success: false, error: 'يرجى كتابة رأيك أو إضافة صورة تذكارية' });
    }

    const result = await db.run(
      'INSERT INTO guest_moments (image_url, guest_name, caption, table_number, likes_count, rating, entry_type, status) VALUES (?, ?, ?, ?, 0, ?, ?, ?)',
      [imageUrl, guestName, caption, tableNumber, rating, entryType, 'approved']
    );

    const moment = {
      id: Number(result.lastInsertRowid),
      image_url: imageUrl,
      guest_name: guestName,
      caption,
      table_number: tableNumber,
      likes_count: 0,
      rating,
      entry_type: entryType,
      created_at: new Date().toISOString()
    };

    broadcast('GUEST_MOMENT_ADDED', moment);
    res.json({ success: true, moment });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/guest-moments/:id/like', async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.run('UPDATE guest_moments SET likes_count = likes_count + 1 WHERE id = ?', [id]);
    const row = await db.get('SELECT likes_count FROM guest_moments WHERE id = ?', [id]);
    res.json({ success: true, likes_count: row ? row.likes_count : 1 });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/guest-moments/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await db.run('DELETE FROM guest_moments WHERE id = ?', [id]);
    broadcast('GUEST_MOMENT_DELETED', { id });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Final JSON Error Handler (ensures /api/* never returns HTML 500 pages)
app.use((err, req, res, next) => {
  console.error('[Express Error]', err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ success: false, error: err?.message || 'Internal Server Error' });
  }
  next(err);
});

// Local server entry point (Vercel mounts `app` via api/index.js)
if (require.main === module && server) {
  ensureReady().then(() => {
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`=======================================================`);
      console.log(`🚀 SaliS Dine Unified Single-Link SPA Server running on:`);
      console.log(`   Unified URL:  http://localhost:${PORT}/`);
      console.log(`   Table QR URL: http://localhost:${PORT}/?table=01`);
      console.log(`=======================================================`);
    });
  });
}

module.exports = app;
