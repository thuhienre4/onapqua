// Public pages: name, SEO basics, tiles, the score forest and coupon expiry. Run: node --test tests/
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const port = 4950 + Math.floor(Math.random() * 200);
const base = `http://127.0.0.1:${port}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oq-site-'));
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'seed', 'posts.json'), 'utf8'));
const page = async (pathname) => (await fetch(base + pathname)).text();
let server;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir, ADMIN_PASSWORD: 'test-pass', ADMIN_EMAILS: 'admin@example.com', NODE_ENV: 'test' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) { try { if ((await fetch(`${base}/healthz`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 100)); }
});
after(() => { server.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('every public page renders with the new name, a canonical URL and no leftovers', async () => {
  const pages = ['/', '/blog.html', '/best-software.html', '/comparisons.html', '/alternatives.html', '/coupons.html', '/products.html', '/about.html', '/methodology.html', '/editorial-policy.html', '/affiliate-disclosure.html', '/privacy.html', '/terms.html', '/sitemap.html', '/fr/', ...seed.map((post) => `/review/${post.slug}`)];
  for (const pathname of pages) {
    const response = await fetch(base + pathname);
    const html = await response.text();
    assert.equal(response.status, 200, pathname);
    assert.match(html, /<title>[^<]+<\/title>/, pathname);
    assert.match(html, /<link rel="canonical" href="https:/, pathname);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, `${pathname} has one h1`);
    assert.ok(!html.includes('<!--@'), `${pathname} has no empty placeholder`);
    assert.ok(!/undefined|\[object Object\]/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), `${pathname} has no broken value`);
    assert.ok(!/scorewood|onapqua/i.test(html), `${pathname} uses the new name`);
  }
});

test('the reviews page links every article and has tracked price tags', async () => {
  const html = await page('/blog.html');
  const english = seed.filter((post) => post.published !== false && post.lang !== 'fr');
  for (const post of english) assert.ok(html.includes(`href="/review/${post.slug}"`), post.slug);
  assert.match(html, /class="tile-price" href="\/go\/[^"]+c=card" data-aff=/);
  assert.match(html, /class="tile tile-wide"/);
});

test('French articles keep their tracked button on cards', async () => {
  const html = await page('/fr/');
  assert.ok((html.match(/href="\/go\/indy\/\?c=card"/g) || []).length >= 3);
});

test('every reviewed product is a tree on the home page, as tall as its score', async () => {
  const html = await page('/');
  const products = seed.filter((post) => post.published !== false && post.lang !== 'fr' && post.category !== 'Best Of' && post.brand);
  const trees = [...html.matchAll(/<li style="--s:([\d.]+);[^"]*"><a href="\/review\/([\w-]+)"/g)].map(([, score, slug]) => [slug, Number(score)]);
  assert.equal(trees.length, Math.min(25, products.length));
  trees.forEach(([slug, score]) => assert.equal(score, Number(products.find((post) => post.slug === slug)?.rating), slug));
  trees.slice(1).forEach(([slug, score], index) => assert.ok(score <= trees[index][1], `${slug} stands after a taller tree`));
});

test('no crown is taller than its tree', () => {
  const { grove } = require('../catalog.js');
  const items = [5, 4.1, 3.6, 3, 2.4].flatMap((rating) => Array.from({ length: 6 }, (_, i) => ({ slug: `p${i}`, brand: 'P', rating })));
  const trees = [...grove(items).matchAll(/--s:([\d.]+);[\s\S]*?viewBox="0 0 \d+ (\d+)"/g)];
  assert.equal(trees.length, 30);
  trees.forEach(([, score, height]) => assert.ok(Number(height) <= Number(score) * 66, `${height} on a tree of ${score}`));
});

test('products always show their own logo or initial, never an animal', async () => {
  const html = await page('/blog.html');
  const tiles = html.split('<article class="tile">').slice(1);
  assert.ok(tiles.length >= 25);
  tiles.forEach((tile) => { assert.match(tile, /class="rv-logo/); assert.ok(!tile.split('</article>')[0].includes('class="cr"')); });
});

test('expired offers are hidden and their codes cannot be revealed', async () => {
  const file = path.join(dataDir, 'offers.json');
  const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dated = stored.filter((offer) => /\b20\d\d\b/.test(offer.expiry || '') && Date.parse(offer.expiry) + 86400000 <= Date.now());
  const listed = await (await fetch(`${base}/api/offers`)).json();
  assert.equal(listed.length, stored.filter((offer) => offer.visible !== false).length - dated.length);
  for (const offer of dated) {
    assert.ok(!listed.some((item) => item.id === offer.id), offer.id);
    assert.equal((await fetch(`${base}/api/offers/${offer.id}/code`)).status, 404);
  }
});
