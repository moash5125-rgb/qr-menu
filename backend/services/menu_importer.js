// Heavy parsers (xlsx, pdf-parse, tesseract.js) are lazy-loaded on demand so the server starts instantaneously.
const path = require('node:path');
const fs = require('node:fs');

let _XLSX = null;
function getXlsx() {
  if (!_XLSX) _XLSX = require('xlsx');
  return _XLSX;
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;

const CATEGORY_ICON_MAP = [
  { re: /burger|برجر|سماش/i, icon: 'lunch_dining' },
  { re: /pizza|بيتزا/i, icon: 'local_pizza' },
  { re: /coffee|قهوة|اسبريسو|لاتيه|كافيه|hot drink/i, icon: 'coffee' },
  { re: /drink|beverage|mocktail|juice|عصير|عصائر|مشروب|موكتيل/i, icon: 'local_bar' },
  { re: /dessert|cake|sweet|pastry|bakery|حلو|حلويات|كيك|آيس/i, icon: 'cake' },
  { re: /salad|starter|appetizer|سلط|مقبلات|شوربة|soup/i, icon: 'eco' },
  { re: /grill|steak|bbq|chicken|meat|مشويات|ستيك|دجاج|لحم/i, icon: 'outdoor_grill' },
  { re: /pasta|spaghetti|باستا|مكرونة/i, icon: 'ramen_dining' },
  { re: /seafood|fish|shrimp|سمك|بحر|جمبري/i, icon: 'set_meal' },
  { re: /breakfast|فطور|إفطار/i, icon: 'bakery_dining' }
];

function guessCategoryIcon(name = '') {
  for (const entry of CATEGORY_ICON_MAP) {
    if (entry.re.test(name)) return entry.icon;
  }
  return 'restaurant';
}

function toWesternDigits(str = '') {
  return String(str).replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    return String(code - 0x06f0);
  });
}

function parseNumber(val, fallback = 0) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const cleaned = toWesternDigits(String(val ?? '')).replace(/[^0-9.-]/g, '');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseBooleanStock(val, fallback = 1) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number') return val ? 1 : 0;
  const s = String(val).trim().toLowerCase();
  if (['0', 'false', 'no', 'n', 'out', 'soldout', '86', 'نفد', 'غير متوفر', 'لا'].includes(s)) return 0;
  return 1;
}

function parseModifiersList(raw, isAddon = false) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((entry, idx) => {
        if (typeof entry === 'string') {
          const [namePart, pricePart] = entry.split(':');
          return {
            name: (namePart || '').trim(),
            name_ar: (namePart || '').trim(),
            ...(isAddon
              ? { price: parseNumber(pricePart, 0), is_selected_default: 0 }
              : { price_delta: parseNumber(pricePart, 0), is_default: idx === 0 ? 1 : 0 })
          };
        }
        if (entry && typeof entry === 'object') {
          const nm = String(entry.name || entry.name_en || entry.title || '').trim();
          const nmAr = String(entry.name_ar || entry.title_ar || nm).trim();
          if (!nm && !nmAr) return null;
          return {
            name: nm || nmAr,
            name_ar: nmAr || nm,
            ...(isAddon
              ? {
                  price: parseNumber(entry.price ?? entry.price_delta, 0),
                  is_selected_default: entry.is_selected_default ? 1 : 0
                }
              : {
                  price_delta: parseNumber(entry.price_delta ?? entry.price, 0),
                  is_default: entry.is_default || idx === 0 ? 1 : 0
                })
          };
        }
        return null;
      })
      .filter(Boolean);
  }

  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      return parseModifiersList(JSON.parse(str), isAddon);
    } catch (_) {}
  }

  return str
    .split(/[;|،,]/)
    .map((part, idx) => {
      const trimmed = part.trim();
      if (!trimmed) return null;
      const match = trimmed.match(/^(.+?)\s*[:=]\s*([+-]?\s*[0-9٠-٩.]+)$/);
      const name = match ? match[1].trim() : trimmed;
      const val = match ? parseNumber(match[2], 0) : 0;
      return {
        name,
        name_ar: name,
        ...(isAddon
          ? { price: val, is_selected_default: 0 }
          : { price_delta: val, is_default: idx === 0 ? 1 : 0 })
      };
    })
    .filter(Boolean);
}

function normalizeTags(raw) {
  if (!raw) return '';
  const list = Array.isArray(raw) ? raw : String(raw).split(/[,;|،]/);
  const mapped = new Set();
  for (const t of list) {
    const clean = String(t).trim().toLowerCase();
    if (!clean) continue;
    if (/vegan|plant|نباتي/.test(clean)) mapped.add('vegan');
    else if (/spicy|hot|حار/.test(clean)) mapped.add('spicy');
    else if (/chef|bestseller|popular|signature|اختيار|الأكثر/.test(clean)) mapped.add('chef');
    else if (/gf|gluten|جلوتين/.test(clean)) mapped.add('gf');
    else mapped.add(clean);
  }
  return Array.from(mapped).join(',');
}

