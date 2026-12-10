const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plain), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain, stored) {
  if (!plain || !stored || typeof stored !== 'string') return false;
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hexHash] = parts;
    const derived = crypto.scryptSync(String(plain), salt, 64);
    const storedBuf = Buffer.from(hexHash, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }
  const a = Buffer.from(String(plain), 'utf8');
  const b = Buffer.from(stored, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const PG_URL =
  process.env.DATABASE_URL_POOLED ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  '';
const isPostgres = Boolean(PG_URL && /^postgres(ql)?:\/\//i.test(PG_URL));
const isVercel = Boolean(process.env.VERCEL);

const AUTOINCREMENT_TABLES_RE =
  /^\s*INSERT\s+INTO\s+(?:"?)(admin_users|categories|products|product_sizes|product_addons|orders|order_items|order_messages|waiter_calls|trivia_questions|signature_offers|guest_moments)(?:"?)\b/i;

const TRANSIENT_PG_RE = /ECONNRESET|ETIMEDOUT|EPIPE|Connection terminated|socket disconnected|closed unexpectedly|too many clients/i;
async function withPgRetry(op, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await op();
    } catch (err) {
      lastErr = err;
      if (i < retries && TRANSIENT_PG_RE.test(String(err?.message || err?.code || ''))) {
        await new Promise((r) => setTimeout(r, 150 * (i + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function translateToPgSql(sql) {
  let idx = 1;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function makePgRunner(clientOrPool, allowRetry = true) {
  const execQuery = (sql, params) =>
    allowRetry
      ? withPgRetry(() => clientOrPool.query(sql, params))
      : clientOrPool.query(sql, params);
  return {
    async get(sql, params = []) {
      const pgSql = translateToPgSql(sql);
      const res = await execQuery(pgSql, params);
      return res.rows[0] || undefined;
    },
    async all(sql, params = []) {
      const pgSql = translateToPgSql(sql);
      const res = await execQuery(pgSql, params);
      return res.rows;
    },
    async run(sql, params = []) {
      let pgSql = translateToPgSql(sql).trim();
      const needsReturning =
        AUTOINCREMENT_TABLES_RE.test(pgSql) && !/\bRETURNING\b/i.test(pgSql);
      if (needsReturning) {
        pgSql = pgSql.replace(/;?\s*$/, ' RETURNING id');
      }
      const res = await execQuery(pgSql, params);
      const row = res.rows && res.rows[0];
      return {
        lastInsertRowid: row && row.id !== undefined ? Number(row.id) : 0,
        changes: res.rowCount || 0
      };
    },
    async exec(sql) {
      await execQuery(sql);
    }
  };
}

let adapter;
let sqliteInstance = null;
let pgPool = null;

if (isPostgres) {
  const needsSsl =
    !/localhost|127\.0\.0\.1/i.test(PG_URL) || /sslmode=require/i.test(PG_URL);
  pgPool = new Pool({
    connectionString: PG_URL,
    ssl: needsSsl ? { rejectUnauthorized: false } : false,
    max: isVercel ? 3 : 10,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    keepAlive: true,
    allowExitOnIdle: isVercel
  });
  pgPool.on('error', (err) => {
    console.error('[PG Pool Idle Error]', err.message);
  });
  const baseRunner = makePgRunner(pgPool, true);
  adapter = {
    isPostgres: true,
    ...baseRunner,
    async transaction(fn) {
      const client = await withPgRetry(() => pgPool.connect());
      try {
        await client.query('BEGIN');
        const tx = makePgRunner(client, false);
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch (_) {}
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pgPool.end();
    }
  };
} else {
  const dbDir = isVercel
    ? path.join('/tmp', 'salis-data')
    : path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  const dbPath = path.join(dbDir, 'restaurant.db');
  sqliteInstance = new DatabaseSync(dbPath);
  sqliteInstance.exec('PRAGMA journal_mode = WAL;');
  sqliteInstance.exec('PRAGMA foreign_keys = ON;');

  const sqliteRunner = {
    async get(sql, params = []) {
      return sqliteInstance.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      return sqliteInstance.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const info = sqliteInstance.prepare(sql).run(...params);
      return {
        lastInsertRowid: Number(info.lastInsertRowid || 0),
        changes: Number(info.changes || 0)
      };
    },
    async exec(sql) {
      sqliteInstance.exec(sql);
    }
  };

  let sqliteTxQueue = Promise.resolve();
  adapter = {
    isPostgres: false,
    ...sqliteRunner,
    transaction(fn) {
      const runTx = async () => {
        sqliteInstance.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(sqliteRunner);
          sqliteInstance.exec('COMMIT;');
          return result;
        } catch (err) {
          try {
            sqliteInstance.exec('ROLLBACK;');
          } catch (_) {}
          throw err;
        }
      };
      const queued = sqliteTxQueue.then(runTx, runTx);
      sqliteTxQueue = queued.catch(() => {});
      return queued;
    },
    async close() {
      sqliteInstance.close();
    }
  };
}

async function ensureColumn(table, column, definition) {
  if (adapter.isPostgres) {
    await adapter.exec(
      `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition};`
    );
  } else {
    const cols = await adapter.all(`PRAGMA table_info(${table})`);
    if (!cols.some((c) => c.name === column)) {
      await adapter.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  }
}

async function initDatabase() {
  const ID_PK = adapter.isPostgres
    ? 'SERIAL PRIMARY KEY'
    : 'INTEGER PRIMARY KEY AUTOINCREMENT';

  await adapter.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id ${ID_PK},
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'admin'
    );

    CREATE TABLE IF NOT EXISTS categories (
      id ${ID_PK},
      name TEXT NOT NULL,
      name_ar TEXT DEFAULT '',
      icon TEXT DEFAULT 'restaurant',
      sort_order INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS products (
      id ${ID_PK},
      category_id INTEGER,
      sku TEXT DEFAULT '',
      name TEXT NOT NULL,
      name_ar TEXT DEFAULT '',
      description TEXT DEFAULT '',
      description_ar TEXT DEFAULT '',
      price REAL NOT NULL,
      image_url TEXT DEFAULT '',
      tags TEXT DEFAULT '',
      is_available INTEGER DEFAULT 1,
      prep_time TEXT DEFAULT '15 min',
      calories INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      options_json TEXT DEFAULT '[]',
      FOREIGN KEY(category_id) REFERENCES categories(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS product_sizes (
      id ${ID_PK},
      product_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      name_ar TEXT DEFAULT '',
      price_delta REAL DEFAULT 0,
      is_default INTEGER DEFAULT 0,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS product_addons (
      id ${ID_PK},
      product_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      name_ar TEXT DEFAULT '',
      price REAL DEFAULT 0,
      is_selected_default INTEGER DEFAULT 0,
      FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS restaurant_tables (
      table_number TEXT PRIMARY KEY,
      hall_name TEXT DEFAULT 'Main Dining Hall',
      hall_name_ar TEXT DEFAULT 'الصالة الرئيسية',
      seats INTEGER DEFAULT 4,
      status TEXT DEFAULT 'available'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id ${ID_PK},
      order_number TEXT UNIQUE NOT NULL,
      table_number TEXT NOT NULL,
      order_type TEXT DEFAULT 'dine_in',
      status TEXT DEFAULT 'received',
      subtotal REAL DEFAULT 0,
      tax REAL DEFAULT 0,
      service_charge REAL DEFAULT 0,
      discount REAL DEFAULT 0,
      total REAL DEFAULT 0,
      coupon_code TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      customer_name TEXT DEFAULT '',
      customer_phone TEXT DEFAULT '',
      customer_address TEXT DEFAULT '',
      synced_with_pos INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id ${ID_PK},
      order_id INTEGER NOT NULL,
      product_id INTEGER,
      product_name TEXT NOT NULL,
      quantity INTEGER DEFAULT 1,
      unit_price REAL NOT NULL,
      size_name TEXT DEFAULT '',
      addons_json TEXT DEFAULT '[]',
      doneness TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      subtotal REAL DEFAULT 0,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS waiter_calls (
      id ${ID_PK},
      table_number TEXT NOT NULL,
      type TEXT DEFAULT 'call_server',
      notes TEXT DEFAULT '',
      status TEXT DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS trivia_questions (
      id ${ID_PK},
      question_ar TEXT NOT NULL,
      question_en TEXT NOT NULL,
      options_ar TEXT NOT NULL,
      options_en TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      category TEXT DEFAULT 'general'
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS guest_moments (
      id ${ID_PK},
      image_url TEXT NOT NULL,
      guest_name TEXT NOT NULL,
      caption TEXT DEFAULT '',
      table_number TEXT DEFAULT '',
      likes_count INTEGER DEFAULT 0,
      rating INTEGER DEFAULT 5,
      entry_type TEXT DEFAULT 'review',
      status TEXT DEFAULT 'approved',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS signature_offers (
      id ${ID_PK},
      product_id INTEGER,
      title_ar TEXT NOT NULL,
      title_en TEXT DEFAULT '',
      badge_ar TEXT DEFAULT '',
      badge_en TEXT DEFAULT '',
      discount_ar TEXT DEFAULT '',
      discount_en TEXT DEFAULT '',
      desc_ar TEXT DEFAULT '',
      desc_en TEXT DEFAULT '',
      tags_ar TEXT DEFAULT '',
      tags_en TEXT DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      old_price REAL NOT NULL DEFAULT 0,
      image_url TEXT DEFAULT '',
      rating TEXT DEFAULT '5.0 ★',
      is_active INTEGER DEFAULT 1,
      sort_order INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS order_messages (
      id ${ID_PK},
      order_id INTEGER NOT NULL,
      sender TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );
  `);

  // Safe schema evolution migrations
  await ensureColumn('products', 'sort_order', 'INTEGER DEFAULT 0');
  await ensureColumn('products', 'options_json', "TEXT DEFAULT '[]'");
  await ensureColumn('orders', 'customer_name', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'customer_phone', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'customer_address', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'payment_method', "TEXT DEFAULT 'cash'");
  await ensureColumn('orders', 'payment_status', "TEXT DEFAULT 'unpaid'");
  await ensureColumn('orders', 'paid_at', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'customer_email', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'status_label', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'pending_edit_json', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'edit_request_status', "TEXT DEFAULT ''");
  await ensureColumn('orders', 'updated_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
  await ensureColumn('guest_moments', 'rating', 'INTEGER DEFAULT 5');
  await ensureColumn('guest_moments', 'entry_type', "TEXT DEFAULT 'review'");
  await ensureColumn('restaurant_tables', 'hall_name', "TEXT DEFAULT 'Main Dining Hall'");
  await ensureColumn('restaurant_tables', 'hall_name_ar', "TEXT DEFAULT 'الصالة الرئيسية'");
  await ensureColumn('restaurant_tables', 'seats', 'INTEGER DEFAULT 4');

  // Seed default Admin & Kitchen PIN (hashed via scrypt)
  const adminExisting = await adapter.get(
    'SELECT id, password FROM admin_users WHERE username = ?',
    ['admin']
  );
  if (!adminExisting) {
    await adapter.run(
      'INSERT INTO admin_users (username, password, role) VALUES (?, ?, ?)',
      ['admin', hashPassword('9470'), 'admin']
    );
  } else if (
    adminExisting.password &&
    !String(adminExisting.password).startsWith('scrypt$')
  ) {
    await adapter.run('UPDATE admin_users SET password = ? WHERE id = ?', [
      hashPassword(adminExisting.password),
      adminExisting.id
    ]);
  }

  // One-time cleanup of old demo menu items & legacy styling keys when migrating existing local DB
  const wipedFlag = await adapter.get('SELECT value FROM settings WHERE key = ?', [
    'legacy_menu_wiped_20261112'
  ]);
  if (!wipedFlag) {
    await adapter.exec(`
      DELETE FROM order_items;
      DELETE FROM orders;
      DELETE FROM product_addons;
      DELETE FROM product_sizes;
      DELETE FROM products;
      DELETE FROM categories;
      DELETE FROM waiter_calls;
    `);
    await adapter.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ['legacy_menu_wiped_20261112', '1']
    );
    await adapter.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ['bg_image_url', '/images/bg_espresso_velvet.jpg']
    );
    await adapter.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ['glass_opacity', '0.36']
    );
    await adapter.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      ['bg_dim', '0.28']
    );
  }

  const defaultSettings = [
    { key: 'restaurant_name', value: 'SaliS Dine' },
    { key: 'restaurant_name_ar', value: 'سالس داين' },
    { key: 'tagline', value: 'Smart QR Dine-In & Operations' },
    { key: 'tagline_ar', value: 'منيو ذكي وخدمة طلبات فورية' },
    { key: 'logo_url', value: '/images/default_logo.svg' },
    { key: 'primary_color', value: '#FF7A00' },
    { key: 'secondary_color', value: '#4EDEA3' },
    { key: 'background_color', value: '#FAF9F6' },
    { key: 'currency', value: '$' },
    { key: 'currency_ar', value: 'ج.م' },
    { key: 'tax_rate', value: '0.05' },
    { key: 'service_rate', value: '0.00' },
    { key: 'printer_ip', value: '192.168.1.120' },
    { key: 'printer_port', value: '9100' },
    { key: 'printer_enabled', value: '0' },
    { key: 'ashrafcasio_ip', value: '127.0.0.1' },
    { key: 'ashrafcasio_port', value: '8888' },
    { key: 'ashrafcasio_sync_enabled', value: '1' },
    {
      key: 'qr_welcome_ar',
      value: 'أهلاً وسهلاً بكم! تصفح المنيو واطلب مباشرة بكل سهولة.'
    },
    {
      key: 'qr_welcome_en',
      value: 'Welcome! Browse our curated menu and place your order effortlessly.'
    },
    { key: 'quiz_reward_enabled', value: '1' },
    { key: 'quiz_reward_ar', value: 'خصم 10% على طلبك القادم' },
    { key: 'quiz_reward_en', value: '10% Discount on your next order' },
    { key: 'quiz_code', value: 'WINNER10' },
    { key: 'quiz_discount_percent', value: '10' },
    { key: 'quiz_min_score', value: '4' },
    { key: 'gemini_api_key', value: '' },
    { key: 'ui_style_mode', value: 'glass' },
    { key: 'default_theme', value: 'dark' },
    { key: 'bg_use_custom', value: '0' },
    { key: 'bg_image_url', value: '/images/bg_espresso_velvet.jpg' },
    { key: 'bg_fit_mode', value: 'cover' },
    { key: 'glass_opacity', value: '0.36' },
    { key: 'cart_opacity', value: '0.55' },
    { key: 'glass_blur', value: '10' },
    { key: 'bg_dim', value: '0.28' },
    { key: 'color_source', value: 'custom' },
    { key: 'menu_theme_image_url', value: '' },
    { key: 'show_cart', value: '1' },
    { key: 'show_cart_waiter_btn', value: '1' },
    { key: 'show_cart_arcade_btn', value: '1' },
    { key: 'show_cart_checkout_btn', value: '1' },
    { key: 'show_tax', value: '1' },
    { key: 'show_service', value: '1' },
    { key: 'font_family', value: 'Cairo' },
    { key: 'font_scale', value: '100' },
    { key: 'font_color', value: 'auto' },
    { key: 'font_color_light', value: '#000000' },
    { key: 'font_color_dark', value: '#FFFFFF' },
    { key: 'font_contrast', value: '65' },
    { key: 'font_glow', value: '65' },
    { key: 'order_email_enabled', value: '0' },
    { key: 'order_email_to', value: '' },
    { key: 'smtp_host', value: '' },
    { key: 'smtp_port', value: '587' },
    { key: 'smtp_user', value: '' },
    { key: 'smtp_pass', value: '' },
    { key: 'order_whatsapp_enabled', value: '0' },
    { key: 'order_whatsapp_number', value: '' },
    { key: 'solid_bg_gradient_enabled', value: '1' },
    { key: 'bg_grad_start', value: '#FF7A00' },
    { key: 'bg_grad_end', value: '#4EDEA3' },
    { key: 'bg_grad_angle', value: '135' },
    { key: 'bg_grad_intensity', value: '16' },
    { key: 'card_tint_strength', value: '14' },
    { key: 'show_floating_toasts', value: '0' },
    { key: 'order_success_title_ar', value: 'شكراً لاختيارك مطعمنا! 💛' },
    { key: 'order_success_msg_ar', value: 'أهلاً بك، تم استلام طلبك بنجاح وجارٍ تجهيزه بكل عناية. يمكنك متابعة حالة الطلب أو تعديله في أي وقت باستخدام رقم الفاتورة.' },
    { key: 'order_success_title_en', value: 'Thank you for dining with us! 💛' },
    { key: 'order_success_msg_en', value: 'Welcome! Your order has been received and is being prepared fresh. Track status or request edits anytime with your invoice number.' },
    { key: 'sound_effects_enabled', value: '1' },
    { key: 'menu_view_layout', value: 'book' },
    { key: 'instapay_address', value: 'salis@instapay' },
    { key: 'instapay_phone', value: '01012345678' },
    { key: 'wallet_phone', value: '01012345678' },
    { key: 'dine_in_enabled', value: '1' },
    { key: 'takeaway_enabled', value: '1' },
    { key: 'delivery_enabled', value: '1' },
    { key: 'offers_enabled', value: '1' },
    { key: 'memories_placement', value: 'after_menu' },
    { key: 'allow_customer_order_edit', value: '1' },
    { key: 'waiter_sound_enabled', value: '1' },
    { key: 'waiter_bell_tone', value: 'classic_bell' },
    { key: 'waiter_bell_volume', value: '80' },
    { key: 'menu_version', value: '1' },
    { key: 'settings_version', value: '1' },
    { key: 'orders_version', value: '1' },
    { key: 'offers_version', value: '1' },
    { key: 'hero_preset', value: 'dahab' },
    { key: 'hero_three_theme', value: 'lounge' },
    { key: 'hero_img_1', value: '' },
    { key: 'hero_img_2', value: '' },
    { key: 'hero_img_3', value: '' },
    { key: 'hero_story1_title_ar', value: '' },
    { key: 'hero_story1_title_en', value: '' },
    { key: 'hero_story1_desc_ar', value: '' },
    { key: 'hero_story1_desc_en', value: '' },
    { key: 'hero_story2_title_ar', value: '' },
    { key: 'hero_story2_title_en', value: '' },
    { key: 'hero_story2_desc_ar', value: '' },
    { key: 'hero_story2_desc_en', value: '' },
    { key: 'hero_story3_title_ar', value: '' },
    { key: 'hero_story3_title_en', value: '' },
    { key: 'hero_story3_desc_ar', value: '' },
    { key: 'hero_story3_desc_en', value: '' },
    { key: 'hero_three_enabled', value: '1' },
    { key: 'spatial_offers_enabled', value: '1' },
    { key: 'touchable_lens_enabled', value: '1' },
    { key: 'tagline_reveal_enabled', value: '1' },
    { key: 'hero_tagline_ar', value: 'نكهة أصيلة، طلب أسرع من طاولتك، ومطبخ يعمل بدقة لأجلك' },
    { key: 'hero_tagline_en', value: 'Crafted fresh to order, delivered straight from our kitchen to your table' },
    {
      key: 'session_secret',
      value:
        process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')
    }
  ];

  for (const s of defaultSettings) {
    await adapter.run(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO NOTHING`,
      [s.key, s.value]
    );
  }

  // Upgrade legacy broken default_logo.png reference
  const logoRow = await adapter.get(
    'SELECT value FROM settings WHERE key = ?',
    ['logo_url']
  );
  if (logoRow && logoRow.value === '/images/default_logo.png') {
    const pngPath = path.join(__dirname, '..', 'public', 'images', 'default_logo.png');
    if (!fs.existsSync(pngPath)) {
      await adapter.run('UPDATE settings SET value = ? WHERE key = ?', [
        '/images/default_logo.svg',
        'logo_url'
      ]);
    }
  }

  // Seed Restaurant Tables 01..08 if empty
  const tableRow = await adapter.get(
    'SELECT COUNT(*) as count FROM restaurant_tables'
  );
  if (!tableRow || Number(tableRow.count) === 0) {
    for (let i = 1; i <= 8; i++) {
      const numStr = String(i).padStart(2, '0');
      const hall = i <= 5 ? 'Main Dining Hall' : 'VIP Terrace & Lounge';
      const hallAr = i <= 5 ? 'الصالة الرئيسية' : 'تراس كبار الشخصيات';
      const seats = i % 3 === 0 ? 6 : (i % 2 === 0 ? 4 : 2);
      await adapter.run(
        `INSERT INTO restaurant_tables (table_number, hall_name, hall_name_ar, seats, status)
         VALUES (?, ?, ?, ?, 'available')
         ON CONFLICT(table_number) DO NOTHING`,
        [numStr, hall, hallAr, seats]
      );
    }
  }

  // Seed Trivia Questions if empty (for Arcade mini-game)
  const triviaRow = await adapter.get(
    'SELECT COUNT(*) as count FROM trivia_questions'
  );
  if (!triviaRow || Number(triviaRow.count) === 0) {
    const questions = [
      {
        question_ar: 'ما هي أول سورة نزلت في القرآن الكريم كاملة أو آياتها الأولى؟',
        question_en: 'What is the first Surah revealed in the Holy Quran?',
        options_ar: JSON.stringify(['سورة العلق', 'سورة الفاتحة', 'سورة البقرة', 'سورة الإخلاص']),
        options_en: JSON.stringify(['Surah Al-Alaq', 'Surah Al-Fatiha', 'Surah Al-Baqarah', 'Surah Al-Ikhlas']),
        correct_index: 0,
        category: 'religious'
      },
      {
        question_ar: 'كم عدد أركان الإسلام؟',
        question_en: 'How many pillars of Islam are there?',
        options_ar: JSON.stringify(['3 أركان', '4 أركان', '5 أركان', '6 أركان']),
        options_en: JSON.stringify(['3 Pillars', '4 Pillars', '5 Pillars', '6 Pillars']),
        correct_index: 2,
        category: 'religious'
      },
      {
        question_ar: 'ما هي أطول سورة في القرآن الكريم؟',
        question_en: 'Which is the longest Surah in the Holy Quran?',
        options_ar: JSON.stringify(['سورة آل عمران', 'سورة البقرة', 'سورة النساء', 'سورة الأعراف']),
        options_en: JSON.stringify(['Al-Imran', 'Al-Baqarah', 'An-Nisa', 'Al-Araf']),
        correct_index: 1,
        category: 'religious'
      },
      {
        question_ar: 'ما هو الشهر الهجري الذي أنزل فيه القرآن الكريم؟',
        question_en: 'In which Hijri month was the Holy Quran revealed?',
        options_ar: JSON.stringify(['شعبان', 'رمضان', 'شوال', 'ذو الحجة']),
        options_en: JSON.stringify(['Shaban', 'Ramadan', 'Shawwal', 'Dhul-Hijjah']),
        correct_index: 1,
        category: 'religious'
      },
      {
        question_ar: 'أين كانت الهجرة النبوية الأولى في الإسلام؟',
        question_en: 'Where was the first migration (Hijrah) in Islam?',
        options_ar: JSON.stringify(['المدينة المنورة', 'الحبشة', 'الطائف', 'الشام']),
        options_en: JSON.stringify(['Madinah', 'Abyssinia (Al-Habasha)', 'Taif', 'Levant']),
        correct_index: 1,
        category: 'religious'
      },
      {
        question_ar: 'ما هو العنصر الكيميائي الذي رمزه O؟',
        question_en: 'Which chemical element has the symbol O?',
        options_ar: JSON.stringify(['الأكسجين', 'الذهب', 'الأوزون', 'الهيدروجين']),
        options_en: JSON.stringify(['Oxygen', 'Gold', 'Ozone', 'Hydrogen']),
        correct_index: 0,
        category: 'general'
      },
      {
        question_ar: 'أي دولة تشتهر بالقهوة التركية والبقلاوة؟',
        question_en: 'Which country is famous for Turkish coffee and Baklava?',
        options_ar: JSON.stringify(['إيطاليا', 'تركيا', 'إسبانيا', 'البرتغال']),
        options_en: JSON.stringify(['Italy', 'Turkey', 'Spain', 'Portugal']),
        correct_index: 1,
        category: 'general'
      }
    ];

    for (const q of questions) {
      await adapter.run(
        `INSERT INTO trivia_questions (question_ar, question_en, options_ar, options_en, correct_index, category)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [q.question_ar, q.question_en, q.options_ar, q.options_en, q.correct_index, q.category]
      );
    }
  }
}

let initPromise = null;
let initCompleted = false;

async function ensureReady() {
  if (initCompleted) return true;
  if (!initPromise) {
    initPromise = initDatabase()
      .then(() => {
        initCompleted = true;
        return true;
      })
      .catch((err) => {
        console.error('[DB Init Error — resetting promise for retry]', err.message);
        initPromise = null; // Self-heal on next request instead of permanently poisoning container
        throw err;
      });
  }
  return initPromise;
}

// Kick off warm init cleanly without creating an unhandled rejection
ensureReady().catch(() => {});

async function getSettings() {
  const rows = await adapter.all('SELECT key, value FROM settings');
  const map = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

async function setSetting(key, value) {
  await adapter.run(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [String(key), String(value ?? '')]
  );
}

async function bumpSyncVersion(key) {
  const nowVal = String(Date.now());
  await setSetting(key, nowVal);
  return nowVal;
}

module.exports = {
  db: adapter,
  ensureReady,
  get ready() {
    return ensureReady();
  },
  initDatabase,
  getSettings,
  setSetting,
  bumpSyncVersion,
  hashPassword,
  verifyPassword,
  isPostgres: adapter.isPostgres
};
