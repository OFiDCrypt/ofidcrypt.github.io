// Pictures of the seller product editor (www.ofidcrypt.com/pages/products, selling step 2, Jan 2, 2027) and the admin Stores page's
// read-only products, in dark mode at phone and computer widths. The pages are served from the checkout; the account service and
// Commerce are answered with sample data (Playwright routes; nothing reaches a real server). Photos are Giddy's Shop's own files.
// Run by .github/workflows/product-editor-shots.yml on the side branch only.
//   node cloudflare/shots/products-shots.js <repo folder> <out folder>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const [root, out] = process.argv.slice(2);

const SITE = 'https://www.ofidcrypt.com';
const ADMIN = 'https://admin.ofidcrypt.com';
const COMMERCE = 'https://commerce-production-94700dea.up.railway.app';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const STORE = 'st-0a1b2c3d4e5f';
// What the real servers allow from our pages (src/http.js handler); needed here too, since fulfilled answers still meet CORS
const CORS = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-App, X-Client, X-Edition',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE' };
const pic = (n) => ({ src: `${COMMERCE}/v1/commerce/media/${STORE}/${n}/large`, thumb: `${COMMERCE}/v1/commerce/media/${STORE}/${n}/small`, alt: '' });
const PHOTOS = { p1: 'p1a.webp', p2: 'p1b.webp', p3: 'p2a.webp', p4: 'p3a.webp', p5: 'p4a.webp' };
const product = (id, title, price, status, pics, extra = {}) => ({ id, title, price, status, pics, stock: null, kind: null, desc: null,
  collection: null, testOnly: false, position: id * 10, ...extra });
const PRODUCTS = [
  product(1, 'Hand-poured soy candle', 24, 'active', [pic('p1'), pic('p2')], { stock: 12, kind: 'Lavender, 8 oz',
    desc: 'Poured in small batches in Kelowna. Cotton wick, about 50 hours of burn time.' }),
  product(2, 'Olive oil soap bar', 8.5, 'active', [pic('p3')], { stock: 40 }),
  product(3, 'Gift box for two', 55, 'draft', [pic('p4')]),
  product(4, 'Stoneware mug', 32, 'sold', [pic('p5')], { stock: 0 }),
  product(5, 'Winter candle set', 60, 'archived', []),
];
const DRAFT = { role: 'owner', status: 'live', liveVersion: 3, settings: { name: 'Maple & Co' }, collections: [], products: PRODUCTS };

/** Serves the checkout's files at a site address, the way the site's middleware maps pages and admin pages */
function server(map) {
  return async (route) => {
    const url = new URL(route.request().url());
    const file = path.join(root, map[url.pathname] || url.pathname);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  };
}
function commerce(route) {
  const url = new URL(route.request().url());
  const photo = url.pathname.match(/\/media\/[^/]+\/(p\d)\/(large|small)$/);
  if (photo) return route.fulfill({ body: fs.readFileSync(path.join(root, 'stores/giddys/media', PHOTOS[photo[1]])), contentType: 'image/webp' });
  const answers = {
    '/v1/commerce/me/stores': { stores: [{ id: STORE, name: 'Maple & Co', slug: 'maple-co', status: 'live', liveVersion: 3, role: 'owner' }] },
    '/v1/commerce/me/merchant': { merchant: { id: 'm1', isTest: false, stores: [{ id: STORE, address: 'maple-co' }] } },
    [`/v1/commerce/stores/${STORE}/draft`]: DRAFT,
  };
  return route.fulfill({ json: answers[url.pathname] || {}, headers: CORS });
}

async function page(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark' });
  // Signed in: the kept account the shared session reads, and the account service's answer to it
  await ctx.addInitScript(() => localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'sample' })));
  const p = await ctx.newPage();
  await p.route('**/*', (r) => r.fulfill({ status: 404, body: '' }));   // nothing outside reaches the internet
  await p.route(`${SITE}/**`, server({ '/pages/products': '/pages/products.html' }));
  await p.route(`${ADMIN}/**`, server({ '/stores': '/admin/stores.html' }));
  await p.route(`${COMMERCE}/**`, commerce);
  await p.route('https://accounts.ofidcrypt.com/**', (r) =>
    r.fulfill({ json: { accessToken: 'a', refreshToken: 'sample' }, headers: CORS }));
  return { ctx, p };
}