function normalizeItem(raw, fallbackCategory = 'Main Menu', fallbackCategoryAr = 'القائمة الرئيسية') {
  if (!raw || typeof raw !== 'object') return null;

  const rawNameEn = String(raw.name_en ?? raw.name ?? raw.title_en ?? raw.title ?? raw['اسم الطبق'] ?? raw['الاسم'] ?? '').trim();
  const rawNameAr = String(raw.name_ar ?? raw.title_ar ?? raw['الاسم عربي'] ?? raw['الاسم بالعربي'] ?? '').trim();

  let name = rawNameEn;
  let name_ar = rawNameAr;
  if (!name && name_ar) name = name_ar;
  if (!name_ar && name) name_ar = name;
  if (!name) return null;

  const catEn = String(raw.category_en ?? raw.category ?? raw.section ?? raw['القسم'] ?? fallbackCategory).trim() || fallbackCategory;
  const catAr = String(raw.category_ar ?? raw.section_ar ?? raw['القسم عربي'] ?? (ARABIC_CHAR_RE.test(catEn) ? catEn : fallbackCategoryAr)).trim() || catEn;

  const descEn = String(raw.description_en ?? raw.description ?? raw.desc ?? raw['الوصف'] ?? '').trim();
  const descAr = String(raw.description_ar ?? raw.desc_ar ?? raw['الوصف عربي'] ?? descEn).trim();

  const prepRaw = raw.prep_time ?? raw.prep_time_minutes ?? raw.prep ?? raw['وقت التحضير'] ?? '10 min';
  const prep_time = typeof prepRaw === 'number' ? `${prepRaw} min` : String(prepRaw || '10 min').trim();

  const price = Math.max(0, parseNumber(raw.price ?? raw.base_price ?? raw['السعر'], 0));
  const is_available = parseBooleanStock(raw.is_available ?? raw.stock ?? raw.available ?? raw['متوفر'], 1);

  return {
    sku: String(raw.sku ?? raw.code ?? '').trim(),
    category: catEn,
    category_ar: catAr,
    category_icon: String(raw.category_icon || guessCategoryIcon(`${catEn} ${catAr}`)),
    name,
    name_ar,
    description: descEn || descAr,
    description_ar: descAr || descEn,
    price,
    image_url: String(raw.image_url ?? raw.image ?? raw.img ?? raw['الصورة'] ?? '').trim(),
    prep_time,
    calories: Math.max(0, Math.round(parseNumber(raw.calories ?? raw.kcal, 0))),
    tags: normalizeTags(raw.tags ?? raw.badges ?? raw.dietary ?? raw['الوسوم']),
    is_available,
    sizes: parseModifiersList(raw.sizes ?? raw.variations ?? raw['الأحجام'], false),
    addons: parseModifiersList(raw.addons ?? raw.modifiers ?? raw['الإضافات'], true)
  };
}

/**
 * Parses flexible JSON menu payloads into normalized staging items.
 */
function parseJsonMenu(input) {
  let data = input;
  if (typeof input === 'string') {
    const clean = input.trim().replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    data = JSON.parse(clean);
  }

  const items = [];
  const warnings = [];
  const catMap = new Map();

  if (Array.isArray(data?.categories)) {
    for (const c of data.categories) {
      if (c && (c.id !== undefined || c.name)) {
        catMap.set(String(c.id ?? c.name), {
          name: String(c.name || c.name_en || c.name_ar || 'Menu'),
          name_ar: String(c.name_ar || c.name || 'القائمة')
        });
      }
    }
  }

  // Shape 1: { menu: [{ name, name_ar, products: [...] }] }
  if (Array.isArray(data?.menu)) {
    for (const cat of data.menu) {
      const catName = String(cat.name || cat.name_en || cat.name_ar || 'Menu');
      const catNameAr = String(cat.name_ar || catName);
      const list = cat.products || cat.items || [];
      for (const p of list) {
        const norm = normalizeItem({ ...p, category: p.category || catName, category_ar: p.category_ar || catNameAr });
        if (norm) items.push(norm);
      }
    }
  } else {
    const rawList = Array.isArray(data)
      ? data
      : (Array.isArray(data?.items) ? data.items : (Array.isArray(data?.products) ? data.products : []));

    for (const raw of rawList) {
      const catInfo = raw.category_id !== undefined ? catMap.get(String(raw.category_id)) : null;
      const norm = normalizeItem(
        catInfo ? { ...raw, category: raw.category || catInfo.name, category_ar: raw.category_ar || catInfo.name_ar } : raw
      );
      if (norm) items.push(norm);
      else warnings.push('Skipped an entry missing a valid dish name.');
    }
  }

  if (items.length === 0) {
    warnings.push('No valid menu items detected in JSON payload.');
  }

  return { items, warnings, rawText: JSON.stringify(data, null, 2).slice(0, 4000) };
}

/**
 * Intelligent Auto-Section Classifier for menus lacking clear headings.
 */
