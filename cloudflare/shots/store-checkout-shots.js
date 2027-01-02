// Pictures of checkout for every store (selling step 3, Jan 2, 2027), dark, at phone and computer widths: a seller's store on
// www.ofidcrypt.com/pages/store?s=ADDRESS, its Demo checkout's payment step with "Pay with phone" beside the usual button on a
// computer (and without it on a phone), the pay-by-phone sheet, and Giddy's Shop's payment step. The pages are served from the
// checkout; Commerce and the order server are answered with sample data (Playwright routes; nothing reaches a real server and
// nothing is paid). Product photos are Giddy's Shop's own files. Run by .github/workflows/store-checkout-shots.yml, side branch only.
//   node cloudflare/shots/store-checkout-shots.js <repo folder> <out folder>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const [root, out] = process.argv.slice(2);

const SITE = 'https://www.ofidcrypt.com';
const SHOP = 'https://shop.giddys.ca';
const API = 'https://api.giddys.ca';
const COMMERCE = 'https://commerce-production-94700dea.up.railway.app';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.json': 'application/json' };
const TESTER = 'Tester11111111111111111111111111111111111111';
const OPEN = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-App, X-Client, X-Edition' };
const photo = (f) => `${SITE}/stores/giddys/media/${f}`;
const SELLER = {
  id: 'st-0a1b2c3d4e5f', name: 'Maple & Co', currency: 'CAD', locale: 'en-CA', contact: 'orders@maple.example',
  hero: { title: 'Maple & Co', text: 'Small-batch candles and soaps, poured in Kelowna.', image: `${SITE}/brands/ofidcrypt/media/commerce-trailer-poster.webp`, alt: '' },
  products: [
    { id: 1, title: 'Hand-poured soy candle', kind: 'Lavender, 8 oz', price: 24, desc: 'Cotton wick, about 50 hours.', pics: [[photo('p1a.webp'), '']] },
    { id: 2, title: 'Olive oil soap bar', kind: 'Unscented', price: 8.5, desc: 'Cold-process, cured six weeks.', pics: [[photo('p2a.webp'), '']] },
    { id: 3, title: 'Gift box for two', kind: 'Candle and soap', price: 30, desc: 'Wrapped and ready to give.', pics: [[photo('p3a.webp'), '']] },
    { id: 4, title: 'Stoneware mug', kind: 'Handmade', price: 32, desc: 'Each one a little different.', pics: [[photo('p4a.webp'), '']] },
  ],
  collections: [], layout: [],
};

/** Serves the checkout's files at a site address, with a few pages at their pretty addresses */
function files(map) {
  return async (route) => {
    const url = new URL(route.request().url());
    const file = path.join(root, map[url.pathname] || url.pathname);
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  };
}
function commerce(route) {
  const url = new URL(route.request().url());
  if (url.pathname === '/v1/commerce/stores/maple-co') return route.fulfill({ json: SELLER, headers: OPEN });
  return route.fulfill({ status: 503, json: {}, headers: OPEN });   // Giddy's Shop then shows its git file, as when Commerce is slow
}
/** The order server's test shop and pay by phone, in sample form */
function orderServer(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...OPEN, 'Access-Control-Allow-Methods': 'GET, POST' } });
  const body = req.postDataJSON?.() || {};
  const quote = { success: true, lines: [], subtotalCad: 56, discountPct: 0, taxLines: [], taxCad: 0, totalCad: 56, totalUsd: 40.88 };
  const answers = {
    '/api/test-shop': { success: true, on: true, network: 'devnet', cadUsd: 0.73, products: [], tokens: [{ sym: 'SOL', label: 'tSOL' }, { sym: 'USDC', label: 'tUSDC' }] },
    '/api/test-shop/quote': quote,
    '/api/checkout/quote': quote,
    '/api/checkout/tokens': { groups: [{ id: 'main', label: 'Solana tokens', on: true, tokens: [{ sym: 'GIDDY' }, { sym: 'EXPB', discountPct: 10 }, { sym: 'USDC' }] }] },
    '/api/prices': { SOL: { price: 180 }, USDC: { price: 1 } },
    '/api/payments/config': { success: true, card: null },
    '/api/pay-by-phone': { success: true, key: 'AbCdEfGhIjKlMnOpQrStUv', link: `${API}/p/AbCdEfGhIjKlMnOpQrStUv`,
      solanaPayLink: `solana:${API}/p/AbCdEfGhIjKlMnOpQrStUv`, expiresAt: new Date(Date.now() + 600000).toISOString(),
      summary: { totalCad: 56, currency: 'CAD', mode: body.mode || 'demo' } },
  };
  if (url.pathname.startsWith('/api/test-shop/balances/')) return route.fulfill({ json: { balances: { SOL: '0.05', USDC: '0' } }, headers: OPEN });
  if (url.pathname.startsWith('/api/pay-by-phone/')) return route.fulfill({ json: { success: true, state: 'waiting', method: 'tokens' }, headers: OPEN });
  if (answers[url.pathname]) return route.fulfill({ json: answers[url.pathname], headers: OPEN });
  return route.fulfill({ status: 404, json: {}, headers: OPEN });
}