async function shoot(browser, width, height, name, act, screen) {
  const { ctx, p } = await page(browser, width, height);
  await p.goto(`${SITE}/pages/products`);
  await p.waitForSelector('.lines');
  if (act) await act(p);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: !screen });   // screen: only what the screen shows (a panel, a drag)
  console.log('ok', name);
  await ctx.close();
}

async function admin(browser, width, height, name) {
  const { ctx, p } = await page(browser, width, height);
  const list = { businesses: [{ id: '0f8fad5b-d9cb-469f-a165-70867728950e', name: 'Maple & Co', plan: 'starter', planNow: 'starter',
    isTest: false, createdAt: new Date().toISOString(), closedAt: null, terms: null, storeEmail: { hint: 'h\u2022\u2022\u2022@maple.example' },
    pastGrants: 0, grant: null, stores: [{ id: STORE, name: 'Maple & Co', address: 'maple-co' }] }],
  plans: [{ id: 'starter', name: 'Starter' }], mayGrant: false, more: false, charges: false,
  grantDefaults: { months: 3, remindDays: 7, zone: 'America/Vancouver', maxDays: 366 } };
  await p.route(`${ADMIN}/admin/api/**`, (r) => r.fulfill({ status: 404, json: {} }));
  await p.route(`${ADMIN}/admin/api/stores**`, (r) => r.fulfill({ json: list }));
  await p.route(`${ADMIN}/admin/api/stores/${STORE}/products`, (r) => r.fulfill({ json: { ...DRAFT, name: 'Maple & Co' } }));
  await p.goto(`${ADMIN}/stores`);
  await p.click('button[data-act="products"]');
  await p.waitForSelector('.admin-products .admin-testers');
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log('ok', name);
  await ctx.close();
}

/** Another website page, scrolled to its first Live badge (Jan 2: the Live badge became a thin gold frame site-wide) */
async function badge(browser, width, height, name, pagePath, file) {
  const { ctx, p } = await page(browser, width, height);
  await p.route(`${SITE}/**`, server({ [pagePath]: file }));
  await p.goto(`${SITE}${pagePath}`);
  const live = p.locator('.badge-live').first();
  await live.scrollIntoViewIfNeeded();
  await p.evaluate(() => scrollBy(0, -200));
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log('ok', name);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const edit = async (p) => { await p.click('.line .linkbtn'); await p.waitForSelector('.cq-choice'); };
  // The Menu and Settings side panels, and a product held by its grip halfway down the list (the finger still down)
  const menu = async (p) => { await p.click('.tabs button[aria-controls="lq-side-left"]'); };
  const settings = async (p) => { await p.click('.tabs button[aria-controls="lq-side-right"]'); };
  const drag = async (p) => {
    const grip = p.locator('.ticket .qty-grip').first();
    await p.evaluate(() => scrollTo(0, document.querySelector('.ticket').getBoundingClientRect().top + scrollY - 140));
    await p.waitForTimeout(300);
    const b = await grip.boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.down();
    for (let i = 1; i <= 10; i++) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + i * 24);
  };
  // Preview for his pick: the order box in the lower left, under the words (store.css .order-left, side branch only)
  const left = async (p) => { await p.evaluate(() => document.querySelectorAll('.tickets').forEach((t) => t.classList.add('order-left'))); };
  await shoot(browser, 390, 860, '390-1-list');
  await shoot(browser, 390, 860, '390-1b-list-left', left);
  await shoot(browser, 390, 860, '390-2-edit', edit);
  await shoot(browser, 390, 860, '390-4-menu', menu, true);
  await shoot(browser, 390, 860, '390-5-settings', settings, true);
  await shoot(browser, 390, 860, '390-6-drag', drag, true);
  await shoot(browser, 1280, 900, '1280-1-list');
  await shoot(browser, 1280, 900, '1280-1b-list-left', left);
  await shoot(browser, 1280, 900, '1280-2-edit', edit);
  await badge(browser, 390, 860, '390-7-home-badge', '/', '/index.html').catch((e) => console.log('skip home', e.message));
  await badge(browser, 390, 860, '390-8-blinko-badge', '/blinko.html', '/blinko.html').catch((e) => console.log('skip blinko', e.message));
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