function inferSmartCategory(name = '', desc = '', currentEn = 'Main Menu', currentAr = 'القائمة الرئيسية') {
  const isGeneric =
    !currentEn ||
    /^(main menu|menu|all|general|القائمة الرئيسية|عام|المنيو)$/i.test(currentEn.trim());
  if (!isGeneric) return { category: currentEn, category_ar: currentAr };

  const text = `${name} ${desc}`.toLowerCase();
  if (/سندوتش|ساندوتش|كريب|شاورما|حواوش|رغيف|برجر|تورتيلا|راب|sandwich|wrap|burger|shawarma|crepe/.test(text)) {
    if (/حلاوة|مربى|عسل|قشطة|نوتيلا|شوكولاته|حلو|sweet|nutella|halawa|jam|honey/.test(text)) {
      return { category: 'Sweet Sandwiches', category_ar: 'سندوتشات الحلو' };
    }
    return { category: 'Sandwiches', category_ar: 'السندوتشات' };
  }
  if (/حلاوة|مربى|عسل|قشطة|كيك|جاتوه|تورتة|كنافة|بقلاوة|بسبوسة|وافل|بان كيك|آيس كريم|حلويات|cake|dessert|waffle|pancake|gelato|sweet|baklava/.test(text)) {
    return { category: 'Desserts', category_ar: 'الحلويات' };
  }
  if (/قهوة|اسبريسو|لاتيه|كابتشينو|موكا|نسكافيه|شاي|عصير|سموذي|موهيتو|كوكتيل|بيبسي|كولا|مياه|ماء|مشروب|coffee|espresso|latte|tea|juice|smoothie|mojito|soda|water/.test(text)) {
    return { category: 'Beverages', category_ar: 'المشروبات' };
  }
  if (/مشوي|كباب|كفتة|شيش|فراخ|ستيك|ريش|تكا|grill|steak|bbq|kebab|kofta/.test(text)) {
    return { category: 'Grills & Mains', category_ar: 'المشويات والأطباق الرئيسية' };
  }
  if (/بيتزا|باستا|مكرونة|لازانيا|pizza|pasta|lasagna|risotto/.test(text)) {
    return { category: 'Pizza & Pasta', category_ar: 'بيتزا وباستا' };
  }
  if (/سلطة|طحينة|مخلل|عيش|خبز|ثومية|بطاطس|شوربة|مقبلات|salad|tahini|pickle|bread|soup|starter|appetizer|fries/.test(text)) {
    return { category: 'Plates & Sides', category_ar: 'أطباق ومقبلات' };
  }
  if (/طبق|فول|طعمية|بيض|شكشوكة|مسقعة|جبنة|سجق|بسطرمة|plate|foul|falafel|egg|shakshoka/.test(text)) {
    return { category: 'Plates', category_ar: 'أطباق' };
  }
  return { category: currentEn || 'Main Menu', category_ar: currentAr || 'القائمة الرئيسية' };
}

/**
 * Parses .xlsx, .xls, or .csv spreadsheet buffers into normalized staging items.
 * Handles multi-sheet workbooks, offset header rows, Arabic/English headers, inline categories, and headerless sheets.
 */
