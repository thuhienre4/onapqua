const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const zlib = require('zlib');
const render = require('./render.js');
const Tracking = require('./tracking.js');

const root = __dirname;
const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === 'production';
// The one public origin used for canonical URLs, Open Graph, sitemap and JSON-LD.
// A Railway preview domain is never a valid canonical, so it falls back to the real domain.
const configuredSiteUrl = String(process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const siteUrl = configuredSiteUrl && !/\.up\.railway\.app$/i.test(configuredSiteUrl) ? configuredSiteUrl : 'https://www.plaintoolreviews.com';
if (configuredSiteUrl && configuredSiteUrl !== siteUrl) console.warn(`SITE_URL "${configuredSiteUrl}" ignored; using ${siteUrl}. Set SITE_URL=${siteUrl} in Railway.`);
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(root, '.data');
const offersFile = path.join(dataDir, 'offers.json');
const storesFile = path.join(dataDir, 'stores.json');
const subscribersFile = path.join(dataDir, 'subscribers.json');
const postsFile = path.join(dataDir, 'posts.json');
// Keep compatibility with the misspelled Railway variable that existed before
// the production backend was added. ADMIN_PASSWORD remains the canonical key.
// Trimmed so a stray space or newline pasted into Railway does not lock the admin out.
const adminPassword = String(process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWRD || '').trim();
const adminEmails = new Set(String(process.env.ADMIN_EMAILS || 'hn084933@gmail.com,ecorpenglishbtl@gmail.com')
  .split(',').map((email) => email.trim().toLowerCase()).filter(Boolean));
// Sessions are signed tokens rather than in-memory entries, so admins stay signed in
// across deploys, restarts and multiple instances. Changing ADMIN_PASSWORD signs everyone out.
const sessionSecret = crypto.createHash('sha256').update(`onapqua-admin-session:${process.env.SESSION_SECRET || adminPassword}`).digest();
const sessionMaxAge = 7 * 24 * 60 * 60;
const loginAttempts = new Map();
const dataCache = new Map();

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function ensureData() {
  fs.mkdirSync(dataDir, { recursive: true });
  for (const [target, seed] of [[offersFile, 'offers.json'], [storesFile, 'stores.json'], [postsFile, 'posts.json']]) {
    if (!fs.existsSync(target)) fs.copyFileSync(path.join(root, 'seed', seed), target);
  }
  if (!fs.existsSync(subscribersFile)) fs.writeFileSync(subscribersFile, '[]\n');
  importSeedPosts();
  importSeedOffers();
  removeRetiredPosts();
  renameDefaultAuthor();
}

// Articles are signed with one consistent pen name (see the About page) instead of
// the old generic "onapqua. Editorial" byline.
const authorName = 'Alex Tran';
function renameDefaultAuthor() {
  let posts = [];
  try { posts = JSON.parse(fs.readFileSync(postsFile, 'utf8')); } catch { return; }
  if (!Array.isArray(posts)) return;
  let changed = false;
  for (const post of posts) {
    if (!post.author || post.author === 'onapqua. Editorial') { post.author = authorName; changed = true; }
  }
  if (!changed) return;
  fs.writeFileSync(postsFile, `${JSON.stringify(posts, null, 2)}
`);
  dataCache.delete(postsFile);
}

// Each article has a language; English listings and French listings stay separate.
const langOf = (post) => (post.lang === 'fr' ? 'fr' : 'en');

// Reviews and coupons taken down on purpose. They are removed from live data on
// startup and, because they stay in the seed ledgers, never re-imported.
const retiredPostIds = new Set(['review_topaz_labs']);
const retiredOfferIds = new Set(['offer_topaz_photo_year', 'offer_topaz_web_image']);

function removeRetired(file, retiredIds) {
  let items = [];
  try { items = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
  if (!Array.isArray(items)) return;
  const kept = items.filter((item) => !retiredIds.has(item.id));
  if (kept.length === items.length) return;
  fs.writeFileSync(file, `${JSON.stringify(kept, null, 2)}
`);
  dataCache.delete(file);
}

function removeRetiredPosts() {
  removeRetired(postsFile, retiredPostIds);
  removeRetired(offersFile, retiredOfferIds);
}

// Seed coupons are added once each (by id), so offers an admin deletes stay deleted.
function importSeedOffers() {
  const ledgerFile = path.join(dataDir, 'seeded-offers.json');
  let imported = [];
  try { imported = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')); } catch { /* first run */ }
  let seedOffers = [];
  try { seedOffers = JSON.parse(fs.readFileSync(path.join(root, 'seed', 'offers.json'), 'utf8')); } catch { return; }
  const seen = new Set(imported);
  const pending = seedOffers.filter((offer) => offer.id && !seen.has(offer.id));
  let offers = [];
  try { offers = JSON.parse(fs.readFileSync(offersFile, 'utf8')); } catch { /* treat as empty */ }
  // Newer seed versions refresh seed offers an admin has never edited (updatedAt still equals createdAt).
  const seedById = new Map(seedOffers.map((offer) => [offer.id, offer]));
  let upgraded = 0;
  offers = offers.map((offer) => {
    const seed = seedById.get(offer.id);
    if (!seed || Number(seed.seedVersion || 1) <= Number(offer.seedVersion || 1) || offer.updatedAt !== offer.createdAt) return offer;
    upgraded += 1;
    return { ...seed, clicks: Number(offer.clicks || 0), reveals: Number(offer.reveals || 0), visible: offer.visible, featured: offer.featured };
  });
  if (!pending.length && !upgraded) return;
  const existing = new Set(offers.map((offer) => offer.id));
  offers.push(...pending.filter((offer) => !existing.has(offer.id)));
  fs.writeFileSync(offersFile, `${JSON.stringify(offers, null, 2)}\n`);
  fs.writeFileSync(ledgerFile, `${JSON.stringify([...imported, ...pending.map((offer) => offer.id)], null, 2)}\n`);
}

// Seed reviews added after a site already has data are imported once each; the
// ledger keeps reviews an admin deleted from coming back on the next restart.
function importSeedPosts() {
  const ledgerFile = path.join(dataDir, 'seeded-posts.json');
  let imported = [];
  try { imported = JSON.parse(fs.readFileSync(ledgerFile, 'utf8')); } catch { /* first run */ }
  const seen = new Set(imported);
  let seedPosts = [];
  try { seedPosts = JSON.parse(fs.readFileSync(path.join(root, 'seed', 'posts.json'), 'utf8')); } catch { return; }
  const pending = seedPosts.filter((post) => post.id && !seen.has(post.id));
  let posts = [];
  try { posts = JSON.parse(fs.readFileSync(postsFile, 'utf8')); } catch { /* treat as empty */ }
  // Newer seed versions refresh seed posts an admin has never edited (updatedAt still equals createdAt).
  const seedById = new Map(seedPosts.map((post) => [post.id, post]));
  let upgraded = 0;
  posts = posts.map((post) => {
    const seed = seedById.get(post.id);
    if (!seed || Number(seed.seedVersion || 1) <= Number(post.seedVersion || 1) || post.updatedAt !== post.createdAt) return post;
    upgraded += 1;
    return { ...seed, clicks: Number(post.clicks || 0), published: post.published, featured: post.featured };
  });
  if (!pending.length && !upgraded) return;
  const existing = new Set(posts.map((post) => post.id));
  posts.push(...pending.filter((post) => !existing.has(post.id)));
  fs.writeFileSync(postsFile, `${JSON.stringify(posts, null, 2)}\n`);
  fs.writeFileSync(ledgerFile, `${JSON.stringify([...imported, ...pending.map((post) => post.id)], null, 2)}\n`);
}

function readArray(file) {
  if (dataCache.has(file)) return dataCache.get(file);
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    const items = Array.isArray(value) ? value : [];
    dataCache.set(file, items);
    return items;
  } catch {
    dataCache.set(file, []);
    return [];
  }
}

function writeArray(file, value) {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(temporary, file);
  dataCache.set(file, value);
}

function send(res, status, body = '', type = 'text/plain; charset=utf-8', extra = {}) {
  const headers = {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; upgrade-insecure-requests",
    ...(production ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}),
    ...extra,
  };
  const accepts = String(res.req?.headers['accept-encoding'] || '');
  if (/gzip/.test(accepts) && /^(text\/|application\/(json|javascript|xml)|image\/svg)/.test(type) && Buffer.byteLength(body) > 1024) {
    body = zlib.gzipSync(body);
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
  }
  res.writeHead(status, headers);
  res.end(body);
}

function json(res, status, value, extra = {}) {
  send(res, status, JSON.stringify(value), 'application/json; charset=utf-8', { 'Cache-Control': 'no-store', ...extra });
}

function publicJson(req, res, value, maxAge = 30) {
  const payload = JSON.stringify(value);
  const etag = `W/\"${crypto.createHash('sha1').update(payload).digest('base64url')}\"`;
  const headers = { ETag: etag, 'Cache-Control': `public, max-age=${maxAge}, stale-while-revalidate=120` };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ...headers, 'X-Content-Type-Options': 'nosniff' });
    return res.end();
  }
  return send(res, 200, payload, 'application/json; charset=utf-8', headers);
}