async function open(browser, width, height, address) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark' });
  // A wallet on the tester list, as the wallet module keeps it: the Demo checkout is for testers only
  await ctx.addInitScript((w) => localStorage.setItem('ofid_wallet', JSON.stringify({ address: w })), TESTER);
  const p = await ctx.newPage();
  await p.route('**/*', (r) => r.fulfill({ status: 404, body: '' }));   // nothing outside reaches the internet
  await p.route(`${SITE}/**`, files({ '/pages/store': '/pages/store.html' }));
  await p.route(`${SHOP}/**`, files({ '/': '/shop.html' }));
  await p.route(`${COMMERCE}/**`, commerce);
  await p.route(`${API}/**`, orderServer);
  await p.goto(address);
  await p.waitForSelector('#products .pcard');
  await p.waitForTimeout(500);
  return { ctx, p };
}

/** Two items in the cart, the delivery step filled, on to the payment step */
async function toPayment(p) {
  await p.click('[data-add="1"]');
  await p.click('[data-add="3"]');
  await p.click('.cartbtn');
  await p.waitForSelector('#toCheckout:not([disabled])');
  await p.click('#toCheckout');
  await p.waitForSelector('#shipForm');
  const fill = { name: 'Sample Buyer', email: 'buyer@example.com', address1: '1 Main St', city: 'Kelowna', postal: 'V1Y 1A1' };
  for (const [k, v] of Object.entries(fill)) await p.fill(`#shipForm [name="${k}"]`, v);
  await p.click('#shipForm button[type="submit"]');
  await p.waitForSelector('[data-co="toReview"]');
  await p.waitForTimeout(700);
  await p.locator('[data-co="toReview"]').scrollIntoViewIfNeeded();   // the buttons at the foot of the payment step
}

async function shoot(browser, width, height, name, address, act, { full = true } = {}) {
  const { ctx, p } = await open(browser, width, height, address);
  if (act) await act(p);
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: full });
  console.log('ok', name);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const store = `${SITE}/pages/store?s=maple-co`;
  const phoneSheet = async (p) => { await toPayment(p); await p.click('[data-co="phone"]'); await p.waitForSelector('.pbp-code svg'); };
  await shoot(browser, 390, 860, '390-1-seller-store', store);
  await shoot(browser, 1280, 900, '1280-1-seller-store', store);
  await shoot(browser, 390, 860, '390-2-seller-payment', store, toPayment, { full: false });
  await shoot(browser, 1280, 900, '1280-2-seller-payment', store, toPayment, { full: false });
  await shoot(browser, 1280, 900, '1280-3-pay-with-phone', store, phoneSheet, { full: false });
  await shoot(browser, 1280, 900, '1280-4-giddys-payment', `${SHOP}/`, toPayment, { full: false });
  await shoot(browser, 390, 860, '390-4-giddys-store', `${SHOP}/`);
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