function parseSpreadsheetMenu(buffer) {
  const XLSX = getXlsx();
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return { items: [], warnings: ['Spreadsheet contains no sheets.'], rawText: '' };
  }

  const items = [];
  const warnings = [];
  const rawPreviewLines = [];

  const NAME_KEYS = /^(name|name_en|title|title_en|item|dish|product|meal|الاسم|اسم_الصنف|اسم_الطبق|الصنف|المنتج|الوجبة|الطبق)$/i;
  const NAME_AR_KEYS = /^(name_ar|title_ar|arabic_name|الاسم_عربي|الاسم_بالعربي|عربي)$/i;
  const CAT_KEYS = /^(category|category_en|section|group|type|القسم|الفئة|التصنيف|المجموعة)$/i;
  const CAT_AR_KEYS = /^(category_ar|section_ar|القسم_عربي|القسم_بالعربي)$/i;
  const PRICE_KEYS = /^(price|base_price|cost|amount|unit_price|السعر|سعر|سعر_البيع|التكلفة)$/i;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!matrix || matrix.length === 0) continue;

    // Locate real header row within first 15 rows
    let headerIdx = -1;
    let headers = [];
    for (let r = 0; r < Math.min(15, matrix.length); r++) {
      const rowCells = (matrix[r] || []).map((c) => String(c ?? '').trim());
      const nonEmpty = rowCells.filter(Boolean);
      if (nonEmpty.length < 2) continue;
      const matchesKnown = rowCells.some((c) => {
        const clean = c.toLowerCase().replace(/\s+/g, '_');
        return NAME_KEYS.test(clean) || NAME_AR_KEYS.test(clean) || PRICE_KEYS.test(clean) || CAT_KEYS.test(clean);
      });
      if (matchesKnown) {
        headerIdx = r;
        headers = rowCells.map((c) => c.toLowerCase().replace(/\s+/g, '_'));
        break;
      }
    }

    const fallbackCat = /^(sheet\d*|menu|ورقة\d*)$/i.test(sheetName.trim()) ? 'Main Menu' : sheetName.trim();
    const fallbackCatAr = ARABIC_CHAR_RE.test(fallbackCat) ? fallbackCat : (fallbackCat === 'Main Menu' ? 'القائمة الرئيسية' : fallbackCat);
    let currentInlineCat = '';
    let currentInlineCatAr = '';

    if (headerIdx !== -1) {
      for (let r = headerIdx + 1; r < matrix.length; r++) {
        const row = matrix[r] || [];
        const rowVals = row.map((c) => String(c ?? '').trim()).filter(Boolean);
        if (rowVals.length === 0) continue;

        // Detect single-cell category separator row
        if (rowVals.length === 1 && Number.isNaN(parseFloat(toWesternDigits(rowVals[0])))) {
          currentInlineCat = rowVals[0];
          currentInlineCatAr = rowVals[0];
          continue;
        }

        const normalizedRow = {};
        headers.forEach((h, cIdx) => {
          if (h) normalizedRow[h] = row[cIdx] ?? '';
        });
        if (rawPreviewLines.length < 8) rawPreviewLines.push(JSON.stringify(normalizedRow));

        const rawNameEn = String(
          normalizedRow.name || normalizedRow.name_en || normalizedRow.title || normalizedRow.title_en ||
          normalizedRow.item || normalizedRow.dish || normalizedRow.product || normalizedRow.meal ||
          normalizedRow['الاسم'] || normalizedRow['اسم_الطبق'] || normalizedRow['اسم_الصنف'] ||
          normalizedRow['الصنف'] || normalizedRow['المنتج'] || normalizedRow['الوجبة'] || normalizedRow['الطبق'] || ''
        ).trim();
        const rawNameAr = String(
          normalizedRow.name_ar || normalizedRow.title_ar || normalizedRow.arabic_name ||
          normalizedRow['الاسم_عربي'] || normalizedRow['الاسم_بالعربي'] || ''
        ).trim();

        const rawCatEn = String(
          normalizedRow.category || normalizedRow.category_en || normalizedRow.section || normalizedRow.group ||
          normalizedRow['القسم'] || normalizedRow['الفئة'] || normalizedRow['التصنيف'] ||
          currentInlineCat || fallbackCat
        ).trim();
        const rawCatAr = String(
          normalizedRow.category_ar || normalizedRow.section_ar || normalizedRow['القسم_عربي'] ||
          normalizedRow['القسم'] || normalizedRow['التصنيف'] || currentInlineCatAr || fallbackCatAr
        ).trim();

        const smartCat = inferSmartCategory(rawNameEn || rawNameAr, '', rawCatEn, rawCatAr);

        const mapped = {
          sku: normalizedRow.sku || normalizedRow.code || normalizedRow['الكود'] || '',
          category: smartCat.category,
          category_ar: smartCat.category_ar,
          name: rawNameEn || rawNameAr,
          name_ar: rawNameAr || rawNameEn,
          description: normalizedRow.description || normalizedRow.description_en || normalizedRow.desc || normalizedRow['الوصف'] || normalizedRow['ملاحظات'] || '',
          description_ar: normalizedRow.description_ar || normalizedRow.desc_ar || normalizedRow['الوصف_عربي'] || '',
          price: normalizedRow.price ?? normalizedRow.base_price ?? normalizedRow.cost ?? normalizedRow.amount ?? normalizedRow.unit_price ?? normalizedRow['السعر'] ?? normalizedRow['سعر'] ?? normalizedRow['سعر_البيع'] ?? 0,
          prep_time: normalizedRow.prep_time || normalizedRow.prep_time_minutes || normalizedRow['وقت_التحضير'] || '10 min',
          tags: normalizedRow.tags || normalizedRow.badges || normalizedRow['الوسوم'] || '',
          image_url: normalizedRow.image_url || normalizedRow.image || normalizedRow['الصورة'] || '',
          is_available: normalizedRow.is_available ?? normalizedRow.stock ?? normalizedRow.available ?? normalizedRow['متوفر'] ?? 1,
          sizes: normalizedRow.sizes || normalizedRow.variations || normalizedRow['الأحجام'] || '',
          addons: normalizedRow.addons || normalizedRow.modifiers || normalizedRow['الإضافات'] || ''
        };

        const item = normalizeItem(mapped, smartCat.category, smartCat.category_ar);
        if (item) items.push(item);
      }
    } else {
      // Headerless sheet fallback: infer dish name & numeric price column automatically per row
      for (const row of matrix) {
        const cells = (row || []).map((c) => String(c ?? '').trim()).filter(Boolean);
        if (cells.length === 0) continue;
        if (rawPreviewLines.length < 8) rawPreviewLines.push(cells.join(' | '));
        if (cells.length === 1 && !/^\d+(?:\.\d+)?$/.test(toWesternDigits(cells[0]))) {
          currentInlineCat = cells[0];
          currentInlineCatAr = cells[0];
          continue;
        }
        const priceIdx = cells.findIndex((c) => /^\d+(?:[.,]\d{1,2})?$/.test(toWesternDigits(c).replace(/[^0-9.]/g, '')) && /\d/.test(toWesternDigits(c)) && c.length <= 12);
        if (priceIdx !== -1 && cells.length >= 2) {
          const textCells = cells.filter((_, i) => i !== priceIdx);
          const itemName = textCells[0];
          const desc = textCells.slice(1).join(' - ');
          const price = parseNumber(cells[priceIdx], 0);
          const smartCat = inferSmartCategory(itemName, desc, currentInlineCat || fallbackCat, currentInlineCatAr || fallbackCatAr);
          const item = normalizeItem({
            category: smartCat.category,
            category_ar: smartCat.category_ar,
            name: itemName,
            name_ar: itemName,
            description: desc,
            description_ar: desc,
            price
          });
          if (item) items.push(item);
        }
      }
    }
  }

  if (items.length === 0) {
    warnings.push('No rows with dish names were found. Check column headers (name, name_ar, category, price) or make sure rows contain prices.');
  }

  return {
    items,
    warnings,
    rawText: rawPreviewLines.join('\n')
  };
}

/**
 * Heuristic parser converting raw extracted text from PDFs or Menu Photos into structured dishes.
 */