async function body(req, limit = 2_000_000) {
  let value = '';
  for await (const chunk of req) {
    value += chunk;
    if (Buffer.byteLength(value) > limit) throw new Error('Request is too large.');
  }
  return value ? JSON.parse(value) : {};
}

function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map((part) => part.trim().split('='))
    .filter(([key, value]) => key && value).map(([key, value]) => [key, decodeURIComponent(value)]));
}

function signSession(email) {
  const payload = Buffer.from(JSON.stringify({ email, exp: Date.now() + sessionMaxAge * 1000 })).toString('base64url');
  return `${payload}.${crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url')}`;
}

function session(req) {
  const [payload, signature] = String(cookies(req).review_admin || '').split('.');
  if (!payload || !signature || !adminPassword) return null;
  if (!safeEqual(signature, crypto.createHmac('sha256', sessionSecret).update(payload).digest('base64url'))) return null;
  try {
    const current = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return current.exp > Date.now() && adminEmails.has(current.email) ? current : null;
  } catch { return null; }
}

function requireAdmin(req, res) {
  const current = session(req);
  if (!current) json(res, 401, { error: 'Admin login required.' });
  return current;
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left)); const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function text(value, max = 500) { return String(value ?? '').trim().slice(0, max); }
function identifier(prefix) { return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`; }
function safeUrl(value) {
  let raw = String(value || '').trim();
  if (/^[\w.-]+\.[a-z]{2,}(?:[/?#]|$)/i.test(raw)) raw = `https://${raw}`;
  const parsed = new URL(raw);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Only HTTP/HTTPS links are allowed.');
  return parsed.toString();
}
function safeImageUrl(value) {
  const image = text(value, 1500);
  if (!image) return '';
  if (image.startsWith('/') && !image.startsWith('//')) return image;
  return safeUrl(image);
}
function slug(value) { return text(value, 160).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }

