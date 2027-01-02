// Pictures of the admin Stores page (admin.ofidcrypt.com/stores, Jan 2, 2027) in dark mode, at phone and computer widths, with the
// page served from the checkout and its admin API answered by sample data (Playwright routes; nothing reaches Commerce).
// Run by .github/workflows/admin-stores-shots.yml on the side branch only.
//   node cloudflare/shots/stores-shots.js <repo folder> <out folder>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const [root, out] = process.argv.slice(2);

const HOST = 'https://admin.ofidcrypt.com';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString();
const ymd = (n) => day(n).slice(0, 10);
const PLANS = [{ id: 'starter', name: 'Starter', soon: false }, { id: 'plus', name: 'Plus', soon: true }, { id: 'pro', name: 'Pro', soon: true }];
const email = (hint, sent) => ({ hint, setUpMailAt: sent ? day(-1) : null });
const terms = { version: '1.0.1', acceptedAt: day(-1) };
const BUSINESSES = [
  { id: '0f8fad5b-d9cb-469f-a165-70867728950e', name: 'Maple & Co', plan: 'starter', planNow: 'pro', isTest: false, createdAt: day(-1), closedAt: null, terms,
    storeEmail: email('h\u2022\u2022\u2022@maple.example', true), pastGrants: 0,
    stores: [{ id: 'st-1', name: 'Maple & Co', address: 'maple-co' }],
    grant: { id: 'g1', plan: 'pro', startsAt: day(-1), endsOn: ymd(89), endsAt: day(90), note: 'Friend, candles and soap', grantedBy: 'o\u2022\u2022\u2022@example.com', changedBy: null, remindedAt: null } },
  { id: '7c9e6679-7425-40de-944b-e07fc1f90ae7', name: 'Northern Lights Books', plan: 'starter', planNow: 'starter', isTest: false, createdAt: day(-2), closedAt: null, terms,
    storeEmail: email('s\u2022\u2022\u2022@books.example', true), pastGrants: 0, grant: null,
    stores: [{ id: 'st-2', name: 'Northern Lights Books', address: 'northern-lights' }] },
  { id: '9b2f6e1c-3d4a-4b5c-8d6e-7f8091a2b3c4', name: 'Demo Toys', plan: 'starter', planNow: 'starter', isTest: true, createdAt: day(-3), closedAt: null, terms,
    storeEmail: email('d\u2022\u2022\u2022@example.com', false), pastGrants: 1, grant: null,
    stores: [{ id: 'st-3', name: 'Demo Toys', address: 'demo-toys' }] },
];
const LIST = { businesses: BUSINESSES, plans: PLANS, mayGrant: true, more: false, charges: false,
  grantDefaults: { months: 3, remindDays: 7, zone: 'America/Vancouver', maxDays: 366 } };

/** Serves the checkout's files at the admin address, the way the site's middleware maps admin pages to admin/ */
async function serve(route) {
  const url = new URL(route.request().url());
  if (url.pathname.startsWith('/admin/api/')) return route.fulfill({ status: 404, json: {} });
  const file = path.join(root, url.pathname === '/stores' ? '/admin/stores.html' : url.pathname);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
}

async function shoot(browser, width, height, name, act) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark' });
  const page = await ctx.newPage();
  await page.route(`${HOST}/**`, serve);
  await page.route(`${HOST}/admin/api/stores**`, (r) => r.fulfill({ json: LIST }));
  await page.route(`${HOST}/admin/api/testing`, (r) => r.fulfill({ json: { mode: { demo: true } } }));
  await page.goto(`${HOST}/stores`);
  await page.waitForSelector('#list .admin-facts');
  if (act) await act(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: !act });
  console.log('ok', name);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  await shoot(browser, 390, 860, '390-1-list');
  await shoot(browser, 1280, 900, '1280-1-list');
  const openGrant = async (page) => page.click('button[data-act="grant"][data-id="7c9e6679-7425-40de-944b-e07fc1f90ae7"]');
  await shoot(browser, 390, 860, '390-2-give', openGrant);
  await shoot(browser, 1280, 900, '1280-2-give', openGrant);
  await shoot(browser, 390, 860, '390-3-end', async (page) => page.click('button[data-act="end"]'));
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