function parseMenuTextToItems(rawText = '') {
  const cleanText = toWesternDigits(rawText)
    .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/\r\n/g, '\n');

  // Split lines where OCR accidentally placed 2 dishes side-by-side on one row: "Dish A 25 Dish B 30"
  const rawLines = cleanText.split('\n');
  const expandedLines = [];
  for (const rl of rawLines) {
    const pre = rl.replace(/\.{2,}|_{2,}|-{3,}|•/g, ' ').replace(/\s+/g, ' ').trim();
    if (!pre) continue;
    const multiPair = pre.match(/^(.{3,}?\s+\d+(?:\.\d{1,2})?(?:\s*(?:ج\.?م|جنيه|EGP|LE|SAR|\$|£))?)\s{1,}(.{3,}?\s+\d+(?:\.\d{1,2})?(?:\s*(?:ج\.?م|جنيه|EGP|LE|SAR|\$|£))?)$/i);
    if (multiPair && !/\b(?:s|m|l|xl|small|medium|large|صغير|وسط|كبير)\b/i.test(pre)) {
      expandedLines.push(multiPair[1].trim(), multiPair[2].trim());
    } else {
      expandedLines.push(pre);
    }
  }

  const lines = expandedLines.filter((l) => l.length >= 2);
  const items = [];
  let currentCatEn = 'Main Menu';
  let currentCatAr = 'القائمة الرئيسية';

  const sectionHintRe = /^(plates?|burgers?|pizza|pizzas|starters?|appetizers?|salads?|drinks?|beverages?|mocktails?|coffee|hot drinks|cold drinks|desserts?|sweets?|sweet sandwiches?|grills?|steaks?|pasta|sandwiches?|breakfast|sides?|mains?|أطباق|اطباق|سندوتشات|السندوتشات|ساندوتشات|سندوتشات الحلو|برجر|بيتزا|مقبلات|سلطات|مشروبات|عصائر|قهوة|حلويات|مشويات|باستا|مكرونة|فطور|أطباق رئيسية|ركن .*|قسم .*)$/i;
  const priceTokenRe = /(?:[$£€]\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?\s*(?:ج\.?م|جنيه|ر\.?س|د\.?إ|sar|egp|aed|usd|le|sr|\$|£))/i;
  const trailingPriceRe = /^(.*?)\s+(?:[$£€]\s*)?(\d+(?:\.\d{1,2})?)\s*(?:ج\.?م|جنيه|ر\.?س|د\.?إ|sar|egp|aed|usd|le|sr|\$|£)?$/i;
  const leadingPriceRe = /^(?:[$£€]\s*)?(\d+(?:\.\d{1,2})?)\s*(?:ج\.?م|جنيه|ر\.?س|د\.?إ|sar|egp|aed|usd|le|sr|\$|£)?\s+(.+)$/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Pipe/Tab structured line: Name | Price | Description
    if (line.includes('|') || line.includes('\t')) {
      const cols = line.split(/\||\t/).map((c) => c.trim()).filter(Boolean);
      const priceIdx = cols.findIndex((c) => /^\d+(?:\.\d{1,2})?$/.test(c.replace(/[^0-9.]/g, '')) && /\d/.test(c));
      if (cols.length >= 2 && priceIdx !== -1) {
        const itemName = cols[0];
        const price = parseNumber(cols[priceIdx], 0);
        const desc = cols.filter((_, idx) => idx !== 0 && idx !== priceIdx).join(' - ');
        const smartCat = inferSmartCategory(itemName, desc, currentCatEn, currentCatAr);
        items.push(normalizeItem({
          category: smartCat.category,
          category_ar: smartCat.category_ar,
          name: itemName,
          name_ar: itemName,
          description: desc,
          description_ar: desc,
          price
        }));
        continue;
      }
    }

    const hasCurrencyOrPrice = priceTokenRe.test(line) || /\s\d+(?:\.\d{1,2})?$/.test(line) || /^\d+(?:\.\d{1,2})?\s/.test(line);

    // Category heading detection
    if (!hasCurrencyOrPrice && (sectionHintRe.test(line.replace(/:$/, '')) || (line.length <= 36 && line.endsWith(':')) || (line.length <= 28 && !/[.,!?()]/.test(line) && i + 1 < lines.length && (priceTokenRe.test(lines[i + 1]) || /\s\d+$|^\d+\s/.test(lines[i + 1]))))) {
      const catClean = line.replace(/:$/, '').trim();
      if (catClean.length >= 2) {
        currentCatEn = catClean;
        currentCatAr = catClean;
      }
      continue;
    }

    // Multi-size price pattern
    const multiSizeMatch = line.match(/^(.+?)\s+((?:(?:s|m|l|xl|small|medium|large|صغير|وسط|كبير)\s*[:\-]?\s*\d+(?:\.\d{1,2})?\s*[\/|,-]?\s*){2,})$/i);
    if (multiSizeMatch) {
      const dishName = multiSizeMatch[1].trim();
      const pairs = [...multiSizeMatch[2].matchAll(/(s|m|l|xl|small|medium|large|صغير|وسط|كبير)\s*[:\-]?\s*(\d+(?:\.\d{1,2})?)/gi)];
      if (pairs.length >= 2) {
        const basePrice = parseFloat(pairs[0][2]);
        const sizes = pairs.map((m, idx) => ({
          name: m[1].toUpperCase(),
          name_ar: m[1],
          price_delta: Math.max(0, Number((parseFloat(m[2]) - basePrice).toFixed(2))),
          is_default: idx === 0 ? 1 : 0
        }));
        const smartCat = inferSmartCategory(dishName, '', currentCatEn, currentCatAr);
        items.push(normalizeItem({
          category: smartCat.category,
          category_ar: smartCat.category_ar,
          name: dishName,
          name_ar: dishName,
          price: basePrice,
          sizes
        }));
        continue;
      }
    }

    // Standard single-price line (price at end or price at start)
    let dishName = '';
    let price = null;
    const tMatch = line.match(trailingPriceRe);
    const lMatch = line.match(leadingPriceRe);

    if (tMatch && tMatch[1].trim().length >= 2 && !/^\d+$/.test(tMatch[1].trim())) {
      dishName = tMatch[1].trim();
      price = parseFloat(tMatch[2]);
    } else if (lMatch && lMatch[2].trim().length >= 2 && !/^\d+$/.test(lMatch[2].trim())) {
      dishName = lMatch[2].trim();
      price = parseFloat(lMatch[1]);
    }

    if (dishName && price !== null && Number.isFinite(price)) {
      let description = '';
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1];
        const nextHasPrice = priceTokenRe.test(nextLine) || /\s\d+(?:\.\d{1,2})?$/.test(nextLine) || /^\d+(?:\.\d{1,2})?\s/.test(nextLine);
        if (!nextHasPrice && !sectionHintRe.test(nextLine.replace(/:$/, '')) && !nextLine.endsWith(':') && nextLine.length > 8) {
          description = nextLine;
          i++;
        }
      }

      let nameEn = dishName;
      let nameAr = dishName;
      if (dishName.includes('/')) {
        const parts = dishName.split('/').map((s) => s.trim()).filter(Boolean);
        if (parts.length === 2) {
          if (ARABIC_CHAR_RE.test(parts[1]) && !ARABIC_CHAR_RE.test(parts[0])) {
            nameEn = parts[0];
            nameAr = parts[1];
          } else if (ARABIC_CHAR_RE.test(parts[0]) && !ARABIC_CHAR_RE.test(parts[1])) {
            nameAr = parts[0];
            nameEn = parts[1];
          }
        }
      }

      const smartCat = inferSmartCategory(nameEn || nameAr, description, currentCatEn, currentCatAr);
      const norm = normalizeItem({
        category: smartCat.category,
        category_ar: smartCat.category_ar,
        name: nameEn,
        name_ar: nameAr,
        description,
        description_ar: description,
        price
      });
      if (norm) items.push(norm);
    }
  }

  return items;
}