function hostname(value) {
  try { return new URL(safeUrl(value)).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function normalizedFieldKey(value) {
  return String(value).trim().replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().replace(/[\s-]+/g, '_');
}

function destinationHostname(value) {
  try {
    const current = new URL(safeUrl(value));
    for (const key of ['url', 'u', 'target', 'redirect', 'redirect_url', 'destination', 'destination_url', 'merchant_url', 'landing_page']) {
      const candidate = current.searchParams.get(key);
      if (!candidate) continue;
      try { const target = new URL(safeUrl(decodeURIComponent(candidate))); return target.hostname.replace(/^www\./, ''); } catch { /* use affiliate hostname */ }
    }
    return current.hostname.replace(/^www\./, '');
  } catch { return ''; }
}

function logoForDomain(domain) {
  const clean = hostname(domain) || text(domain, 180).replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
  return clean ? `https://www.google.com/s2/favicons?sz=256&domain=${encodeURIComponent(clean)}` : '';
}

function cleanOffer(payload, previous = {}) {
  const brand = text(payload.brand ?? previous.brand, 160);
  const title = text(payload.title ?? previous.title, 240);
  if (!brand || !title) throw new Error('Brand and title are required.');
  return {
    ...previous,
    id: previous.id || text(payload.id, 100) || identifier('offer'),
    storeId: text(payload.storeId ?? previous.storeId, 100), brand,
    domain: text(payload.domain ?? previous.domain, 180).replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
    title, type: payload.type === 'deal' ? 'deal' : 'code',
    code: text(payload.code ?? previous.code, 120), discount: text(payload.discount ?? previous.discount, 100),
    link: safeUrl(payload.link ?? previous.link), category: text(payload.category ?? previous.category, 120) || 'Other',
    description: text(payload.description ?? payload.review ?? previous.description, 1200),
    expiry: text(payload.expiry ?? previous.expiry, 40), logo: text(payload.logo ?? previous.logo, 1000),
    visible: payload.visible !== false, featured: payload.featured === true,
    order: Number.isFinite(Number(payload.order)) ? Number(payload.order) : Number(previous.order || 0),
    clicks: Number(previous.clicks || 0), reveals: Number(previous.reveals || 0),
    createdAt: previous.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

function firstValue(source, keys, fallback = '') {
  for (const key of keys) {
    if (source[key] !== undefined && source[key] !== null && String(source[key]).trim() !== '') return source[key];
  }
  return fallback;
}

function booleanValue(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (value === undefined || value === null || value === '') return fallback;
  return !['0', 'false', 'no', 'off', 'hidden', 'inactive'].includes(String(value).trim().toLowerCase());
}

function normalizeBatchOffer(source = {}) {
  const item = Object.fromEntries(Object.entries(source).map(([key, value]) => [normalizedFieldKey(key), value]));
  const rawType = String(firstValue(item, ['type', 'offer_type', 'kind'])).toLowerCase();
  const code = firstValue(item, ['code', 'coupon_code', 'promo_code', 'voucher_code']);
  const namedBrand = firstValue(item, ['brand', 'brand_name', 'store', 'store_name', 'merchant', 'merchant_name', 'label', 'shop']);
  const explicitDiscount = firstValue(item, ['discount', 'discount_value', 'saving']);
  const offerColumnIsBrand = !namedBrand && Boolean(item.offer && item.title && explicitDiscount);
  return {
    brand: namedBrand || (offerColumnIsBrand ? item.offer : ''),
    domain: firstValue(item, ['domain', 'store_domain', 'merchant_domain', 'brand_domain', 'website', 'website_url', 'store_url']),
    title: firstValue(item, ['title', 'name', 'offer_title', 'coupon_title', 'deal_title']),
    type: ['deal', 'promotion', 'sale'].includes(rawType) ? 'deal' : ['code', 'coupon', 'voucher'].includes(rawType) ? 'code' : code ? 'code' : 'deal',
    code,
    discount: explicitDiscount || (offerColumnIsBrand ? '' : item.offer),
    link: firstValue(item, ['link', 'url', 'affiliate_link', 'affiliate_url', 'affiliate', 'tracking_link', 'tracking_url', 'destination_url']),
    category: firstValue(item, ['category', 'industry'], 'Other'),
    description: firstValue(item, ['description', 'review', 'details', 'terms']),
    expiry: firstValue(item, ['expiry', 'expires', 'expiration', 'expiration_date', 'end_date']),
    logo: firstValue(item, ['logo', 'logo_url', 'brand_logo', 'brand_logo_url', 'merchant_logo', 'store_logo', 'image', 'image_url']),
    order: Number(firstValue(item, ['order', 'sort_order', 'priority'], 0)) || 0,
    visible: booleanValue(firstValue(item, ['visible', 'active', 'published', 'status'], true), true),
    featured: booleanValue(firstValue(item, ['featured', 'is_featured'], false), false),
  };
}

function offerFingerprint(offer) {
  return [offer.brand, offer.code || offer.title, offer.link].map((value) => String(value || '').trim().toLowerCase()).join('|');
}

function prepareBatchOffers(items, currentOffers = [], currentStores = []) {
  const existing = new Set(currentOffers.map(offerFingerprint));
  const accepted = new Set();
  const ready = [];
  const errors = [];
  const duplicates = [];
  items.slice(0, 500).forEach((source, index) => {
    try {
      if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('Row must be an object.');
      const offer = cleanOffer(normalizeBatchOffer(source));
      const fingerprint = offerFingerprint(offer);
      if (existing.has(fingerprint) || accepted.has(fingerprint)) {
        duplicates.push({ row: index + 2, brand: offer.brand, title: offer.title, reason: existing.has(fingerprint) ? 'Already exists' : 'Repeated in upload' });
        return;
      }
      accepted.add(fingerprint);
      ready.push(offer);
    } catch (error) {
      errors.push({ row: index + 2, title: text(source?.title || source?.name, 160), error: error.message });
    }
  });
  const storesByLabel = new Map();
  currentStores.forEach((store) => storesByLabel.set(slug(store.name), store));
  const plannedStores = new Map();
  const usedStoreIds = new Set(currentStores.map((store) => store.id));
  const storeGroups = new Map();

  ready.forEach((offer) => {
    const labelKey = slug(offer.brand) || 'store';
    let store = storesByLabel.get(labelKey) || plannedStores.get(labelKey);
    if (!store) {
      let storeId = `store_${labelKey}`;
      let suffix = 2;
      while (usedStoreIds.has(storeId)) { storeId = `store_${labelKey}_${suffix}`; suffix += 1; }
      usedStoreIds.add(storeId);
      const domain = offer.domain || destinationHostname(offer.link);
      store = cleanStore({ id: storeId, name: offer.brand, domain, slug: labelKey, category: offer.category, logo: offer.logo || logoForDomain(domain), description: `Coupons and deals from ${offer.brand}.`, visible: true });
      plannedStores.set(labelKey, store);
    }
    offer.storeId = store.id;
    if (!offer.domain) offer.domain = store.domain;
    if (!offer.logo) offer.logo = store.logo || logoForDomain(store.domain);
    const group = storeGroups.get(store.id) || { storeId: store.id, name: store.name, domain: store.domain, status: plannedStores.has(labelKey) ? 'new' : 'existing', offers: 0, codes: 0, deals: 0, affiliateLinks: new Set() };
    group.offers += 1;
    group[offer.type === 'code' ? 'codes' : 'deals'] += 1;
    group.affiliateLinks.add(offer.link);
    storeGroups.set(store.id, group);
  });

  return { items: ready, storesToCreate: [...plannedStores.values()], storeGroups: [...storeGroups.values()].map((group) => ({ ...group, affiliateLinks: group.affiliateLinks.size })), errors, duplicates, total: items.length };
}

function lines(value, max = 12) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
  return items.map((item) => text(item, 240)).filter(Boolean).slice(0, max);
}

function rating(value) {
  const number = Math.round(Number(value) * 2) / 2;
  return Number.isFinite(number) ? Math.min(5, Math.max(0, number)) : 0;
}

// Accepts [{label, url}] or text lines "Label | https://url"; keeps valid http(s) links only.
function sourceList(value) {
  const items = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/).map((line) => {
    const [label, url] = line.includes('|') ? line.split('|') : ['', line];
    return { label, url };
  });
  return items.map((item) => {
    try {
      const url = safeUrl(text(item.url, 1500));
      return { label: text(item.label, 160) || new URL(url).hostname.replace(/^www\./, ''), url };
    } catch { return null; }
  }).filter(Boolean).slice(0, 20);
}

function cleanPost(payload, previous = {}) {
  const title = text(payload.title ?? previous.title, 240);
  if (!title) throw new Error('Post title is required.');
  const affiliateUrl = text(payload.affiliateUrl ?? previous.affiliateUrl, 2000);
  return {
    ...previous,
    id: previous.id || text(payload.id, 100) || identifier('post'),
    title,
    slug: slug(payload.slug ?? previous.slug ?? title),
    excerpt: text(payload.excerpt ?? previous.excerpt, 600),
    content: text(payload.content ?? previous.content, 20_000),
    category: text(payload.category ?? previous.category, 120) || 'Guides',
    brand: text(payload.brand ?? previous.brand, 160),
    image: safeImageUrl(payload.image ?? previous.image),
    logo: safeImageUrl(payload.logo ?? previous.logo),
    sources: sourceList(payload.sources ?? previous.sources),
    sourceUrl: payload.sourceUrl || previous.sourceUrl ? safeUrl(payload.sourceUrl ?? previous.sourceUrl) : '',
    affiliateUrl: affiliateUrl ? safeUrl(affiliateUrl) : '',
    ctaLabel: text(payload.ctaLabel ?? previous.ctaLabel, 60),
    seoTitle: text(payload.seoTitle ?? previous.seoTitle, 90),
    metaDescription: text(payload.metaDescription ?? previous.metaDescription, 200),
    bestFor: text(payload.bestFor ?? previous.bestFor, 120),
    hubs: lines(payload.hubs ?? previous.hubs, 7).flatMap((item) => item.split(',')).map((item) => item.trim().toLowerCase()).filter((item) => ['wordpress', 'seo', 'marketing', 'hosting', 'proxy', 'productivity', 'business'].includes(item)),
    criteria: lines(payload.criteria ?? (previous.criteria || []).map((item) => `${item.label} | ${item.score}`), 8).map((line) => {
      const [label, score] = String(typeof line === 'string' ? line : `${line.label} | ${line.score}`).split('|').map((part) => part.trim());
      return { label: text(label, 40), score: rating(score) };
    }).filter((item) => item.label && item.score),
    sponsored: payload.sponsored === undefined ? previous.sponsored === true : payload.sponsored === true,
    rating: rating(payload.rating ?? previous.rating),
    price: text(payload.price ?? previous.price, 120),
    pros: lines(payload.pros ?? previous.pros),
    cons: lines(payload.cons ?? previous.cons),
    author: text(payload.author ?? previous.author, 100) || authorName,
    lang: (payload.lang ?? previous.lang) === 'fr' ? 'fr' : 'en',
    clicks: Number(previous.clicks || 0),
    published: payload.published === true,
    featured: payload.featured === true,
    publishedAt: text(payload.publishedAt ?? previous.publishedAt, 40) || new Date().toISOString(),
    createdAt: previous.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function isPrivateAddress(address) {
  const value = String(address || '').toLowerCase();
  if (value === '::1' || value === '0.0.0.0' || value.startsWith('fe80:') || value.startsWith('fc') || value.startsWith('fd')) return true;
  const ipv4 = value.replace(/^::ffff:/, '');
  const parts = ipv4.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  return parts[0] === 10 || parts[0] === 127 || parts[0] === 0 || (parts[0] === 169 && parts[1] === 254) || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168);
}

async function validateOfficialUrl(value) {
  const parsed = new URL(safeUrl(value));
  if (parsed.username || parsed.password || parsed.port) throw new Error('Official URL must not contain credentials or a custom port.');
  if (parsed.hostname === 'localhost' || parsed.hostname.endsWith('.local')) throw new Error('Local URLs are not allowed.');
  if (net.isIP(parsed.hostname) && isPrivateAddress(parsed.hostname)) throw new Error('Private network URLs are not allowed.');
  const addresses = await dns.lookup(parsed.hostname, { all: true });
  if (!addresses.length || addresses.some((item) => isPrivateAddress(item.address))) throw new Error('The official URL resolves to a private network.');
  return parsed;
}

function decodeHtml(value) {
  return String(value || '').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim();
}

function metaValue(html, key) {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];
  return decodeHtml(patterns.map((pattern) => html.match(pattern)?.[1]).find(Boolean) || '');
}

async function extractOfficialMetadata(sourceUrl) {
  let current = await validateOfficialUrl(sourceUrl);
  let response;
  for (let redirect = 0; redirect < 4; redirect += 1) {
    response = await fetch(current, { redirect: 'manual', signal: AbortSignal.timeout(12_000), headers: { 'User-Agent': 'PlainToolReviewsBot/1.0 (+official metadata preview)', Accept: 'text/html,application/xhtml+xml' } });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      current = await validateOfficialUrl(new URL(response.headers.get('location'), current).toString());
      continue;
    }
    break;
  }
  if (!response?.ok) {
    const brand = current.hostname.replace(/^www\./, '');
    const excerpt = `A practical overview of ${brand}, its main features and the details shoppers should review before choosing an offer.`;
    return {
      sourceUrl: current.toString(),
      title: `${brand} Review: Features, Offers and Buying Notes`,
      excerpt,
      content: `${excerpt}\n\nThis Plain Tool Reviews guide takes an independent look at the official product experience, who it may suit and the important pricing, availability and offer terms to verify directly on the merchant website.`,
      image: `https://www.google.com/s2/favicons?sz=256&domain=${encodeURIComponent(current.hostname)}`,
      brand,
      category: 'Reviews',
      warning: `The official page blocked metadata extraction (HTTP ${response?.status || 'error'}), so a domain-based draft and logo fallback were used.`,
    };
  }
  if (!String(response.headers.get('content-type') || '').includes('text/html')) throw new Error('Official URL must return an HTML page.');
  const declaredSize = Number(response.headers.get('content-length') || 0);
  if (declaredSize > 2_000_000) throw new Error('Official page is too large to extract safely.');
  const html = (await response.text()).slice(0, 2_000_000);
  const title = metaValue(html, 'og:title') || metaValue(html, 'twitter:title') || decodeHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  const description = metaValue(html, 'og:description') || metaValue(html, 'description') || metaValue(html, 'twitter:description');
  const rawImage = metaValue(html, 'og:image') || metaValue(html, 'twitter:image');
  const image = rawImage ? new URL(rawImage, current).toString() : `https://www.google.com/s2/favicons?sz=256&domain=${encodeURIComponent(current.hostname)}`;
  const brand = decodeHtml(metaValue(html, 'og:site_name')) || current.hostname.replace(/^www\./, '');
  const draftTitle = title || `${brand} Review: Features, Offers and Buying Notes`;
  const excerpt = description || `A practical overview of ${brand}, its main features and the details shoppers should review before choosing an offer.`;
  const content = `${excerpt}\n\nThis Plain Tool Reviews guide takes an independent look at the official product experience, who it may suit and the important pricing, availability and offer terms to verify directly on the merchant website.`;
  return { sourceUrl: current.toString(), title: draftTitle, excerpt, content, image, brand, category: 'Reviews' };
}

function cleanStore(payload, previous = {}) {
  const name = text(payload.name ?? previous.name, 160);
  const domain = text(payload.domain ?? previous.domain, 180).replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!name || !domain) throw new Error('Store name and domain are required.');
  return {
    ...previous, id: previous.id || text(payload.id, 100) || identifier('store'), name, domain,
    slug: slug(payload.slug ?? previous.slug ?? name), category: text(payload.category ?? previous.category, 120) || 'Other',
    description: text(payload.description ?? previous.description, 1200), logo: text(payload.logo ?? previous.logo, 1000),
    visible: payload.visible !== false, createdAt: previous.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
}

// Offers disappear the day after their expiry date. Free-text expiries without a year never expire.
function isExpired(offer) {
  const value = text(offer.expiry);
  const time = /\b20\d\d\b/.test(value) ? Date.parse(value) : NaN;
  return Number.isFinite(time) && time + 86400000 <= Date.now();
}

function publicOffer(offer) {
  const { code, ...safe } = offer;
  const value = text(code);
  // A short tail ("••••20") shows readers a real code exists without giving it away.
  return { ...safe, hasCode: Boolean(value), codeHint: value ? value.slice(-Math.min(2, Math.floor(value.length / 3))) : '' };
}

function clientIp(req) { return text(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown', 100).split(',')[0]; }

function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/admin') pathname = '/admin.html';
  if (pathname === '/fr') { res.writeHead(301, { Location: '/fr/' }); return res.end(); }
  if (pathname === '/fr/') pathname = '/fr/index.html';
  const reviewMatch = pathname.match(/^\/review\/([^/]+)\/?$/);
  if (reviewMatch) {
    const slugValue = decodeURIComponent(reviewMatch[1]);
    const posts = readArray(postsFile).filter((item) => item.published === true);
    const post = posts.find((item) => item.slug === slugValue);
    if (post && req.method === 'GET') tracking.recordView(`/review/${post.slug}`, req.headers['user-agent']);
    const html = render.renderReview(fs.readFileSync(path.join(root, 'post.html'), 'utf8'), { siteUrl, post, posts: post ? posts.filter((item) => langOf(item) === langOf(post)) : posts });
    return send(res, post ? 200 : 404, req.method === 'HEAD' ? '' : html, mimeTypes['.html'], { 'Cache-Control': 'no-cache' });
  }
  const decoded = decodeURIComponent(pathname);
  if (decoded.includes('\0') || decoded.startsWith('/seed/') || decoded.startsWith('/.data/') || /^\/(server\.js|render\.js|tracking\.js|tests\/|package(?:-lock)?\.json|Procfile|\.env|TRACKING\.md|BACKEND\.md)/i.test(decoded)) return send(res, 404, 'Not found');
  const file = path.resolve(root, `.${decoded}`);
  if (!file.startsWith(`${root}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    if (path.extname(decoded) && !decoded.endsWith('.html')) return send(res, 404, 'Not found');
    const page = render.renderPage(fs.readFileSync(path.join(root, '404.html'), 'utf8'), { siteUrl, path: '/404.html' });
    return send(res, 404, req.method === 'HEAD' ? '' : page, mimeTypes['.html'], { 'Cache-Control': 'no-cache' });
  }
  // Pages are rendered with live review data, so they skip file-based ETags.
  if (file.endsWith('.html')) {
    const lang = decoded.startsWith('/fr/') ? 'fr' : 'en';
    const posts = readArray(postsFile).filter((item) => item.published === true && langOf(item) === lang);
    if (req.method === 'GET' && !decoded.startsWith('/admin')) tracking.recordView(decoded === '/index.html' ? '/' : decoded, req.headers['user-agent']);
    const page = render.renderPage(fs.readFileSync(file, 'utf8'), { siteUrl, path: decoded, posts });
    return send(res, 200, req.method === 'HEAD' ? '' : page, mimeTypes['.html'], { 'Cache-Control': 'no-cache' });
  }
  const fileStat = fs.statSync(file);
  const etag = `W/\"${fileStat.size.toString(36)}-${Math.trunc(fileStat.mtimeMs).toString(36)}\"`;
  const isAsset = /\.(css|js|png|jpe?g|webp|svg)$/i.test(file);
  const isVersioned = isAsset && /[?&]v=[\w.-]+/i.test(req.url || '');
  const headers = {
    ETag: etag,
    'Cache-Control': isVersioned ? 'public, max-age=31536000, immutable' : isAsset ? 'public, max-age=3600' : 'no-cache',
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ...headers, 'X-Content-Type-Options': 'nosniff' });
    return res.end();
  }
  const content = req.method === 'HEAD' ? '' : fs.readFileSync(file);
  send(res, 200, content, mimeTypes[path.extname(file).toLowerCase()] || 'application/octet-stream', headers);
}

ensureData();
// Warm frequently requested datasets once. Writes keep these references current.
[offersFile, storesFile, subscribersFile, postsFile].forEach(readArray);
const tracking = Tracking.create({ dataDir, readArray, writeArray, safeUrl, text });
tracking.syncFrom(postsFile, offersFile);
const linkInfo = () => new Map(tracking.links().map((link) => { let domain = ''; try { domain = new URL(link.destination).hostname.replace(/^www\./, ''); } catch { /* invalid */ } return [link.id, { network: link.network, merchant: link.merchant, domain }]; }));
render.setLinkInfo(linkInfo);
render.setPosts(() => readArray(postsFile).filter((post) => post.published === true));
render.setPublicConfig(() => tracking.publicConfig());
// Topaz Labs banner on /coupons.html: each page view shows one of these affiliate links at
// random. Each is its own central link, so clicks are tracked per link like any offer.
const topazRefs = ['https://topazlabs.com/ref/3470/'];
render.setTopazLinks(topazRefs.map((destination) => tracking.ensureLink({ destination, name: 'Topaz Labs', merchant: 'Topaz Labs', product: 'Topaz Labs', category: 'Photo & video', preferredId: 'topaz-labs' })));

// Same-origin check for state-changing admin requests (CSRF defence alongside SameSite cookies).
function sameOrigin(req) {
  const origin = req.headers.origin || req.headers.referer || '';
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

async function rawBody(req, limit = 2_000_000) {
  let value = '';
  for await (const chunk of req) { value += chunk; if (Buffer.byteLength(value) > limit) throw new Error('Request is too large.'); }
  return value;
}

// Resolves which article a click came from using the same-origin Referer.
function articleFrom(req, posts) {
  let referer;
  try { referer = new URL(req.headers.referer || ''); } catch { return { articleId: '', articleTitle: '', articlePath: '' }; }
  if (referer.host !== req.headers.host) return { articleId: '', articleTitle: '', articlePath: '' };
  const match = referer.pathname.match(/^\/review\/([^/]+)/);
  const post = match ? posts.find((item) => item.slug === decodeURIComponent(match[1])) : null;
  return post ? { articleId: post.id, articleTitle: post.title, articlePath: referer.pathname } : { articleId: '', articleTitle: '', articlePath: referer.pathname === '/index.html' ? '/' : referer.pathname };
}

// Central affiliate redirect: records the click, then 302s to the stored destination only.
function affiliateRedirect(req, res, url, link, extra) {
  const posts = readArray(postsFile);
  const article = articleFrom(req, posts);
  const expired = link.expiresAt && Date.parse(link.expiresAt) < Date.now();
  if (link.status !== 'active' || expired) {
    res.writeHead(302, { Location: link.fallbackUrl || '/', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
    return res.end();
  }
  const { destination, clickId } = tracking.recordClick({ link, req, url, cookieMap: cookies(req), ...article, ...extra });
  if (clickId && extra.postId) { const index = posts.findIndex((post) => post.id === extra.postId); if (index >= 0) { posts[index].clicks = Number(posts[index].clicks || 0) + 1; writeArray(postsFile, posts); } }
  if (clickId && extra.offerId) { const offers = readArray(offersFile); const index = offers.findIndex((offer) => offer.id === extra.offerId); if (index >= 0) { offers[index].clicks = Number(offers[index].clicks || 0) + 1; writeArray(offersFile, offers); } }
  res.writeHead(302, { Location: destination, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' });
  return res.end();
}

const postbackHits = new Map();

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `${host}:${port}`}`);

    // One canonical origin: send the bare domain and plain HTTP to https://www.
    const canonical = new URL(siteUrl);
    const requestHost = String(req.headers.host || '').toLowerCase().split(':')[0];
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    // Every other host (plaintoolreviews.com, *.up.railway.app) and plain HTTP 301 to the canonical origin.
    // The health check stays reachable on any host for Railway.
    if (production && url.pathname !== '/healthz' && requestHost && (requestHost !== canonical.hostname || forwardedProto === 'http')) {
      res.writeHead(301, { Location: `${canonical.origin}${req.url}`, 'Cache-Control': 'public, max-age=3600' });
      return res.end();
    }

    if (req.method === 'GET' && url.pathname === '/healthz') {
      return json(res, 200, { ok: true, offers: readArray(offersFile).length, stores: readArray(storesFile).length, adminConfigured: Boolean(adminPassword) });
    }

    if (req.method === 'GET' && url.pathname === '/robots.txt') {
      return send(res, 200, render.robots(siteUrl), 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
    }
    if (req.method === 'GET' && url.pathname === '/sitemap.xml') {
      const posts = readArray(postsFile).filter((post) => post.published === true);
      return send(res, 200, render.sitemap(siteUrl, posts), 'application/xml; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
    }

    if (req.method === 'POST' && url.pathname === '/api/login') {
      const ip = clientIp(req); const attempt = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 15 * 60 * 1000 };
      if (Date.now() > attempt.resetAt) { attempt.count = 0; attempt.resetAt = Date.now() + 15 * 60 * 1000; }
      if (attempt.count >= 10) return json(res, 429, { error: `Too many login attempts. Try again in ${Math.max(1, Math.ceil((attempt.resetAt - Date.now()) / 60000))} minutes.` });
      if (!adminPassword) return json(res, 503, { error: 'Set ADMIN_PASSWORD in Railway before using Admin.' });
      const payload = await body(req, 20_000); const email = text(payload.email, 254).toLowerCase();
      if (!adminEmails.has(email) || !safeEqual(String(payload.password ?? '').trim(), adminPassword)) {
        attempt.count += 1; loginAttempts.set(ip, attempt); return json(res, 401, { error: 'Invalid email or password.' });
      }
      loginAttempts.delete(ip);
      return json(res, 200, { ok: true, email }, { 'Set-Cookie': `review_admin=${signSession(email)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionMaxAge}${production ? '; Secure' : ''}` });
    }

    if (req.method === 'POST' && url.pathname === '/api/logout') {
      return json(res, 200, { ok: true }, { 'Set-Cookie': `review_admin=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${production ? '; Secure' : ''}` });
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/session') {
      const current = session(req); return json(res, current ? 200 : 401, current ? { authenticated: true, email: current.email } : { authenticated: false });
    }

    if (req.method === 'GET' && url.pathname === '/api/offers') {
      const offers = readArray(offersFile).filter((offer) => offer.visible !== false && !isExpired(offer)).sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
      return publicJson(req, res, offers.map(publicOffer));
    }

    if (req.method === 'GET' && url.pathname === '/api/stores') {
      return publicJson(req, res, readArray(storesFile).filter((store) => store.visible !== false));
    }

    if (req.method === 'GET' && url.pathname === '/api/blog') {
      const lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'en';
      const posts = readArray(postsFile).filter((post) => post.published === true && langOf(post) === lang).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
      return publicJson(req, res, posts.map(render.publicPost));
    }

    const publicPostMatch = url.pathname.match(/^\/api\/blog\/([^/]+)$/);
    if (req.method === 'GET' && publicPostMatch) {
      const post = readArray(postsFile).find((item) => item.slug === decodeURIComponent(publicPostMatch[1]) && item.published === true);
      return post ? publicJson(req, res, render.publicPost(post)) : json(res, 404, { error: 'Post not found.' });
    }

    const reviewGoMatch = url.pathname.match(/^\/go\/review\/([^/]+)\/?$/);
    if ((req.method === 'GET' || req.method === 'HEAD') && reviewGoMatch) {
      const post = readArray(postsFile).find((item) => item.id === decodeURIComponent(reviewGoMatch[1]) && item.published === true);
      const link = post && tracking.links().find((item) => item.id === post.linkId);
      if (!link) return send(res, 404, 'Link not found');
      return affiliateRedirect(req, res, url, link, { postId: post.id });
    }

    const codeMatch = url.pathname.match(/^\/api\/offers\/([^/]+)\/code$/);
    if (req.method === 'GET' && codeMatch) {
      const offers = readArray(offersFile); const offer = offers.find((item) => item.id === decodeURIComponent(codeMatch[1]) && item.visible !== false);
      if (!offer || isExpired(offer) || !text(offer.code)) return json(res, 404, { error: 'Coupon code is unavailable.' });
      // A visitor revealing a code is not an edit, so updatedAt stays as is and seed refreshes still apply.
      offer.reveals = Number(offer.reveals || 0) + 1; writeArray(offersFile, offers);
      return json(res, 200, { code: offer.code, redirect: `/go/${encodeURIComponent(offer.id)}?c=coupon_page` });
    }

    const goMatch = url.pathname.match(/^\/go\/([^/]+)\/?$/);
    if ((req.method === 'GET' || req.method === 'HEAD') && goMatch) {
      const id = decodeURIComponent(goMatch[1]);
      const offer = readArray(offersFile).find((item) => item.id === id && item.visible !== false);
      const link = tracking.links().find((item) => item.id === (offer ? offer.linkId : id));
      if (!link) return send(res, 404, 'Link not found');
      const postId = offer ? '' : (readArray(postsFile).find((post) => post.linkId === link.id && post.published === true)?.id || '');
      return affiliateRedirect(req, res, url, link, { offerId: offer?.id || '', postId });
    }

    // Affiliate network postbacks / webhooks: /api/postback/<network>?token=...
    const postbackMatch = url.pathname.match(/^\/api\/postback\/([a-z]+)$/);
    if (postbackMatch && (req.method === 'GET' || req.method === 'POST')) {
      const ip = clientIp(req); const hits = (postbackHits.get(ip) || []).filter((time) => Date.now() - time < 60000);
      if (hits.length >= 120) return json(res, 429, { error: 'Too many requests.' });
      postbackHits.set(ip, [...hits, Date.now()]);
      const token = url.searchParams.get('token') || req.headers['x-postback-token'] || '';
      if (!safeEqual(token, tracking.settings.postbackToken)) return json(res, 403, { error: 'Invalid token.' });
      let payload = Object.fromEntries(url.searchParams);
      if (req.method === 'POST') {
        const raw = await rawBody(req, 200000);
        try { payload = { ...payload, ...(raw.trim().startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))) }; } catch { return json(res, 400, { error: 'Unreadable body.' }); }
      }
      delete payload.token;
      const result = tracking.upsertTransaction({ ...payload, network: postbackMatch[1] }, 'postback');
      tracking.sendToGa(result.tx);
      return json(res, 200, { ok: true, created: result.created, status: result.tx.status });
    }

    if (req.method === 'POST' && url.pathname === '/api/newsletter/subscribe') {
      const payload = await body(req, 20_000); const email = text(payload.email, 254).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Enter a valid email address.' });
      const subscribers = readArray(subscribersFile);
      if (!subscribers.some((item) => item.email === email)) subscribers.push({ id: identifier('sub'), email, status: 'active', createdAt: new Date().toISOString() });
      writeArray(subscribersFile, subscribers); return json(res, 201, { ok: true, message: 'Subscription saved.' });
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/dashboard') {
      if (!requireAdmin(req, res)) return;
      const offers = readArray(offersFile); const stores = readArray(storesFile); const subscribers = readArray(subscribersFile); const posts = readArray(postsFile);
      return json(res, 200, { reviews: posts.filter((p) => p.published === true).length, reviewClicks: posts.reduce((n, p) => n + Number(p.clicks || 0), 0), offers: offers.length, codes: offers.filter((o) => o.type === 'code').length, deals: offers.filter((o) => o.type === 'deal').length, stores: stores.length, subscribers: subscribers.length, clicks: offers.reduce((n, o) => n + Number(o.clicks || 0), 0), reveals: offers.reduce((n, o) => n + Number(o.reveals || 0), 0) });
    }

    if (url.pathname.startsWith('/api/admin/tracking/')) {
      if (!requireAdmin(req, res)) return;
      if (req.method !== 'GET' && !sameOrigin(req)) return json(res, 403, { error: 'Cross-site request blocked.' });
      const route = url.pathname.slice('/api/admin/tracking/'.length);
      const posts = readArray(postsFile);
      if (req.method === 'GET' && route === 'report') return json(res, 200, tracking.report({ days: Number(url.searchParams.get('days') || 30), posts }));
      if (req.method === 'GET' && route === 'meta') return json(res, 200, { networks: Tracking.NETWORKS, ctas: Tracking.CTA_POSITIONS, postbackBase: `${siteUrl}/api/postback/` });
      if (route === 'settings') {
        if (req.method === 'PUT') { tracking.updateSettings(await body(req, 20000)); render.setPublicConfig(() => tracking.publicConfig()); }
        return json(res, 200, tracking.safeSettings());
      }
      if (route === 'links') {
        if (req.method === 'GET') return json(res, 200, tracking.links());
        if (req.method === 'POST') {
          const all = tracking.links(); const link = tracking.cleanLink(await body(req, 20000));
          if (all.some((item) => item.id === link.id)) return json(res, 409, { error: 'A link with this slug already exists.' });
          tracking.saveLinks([...all, link]); return json(res, 201, link);
        }
      }
      const linkMatch = route.match(/^links\/([a-z0-9-]+)$/);
      if (linkMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
        const all = tracking.links(); const index = all.findIndex((item) => item.id === linkMatch[1]);
        if (index < 0) return json(res, 404, { error: 'Link not found.' });
        if (req.method === 'DELETE') {
          if (readArray(postsFile).some((post) => post.linkId === all[index].id) || readArray(offersFile).some((offer) => offer.linkId === all[index].id)) return json(res, 409, { error: 'This link is used by a review or offer. Pause it instead.' });
          const [removed] = all.splice(index, 1); tracking.saveLinks(all); return json(res, 200, removed);
        }
        const payload = await body(req, 20000); delete payload.id;
        all[index] = tracking.cleanLink(payload, all[index]); tracking.saveLinks(all); return json(res, 200, all[index]);
      }
      if (route === 'transactions') {
        if (req.method === 'GET') return json(res, 200, [...tracking.transactions()].sort((a, b) => Date.parse(b.convertedAt) - Date.parse(a.convertedAt)));
        if (req.method === 'POST') { const result = tracking.upsertTransaction(await body(req, 20000), 'manual'); tracking.sendToGa(result.tx); return json(res, result.created ? 201 : 200, result.tx); }
      }
      const txMatch = route.match(/^transactions\/([a-z]+)\/(.+)$/);
      if (txMatch && (req.method === 'PUT' || req.method === 'DELETE')) {
        const txId = decodeURIComponent(txMatch[2]);
        if (req.method === 'DELETE') {
          const all = tracking.transactions(); const index = all.findIndex((tx) => tx.network === txMatch[1] && tx.txId === txId);
          if (index < 0) return json(res, 404, { error: 'Transaction not found.' });
          const [removed] = all.splice(index, 1); writeArray(tracking.files.transactions, all); return json(res, 200, removed);
        }
        const result = tracking.upsertTransaction({ ...(await body(req, 20000)), txId, network: txMatch[1] }, 'manual'); tracking.sendToGa(result.tx); return json(res, 200, result.tx);
      }
      if (req.method === 'POST' && route === 'import') {
        const payload = await body(req, 5_000_000);
        const rows = tracking.parseCsv(payload.csv);
        if (!rows.length) return json(res, 400, { error: 'No rows found. The first line must be a header row.' });
        const network = Tracking.NETWORKS[payload.network] ? payload.network : '';
        const preview = rows.slice(0, 2000).map((row, index) => ({ row: index + 2, ...row, network: network || row.network, status: tracking.normalizeStatus(row.status), valid: Boolean(row.txId) }));
        if (payload.dryRun) return json(res, 200, { total: rows.length, valid: preview.filter((row) => row.valid).length, preview: preview.slice(0, 50) });
        const summary = { created: 0, updated: 0, skipped: 0, errors: [] };
        for (const row of preview) {
          if (!row.valid) { summary.skipped += 1; continue; }
          try { const result = tracking.upsertTransaction({ ...row, network: row.network || 'direct' }, 'csv'); summary[result.created ? 'created' : 'updated'] += 1; tracking.sendToGa(result.tx); } catch (error) { summary.errors.push({ row: row.row, error: error.message }); }
        }
        return json(res, 200, summary);
      }
      if (req.method === 'GET' && route === 'logs') return json(res, 200, tracking.clicks().slice(-Math.min(500, Number(url.searchParams.get('limit') || 100))).reverse());
      if (req.method === 'GET' && route === 'export') {
        const type = url.searchParams.get('type');
        const csv = type === 'transactions'
          ? tracking.toCsv(tracking.transactions(), ['txId', 'network', 'status', 'merchant', 'product', 'linkId', 'clickId', 'article', 'cta', 'orderValue', 'commission', 'currency', 'convertedAt', 'source'])
          : tracking.toCsv(tracking.clicks(), ['ts', 'id', 'link', 'product', 'merchant', 'network', 'article', 'articleTitle', 'articlePath', 'cta', 'device', 'source', 'medium', 'campaign', 'consent']);
        return send(res, 200, csv, 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="plaintoolreviews-${type === 'transactions' ? 'transactions' : 'clicks'}.csv"`, 'Cache-Control': 'no-store' });
      }
      return json(res, 404, { error: 'Unknown tracking endpoint.' });
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/blog') {
      if (!requireAdmin(req, res)) return;
      return json(res, 200, readArray(postsFile));
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/blog/extract') {
      if (!requireAdmin(req, res)) return;
      const payload = await body(req, 30000);
      if (!text(payload.sourceUrl, 1500)) return json(res, 400, { error: 'Official page URL is required.' });
      return json(res, 200, await extractOfficialMetadata(payload.sourceUrl));
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/blog') {
      if (!requireAdmin(req, res)) return;
      const posts = readArray(postsFile);
      const post = cleanPost(await body(req, 200000));
      if (post.affiliateUrl) post.linkId = tracking.updateLinkDestination(post.linkId, post.affiliateUrl, { name: post.brand || post.title, merchant: post.brand, product: post.brand, category: post.category });
      posts.unshift(post);
      writeArray(postsFile, posts);
      return json(res, 201, post);
    }
    const adminPostMatch = url.pathname.match(/^\/api\/admin\/blog\/([^/]+)$/);
    if (adminPostMatch && ['PUT', 'DELETE'].includes(req.method)) {
      if (!requireAdmin(req, res)) return;
      const posts = readArray(postsFile);
      const index = posts.findIndex((item) => item.id === decodeURIComponent(adminPostMatch[1]));
      if (index < 0) return json(res, 404, { error: 'Post not found.' });
      if (req.method === 'DELETE') {
        const [deleted] = posts.splice(index, 1);
        writeArray(postsFile, posts);
        return json(res, 200, deleted);
      }
      posts[index] = cleanPost(await body(req, 200000), posts[index]);
      if (posts[index].affiliateUrl) posts[index].linkId = tracking.updateLinkDestination(posts[index].linkId, posts[index].affiliateUrl, { name: posts[index].brand || posts[index].title, merchant: posts[index].brand, product: posts[index].brand, category: posts[index].category });
      writeArray(postsFile, posts);
      return json(res, 200, posts[index]);
    }
    if (req.method === 'GET' && url.pathname === '/api/admin/offers') {
      if (!requireAdmin(req, res)) return; return json(res, 200, readArray(offersFile));
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/offers') {
      if (!requireAdmin(req, res)) return; const offers = readArray(offersFile); const offer = cleanOffer(await body(req)); offer.linkId = tracking.ensureLink({ destination: offer.link, name: offer.brand, merchant: offer.brand, product: offer.brand, category: offer.category }); offers.unshift(offer); writeArray(offersFile, offers); return json(res, 201, offer);
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/offers/batch/preview') {
      if (!requireAdmin(req, res)) return; const payload = await body(req, 5_000_000); const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items) || !items.length || items.length > 500) return json(res, 400, { error: 'Supply between 1 and 500 offers.' });
      return json(res, 200, prepareBatchOffers(items, readArray(offersFile), readArray(storesFile)));
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/offers/batch') {
      if (!requireAdmin(req, res)) return; const payload = await body(req, 5_000_000); const items = Array.isArray(payload) ? payload : payload.items;
      if (!Array.isArray(items) || !items.length || items.length > 500) return json(res, 400, { error: 'Supply between 1 and 500 offers.' });
      const offers = readArray(offersFile); const stores = readArray(storesFile); const prepared = prepareBatchOffers(items, offers, stores);
      if (prepared.storesToCreate.length) writeArray(storesFile, [...stores, ...prepared.storesToCreate]);
      prepared.items.forEach((offer) => { offer.linkId = tracking.ensureLink({ destination: offer.link, name: offer.brand, merchant: offer.brand, product: offer.brand, category: offer.category }); });
      if (prepared.items.length) writeArray(offersFile, [...prepared.items, ...offers]);
      return json(res, 201, { created: prepared.items, storesCreated: prepared.storesToCreate, storeGroups: prepared.storeGroups, errors: prepared.errors, duplicates: prepared.duplicates, total: prepared.total, imported: prepared.items.length });
    }
    const adminOfferMatch = url.pathname.match(/^\/api\/admin\/offers\/([^/]+)$/);
    if (adminOfferMatch && ['PUT', 'DELETE'].includes(req.method)) {
      if (!requireAdmin(req, res)) return; const offers = readArray(offersFile); const index = offers.findIndex((item) => item.id === decodeURIComponent(adminOfferMatch[1]));
      if (index < 0) return json(res, 404, { error: 'Offer not found.' });
      if (req.method === 'DELETE') { const [deleted] = offers.splice(index, 1); writeArray(offersFile, offers); return json(res, 200, deleted); }
      offers[index] = cleanOffer(await body(req), offers[index]); offers[index].linkId = tracking.updateLinkDestination(offers[index].linkId, offers[index].link, { name: offers[index].brand, merchant: offers[index].brand, product: offers[index].brand, category: offers[index].category }); writeArray(offersFile, offers); return json(res, 200, offers[index]);
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/stores') {
      if (!requireAdmin(req, res)) return; return json(res, 200, readArray(storesFile));
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/stores') {
      if (!requireAdmin(req, res)) return; const stores = readArray(storesFile); const store = cleanStore(await body(req)); stores.push(store); writeArray(storesFile, stores); return json(res, 201, store);
    }
    const adminStoreMatch = url.pathname.match(/^\/api\/admin\/stores\/([^/]+)$/);
    if (adminStoreMatch && ['PUT', 'DELETE'].includes(req.method)) {
      if (!requireAdmin(req, res)) return; const stores = readArray(storesFile); const index = stores.findIndex((item) => item.id === decodeURIComponent(adminStoreMatch[1]));
      if (index < 0) return json(res, 404, { error: 'Store not found.' });
      if (req.method === 'DELETE') { const [deleted] = stores.splice(index, 1); writeArray(storesFile, stores); return json(res, 200, deleted); }
      stores[index] = cleanStore(await body(req), stores[index]); writeArray(storesFile, stores); return json(res, 200, stores[index]);
    }

    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, url.pathname);
    return send(res, 405, 'Method not allowed');
  } catch (error) {
    console.error(error); return json(res, 400, { error: error.message || 'Bad request' });
  }
});

server.listen(port, host, () => {
  console.log(`Plain Tool Reviews running at http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`);
  console.log(`Admin: /admin | data: ${dataDir}`);
  if (!adminPassword) console.warn('ADMIN_PASSWORD is not configured; production admin login is disabled.');
});