/**
 * Optional Gemini API helper for high-accuracy multimodal extraction when user supplies an API key.
 */
async function extractWithGemini(apiKey, parts) {
  const prompt = [
    'Extract the complete restaurant menu from the provided content into a strict JSON array.',
    'Each element MUST follow this exact JSON shape:',
    '{"category":"English category","category_ar":"القسم بالعربي","name":"Dish Name EN","name_ar":"اسم الطبق بالعربي","description":"Short EN desc","description_ar":"وصف مختصر","price":12.50,"prep_time":"10 min","tags":"chef,spicy,vegan,gf","sizes":[{"name":"Regular","price_delta":0}],"addons":[{"name":"Extra Cheese","price":2}]}',
    'Return ONLY raw valid JSON array (no markdown fences, no commentary).'
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, ...parts] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    })
  });

  if (!res.ok) {
    throw new Error(`Gemini API responded with status ${res.status}`);
  }
  const json = await res.json();
  const textOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  return parseJsonMenu(textOut).items;
}

function reconstructTextFromOcrData(data) {
  const words = [];
  for (const blk of data?.blocks || []) {
    for (const para of blk?.paragraphs || []) {
      for (const line of para?.lines || []) {
        for (const w of line?.words || []) {
          if (w?.text?.trim() && w?.bbox) words.push(w);
        }
      }
    }
  }
  const sourceWords = words.length ? words : (data?.words || []);
  if (!Array.isArray(sourceWords) || sourceWords.length === 0) {
    return (data?.text || '').trim();
  }
  const cleanWords = sourceWords
    .filter((w) => w && w.text && w.text.trim() && w.bbox)
    .map((w) => ({
      text: w.text.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim(),
      x0: w.bbox.x0,
      x1: w.bbox.x1,
      yc: (w.bbox.y0 + w.bbox.y1) / 2
    }))
    .filter((w) => w.text.length > 0);
  if (!cleanWords.length) return (data?.text || '').trim();

  cleanWords.sort((a, b) => a.yc - b.yc || a.x0 - b.x0);
  const rows = [];
  for (const w of cleanWords) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.yc - w.yc) <= 16) {
      lastRow.words.push(w);
      lastRow.yc = (lastRow.yc * (lastRow.words.length - 1) + w.yc) / lastRow.words.length;
    } else {
      rows.push({ yc: w.yc, words: [w] });
    }
  }

  const linesOut = [];
  for (const row of rows) {
    const sorted = [...row.words].sort((a, b) => a.x0 - b.x0);
    const segments = [[sorted[0]]];
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].x0 - sorted[i - 1].x1;
      if (gap > 80) segments.push([sorted[i]]);
      else segments[segments.length - 1].push(sorted[i]);
    }
    for (const seg of segments) {
      const txt = seg.map((w) => w.text).join(' ').trim();
      if (txt) linesOut.push(txt);
    }
  }
  return linesOut.join('\n') || (data?.text || '').trim();
}

async function runTesseractOnBuffers(buffers) {
  const { createWorker, OEM, PSM } = require('tesseract.js');
  const isVercel = Boolean(process.env.VERCEL);
  const cacheDir = isVercel
    ? '/tmp/tessdata'
    : path.join(__dirname, '..', '..', 'data', 'tessdata');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
  const worker = await createWorker('ara+eng', OEM.LSTM_ONLY, {
    cachePath: cacheDir,
    errorHandler: (err) => console.warn('[Tesseract Worker Warning]', err)
  });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT || '11',
      preserve_interword_spaces: '1'
    });
    const texts = [];
    for (const buf of buffers) {
      const { data } = await worker.recognize(buf, {}, { text: true, blocks: true });
      if (data) {
        const reconstructed = reconstructTextFromOcrData(data);
        if (reconstructed) texts.push(reconstructed);
      }
    }
    return texts.join('\n');
  } finally {
    await worker.terminate();
  }
}

/**
 * Parses PDF menu files (supports both digital text PDFs and scanned image PDFs).
 */
async function parsePdfMenu(buffer, settings = {}) {
  const warnings = [];
  const apiKey = String(settings.gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
  if (apiKey) {
    try {
      const aiItems = await extractWithGemini(apiKey, [
        { inlineData: { mimeType: 'application/pdf', data: buffer.toString('base64') } }
      ]);
      if (aiItems.length > 0) {
        return { items: aiItems, warnings: ['Extracted using Gemini AI PDF Parser.'], rawText: '' };
      }
    } catch (err) {
      warnings.push(`AI parser fallback to local PDF engine: ${err.message}`);
    }
  }

  let text = '';
  const pdfMod = require('pdf-parse');
  if (typeof pdfMod.PDFParse === 'function') {
    const parser = new pdfMod.PDFParse({ data: buffer });
    try {
      const res = await parser.getText();
      text = (res && res.text ? res.text : '').trim();

      if (text.length < 30 && typeof parser.getScreenshot === 'function') {
        warnings.push('Scanned/image-based PDF detected — running local OCR (ara+eng)...');
        try {
          const shots = await parser.getScreenshot({ scale: 1.5, first: 4, imageBuffer: true, imageDataUrl: false });
          const imgBuffers = (shots?.pages || []).map((p) => p.data).filter(Boolean);
          if (imgBuffers.length > 0) {
            text = await runTesseractOnBuffers(imgBuffers);
          }
        } catch (ocrErr) {
          warnings.push(`Scanned PDF OCR unavailable in current runtime: ${ocrErr.message}`);
        }
      }
    } finally {
      try { await parser.destroy(); } catch (_) {}
    }
  } else if (typeof pdfMod === 'function') {
    const res = await pdfMod(buffer);
    text = (res && res.text ? res.text : '').trim();
  }

  const items = parseMenuTextToItems(text);
  if (items.length === 0) {
    warnings.push('Could not auto-detect price lines from this PDF. Review the raw text or adjust lines in JSON/Excel.');
  }
  return { items, warnings, rawText: text.slice(0, 6000) };
}

/**
 * Parses 1 or more clear menu photos via AI Vision (if configured) or local Tesseract OCR (ara+eng).
 */
async function parseImageMenu(files, settings = {}) {
  const warnings = [];
  const fileList = Array.isArray(files) ? files : [files];
  const apiKey = String(settings.gemini_api_key || process.env.GEMINI_API_KEY || '').trim();

  if (apiKey) {
    try {
      const parts = fileList.map((f) => ({
        inlineData: { mimeType: f.mimetype || 'image/jpeg', data: f.buffer.toString('base64') }
      }));
      const aiItems = await extractWithGemini(apiKey, parts);
      if (aiItems.length > 0) {
        return { items: aiItems, warnings: ['Extracted using Gemini AI Vision OCR.'], rawText: '' };
      }
    } catch (err) {
      warnings.push(`AI Vision fallback to local OCR: ${err.message}`);
    }
  }

  const text = await runTesseractOnBuffers(fileList.map((f) => f.buffer));
  const items = parseMenuTextToItems(text);
  if (items.length === 0) {
    warnings.push('No clear dish + price lines recognized. Make sure photo text & prices are sharp, or edit raw text below.');
  }
  return { items, warnings, rawText: text.slice(0, 6000) };
}

function buildSampleSpreadsheet(format = 'xlsx') {
  const sampleRows = [
    {
      sku: 'BUR-001',
      category: 'Gourmet Burgers',
      category_ar: 'برجر فاخر',
      name: 'Smoked Wagyu Truffle Burger',
      name_ar: 'برجر واجيو بالكمأة المدخنة',
      description: 'Dual wagyu patties, black truffle glaze, house brioche & aged cheddar.',
      description_ar: 'شريحتين لحم واغيو مع صوص الكمأة السوداء وجبن شيدر معتق في خبز بريوش.',
      price: 18.5,
      prep_time: '12 min',
      tags: 'chef',
      is_available: 1,
      sizes: 'Single:0, Double:5, Triple:9',
      addons: 'Extra Truffle Mayo:1.5, Crispy Beef Bacon:2.5',
      image_url: ''
    },
    {
      sku: 'COF-014',
      category: 'Specialty Coffee',
      category_ar: 'قهوة مختصة',
      name: 'Americano Passion Cold Brew',
      name_ar: 'أمريكانو باشن بارد',
      description: 'Double espresso shot over cold tonic & passion fruit infusion.',
      description_ar: 'إسبريسو مزدوج مع تونيك بارد ونكهة الباشن فروت المنعشة.',
      price: 5.3,
      prep_time: '4 min',
      tags: 'vegan',
      is_available: 1,
      sizes: 'Regular:0, Large:1.5',
      addons: 'Oat Milk:1.0, Extra Shot:1.5',
      image_url: ''
    },
    {
      sku: 'DES-008',
      category: 'Desserts',
      category_ar: 'حلويات',
      name: 'Saffron Pistachio Gateau',
      name_ar: 'جاتوه الزعفران والفستق',
      description: 'Persian saffron sponge with crushed pistachios and honey ganache.',
      description_ar: 'كيك الزعفران مع الفستق المجروش وكريمة العسل.',
      price: 11.4,
      prep_time: '5 min',
      tags: 'chef',
      is_available: 1,
      sizes: 'Slice:0, Whole Mini:12',
      addons: 'Vanilla Bean Gelato:2.5',
      image_url: ''
    }
  ];

  const XLSX = getXlsx();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Menu');
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from('\uFEFF' + csv, 'utf8');
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

function buildOptionsJsonFromModifiers(rawOptions, sizes = [], addons = []) {
  if (Array.isArray(rawOptions) && rawOptions.length > 0) {
    return JSON.stringify(rawOptions);
  }
  const groups = [];
  if (Array.isArray(sizes) && sizes.length > 0) {
    groups.push({
      id: 'grp_sizes',
      title: 'Size / Option',
      title_ar: 'الحجم / الاختيار',
      type: 'single',
      required: true,
      options: sizes.map((s, idx) => ({
        id: `opt_s_${idx}`,
        name: s.name || s.name_ar || 'Option',
        name_ar: s.name_ar || s.name || 'خيار',
        price_delta: Number(s.price_delta || 0),
        is_default: Boolean(s.is_default || idx === 0),
        sub_groups: []
      }))
    });
  }
  if (Array.isArray(addons) && addons.length > 0) {
    groups.push({
      id: 'grp_addons',
      title: 'Add-ons',
      title_ar: 'إضافات اختيارية',
      type: 'multi',
      required: false,
      options: addons.map((a, idx) => ({
        id: `opt_a_${idx}`,
        name: a.name || a.name_ar || 'Addon',
        name_ar: a.name_ar || a.name || 'إضافة',
        price_delta: Number(a.price || 0),
        is_default: Boolean(a.is_selected_default),
        sub_groups: []
      }))
    });
  }
  return JSON.stringify(groups);
}

/**
 * Atomically imports normalized menu items into SQLite / PostgreSQL inside a transaction.
 */
async function commitMenuToDb(db, rawItems, mode = 'merge') {
  const cleanItems = (rawItems || []).map((x) => {
    const norm = normalizeItem(x);
    if (!norm) return null;
    norm.options_json = buildOptionsJsonFromModifiers(x?.options || x?.option_groups, norm.sizes, norm.addons);
    return norm;
  }).filter(Boolean);

  if (cleanItems.length === 0) {
    throw new Error('No valid menu items to publish.');
  }

  return db.transaction(async (tx) => {
    if (mode === 'replace') {
      await tx.exec('DELETE FROM product_sizes; DELETE FROM product_addons; DELETE FROM products; DELETE FROM categories;');
    }

    let inserted = 0;
    let updated = 0;
    let categoriesCreated = 0;

    for (const item of cleanItems) {
      let cat = await tx.get(
        "SELECT id, name, name_ar FROM categories WHERE LOWER(name) = LOWER(?) OR (name_ar != '' AND name_ar = ?)",
        [item.category, item.category_ar]
      );
      if (!cat) {
        const nextRow = await tx.get('SELECT COALESCE(MAX(sort_order), 0) + 1 as "nextOrder" FROM categories');
        const nextOrder = Number(nextRow?.nextOrder || nextRow?.nextorder || 1);
        const catRes = await tx.run(
          'INSERT INTO categories (name, name_ar, icon, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
          [item.category, item.category_ar, item.category_icon || 'restaurant', nextOrder]
        );
        cat = { id: Number(catRes.lastInsertRowid) };
        categoriesCreated++;
      }

      let existingProd = item.sku
        ? await tx.get("SELECT id FROM products WHERE sku != '' AND LOWER(sku) = LOWER(?)", [item.sku])
        : null;
      if (!existingProd) {
        existingProd = await tx.get(
          "SELECT id FROM products WHERE category_id = ? AND (LOWER(name) = LOWER(?) OR (name_ar != '' AND name_ar = ?))",
          [cat.id, item.name, item.name_ar]
        );
      }

      let productId;
      if (existingProd && mode !== 'replace') {
        productId = existingProd.id;
        await tx.run(
          `UPDATE products
           SET category_id = ?, sku = ?, name = ?, name_ar = ?, description = ?, description_ar = ?, price = ?, image_url = ?, tags = ?, is_available = ?, prep_time = ?, calories = ?, options_json = ?
           WHERE id = ?`,
          [
            cat.id, item.sku, item.name, item.name_ar, item.description, item.description_ar,
            item.price, item.image_url, item.tags, item.is_available, item.prep_time, item.calories || 0,
            item.options_json || '[]', productId
          ]
        );
        updated++;
      } else {
        const pRes = await tx.run(
          `INSERT INTO products (category_id, sku, name, name_ar, description, description_ar, price, image_url, tags, is_available, prep_time, calories, options_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            cat.id, item.sku, item.name, item.name_ar, item.description, item.description_ar,
            item.price, item.image_url, item.tags, item.is_available, item.prep_time, item.calories || 0,
            item.options_json || '[]'
          ]
        );
        productId = Number(pRes.lastInsertRowid);
        inserted++;
      }

      if (item.sizes.length > 0 || mode === 'replace') {
        await tx.run('DELETE FROM product_sizes WHERE product_id = ?', [productId]);
        for (let idx = 0; idx < item.sizes.length; idx++) {
          const s = item.sizes[idx];
          await tx.run(
            'INSERT INTO product_sizes (product_id, name, name_ar, price_delta, is_default) VALUES (?, ?, ?, ?, ?)',
            [productId, s.name, s.name_ar || s.name, s.price_delta || 0, s.is_default || idx === 0 ? 1 : 0]
          );
        }
      }

      if (item.addons.length > 0 || mode === 'replace') {
        await tx.run('DELETE FROM product_addons WHERE product_id = ?', [productId]);
        for (const a of item.addons) {
          await tx.run(
            'INSERT INTO product_addons (product_id, name, name_ar, price, is_selected_default) VALUES (?, ?, ?, ?, ?)',
            [productId, a.name, a.name_ar || a.name, a.price || 0, a.is_selected_default ? 1 : 0]
          );
        }
      }
    }

    return { inserted, updated, categoriesCreated, total: cleanItems.length };
  });
}

module.exports = {
  parseJsonMenu,
  parseSpreadsheetMenu,
  parsePdfMenu,
  parseImageMenu,
  parseMenuTextToItems,
  buildSampleSpreadsheet,
  commitMenuToDb,
  normalizeItem
};
