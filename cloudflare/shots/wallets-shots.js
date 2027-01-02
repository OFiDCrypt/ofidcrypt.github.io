// Pictures of Your wallets on the OFiD account (www.ofidcrypt.com/pages/signup, selling step 4, Jan 2, 2027): the account panel,
// linking a wallet, the revenue, rewards and payment picks and the cash-out step, dark, at phone and computer widths.
// The page is served from the checkout; the account service and Commerce are answered with sample data, and a pretend wallet
// app announces itself the Wallet Standard way (Playwright; nothing reaches a real server or a real wallet).
// Run by .github/workflows/store-wallets-shots.yml on the side branch only.
//   node cloudflare/shots/wallets-shots.js <repo folder> <out folder>
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const [root, out] = process.argv.slice(2);

const SITE = 'https://www.ofidcrypt.com';
const ACCOUNTS = 'https://accounts.ofidcrypt.com';
const COMMERCE = 'https://commerce-production-94700dea.up.railway.app';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png',
  '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const CORS = { 'Access-Control-Allow-Origin': SITE, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-App, X-Client, X-Edition',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE' };

// Two sample wallets (made-up addresses)
const FIRST = '8czQ1sUoXyBFK5h7s1dPMrrCtSxeGULLv1Aj8Ck7vfGF';
const SECOND = 'DjEw4Rk2Vf8mXq9TbN3pL7sYc6ZaH5uG1eJrW2oQk9Ty';
const at = '2027-01-02T11:00:00.000Z';
let wallets = {
  wallets: [{ address: FIRST, roles: ['revenue', 'payment'], linkedAt: at }, { address: SECOND, roles: ['rewards'], linkedAt: at }],
  roles: { revenue: FIRST, rewards: SECOND, payment: FIRST },
};

function site(route) {
  const url = new URL(route.request().url());
  const file = path.join(root, url.pathname === '/pages/signup' ? '/pages/signup.html' : url.pathname);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return route.fulfill({ status: 404, body: '' });
  return route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
}
/** PUT .../roles: the roles named move to that wallet, as the account service does */
function setRoles(address, roles) {
  const now = { ...wallets.roles };
  for (const role of Object.keys(now)) if (now[role] === address && !roles.includes(role)) now[role] = null;
  for (const role of roles) now[role] = address;
  const rolesOf = (a) => Object.keys(now).filter((role) => now[role] === a);
  wallets = { wallets: wallets.wallets.map((w) => ({ ...w, roles: rolesOf(w.address) })), roles: now };
}
function accounts(route) {
  const url = new URL(route.request().url());
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const moving = url.pathname.match(/^\/v1\/me\/wallets\/([^/]+)\/roles$/);
  if (moving) setRoles(decodeURIComponent(moving[1]), JSON.parse(route.request().postData()).roles);
  const answers = {
    '/v1/auth/refresh': { accessToken: 'a', refreshToken: 'sample' },
    '/v1/me': { id: 'acct-1', emailHint: 'm\u2022\u2022\u2022@maple.example' },
    '/v1/me/profile': { profile: { name: 'Sam Maple', phone: null, street: null, unit: null, city: 'Kelowna', region: 'BC', postal: null, country: 'CA' } },
    '/v1/me/wallets': wallets,
    '/v1/me/wallets/challenge': { nonce: 'n1', message: 'www.ofidcrypt.com wants you to link this wallet to your OFiD account', expiresAt: at },
    '/v1/me/wallets/verify': wallets,
  };
  return route.fulfill({ json: answers[url.pathname] || wallets, headers: CORS });
}
function commerce(route) {
  const url = new URL(route.request().url());
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
  const answers = {
    '/v1/commerce/setup/options': { countries: [], plans: [], businessTypes: [], sells: [] },
    '/v1/commerce/me/merchant': { merchant: { id: 'm1', displayName: 'Maple & Co', isTest: false, stores: [{ id: 'st-1', address: 'maple-co' }] } },
    '/v1/concierge/me/seller': { seller: null },
    '/v1/commerce/me/payouts': { tokens: { ready: true, wallet: FIRST }, square: { offered: false, connected: false, sandbox: true } },
  };
  return route.fulfill({ json: answers[url.pathname] || {}, headers: CORS });
}

// A pretend wallet app, announced the Wallet Standard way, that connects and signs (the account service above is a stand-in too)
function pretendWallet() {
  const wallet = {
    version: '1.0.0', name: 'Phantom', chains: ['solana:mainnet'], accounts: [],
    icon: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"%3E%3Crect width="1" height="1" fill="%23ab9ff2"/%3E%3C/svg%3E',
    features: {
      'standard:connect': { version: '1.0.0', connect: async () => ({ accounts: [{ address: 'DjEw4Rk2Vf8mXq9TbN3pL7sYc6ZaH5uG1eJrW2oQk9Ty' }] }) },
      'standard:events': { version: '1.0.0', on: () => () => {} },
      'solana:signMessage': { version: '1.0.0', signMessage: async () => [{ signature: new Uint8Array(64) }] },
      'solana:signAndSendTransaction': { version: '1.0.0', supportedTransactionVersions: ['legacy', 0], signAndSendTransaction: async () => [] },
    },
  };
  const register = ({ register: r }) => r(wallet);
  window.addEventListener('wallet-standard:app-ready', (e) => register(e.detail));
  try { window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: register })); } catch (e) { /* old browser */ }
}

async function open(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: 'dark' });
  await ctx.addInitScript(() => localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'sample' })));
  await ctx.addInitScript(pretendWallet);
  const p = await ctx.newPage();
  await p.route('**/*', (r) => r.fulfill({ status: 404, body: '' }));   // nothing outside reaches the internet
  await p.route(`${SITE}/**`, site);
  await p.route(`${ACCOUNTS}/**`, accounts);
  await p.route(`${COMMERCE}/**`, commerce);
  await p.goto(`${SITE}/pages/signup`);
  await p.waitForFunction(() => /linked/.test(document.getElementById('signupAccount').textContent));
  return { ctx, p };
}

async function shoot(p, name) {
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log('ok', name);
}

/** A close-up of one element: its bottom edge ('bottom', for the list's line) or all of it, with a little room around */
async function closeUp(p, selector, part, name) {
  const box = await p.locator(selector).first().boundingBox();
  const top = part === 'bottom' ? box.y + box.height - 36 : box.y - 10;
  const height = part === 'bottom' ? 52 : box.height + 20;
  await p.screenshot({ path: `${out}/${name}.png`, clip: { x: Math.max(0, box.x - 12), y: top, width: box.width + 24, height } });
  console.log('ok', name);
}

const SAMPLE = JSON.stringify(wallets);
async function set(browser, width, height) {
  wallets = JSON.parse(SAMPLE);
  const { ctx, p } = await open(browser, width, height);
  await p.screenshot({ path: `${out}/${width}-1-account.png`, fullPage: true });
  console.log('ok', `${width}-1-account`);
  await p.click('button[data-go="wallets"]');
  await p.waitForSelector('#setupCard:not([hidden]) [data-link-wallet]');
  await shoot(p, `${width}-2-wallets`);
  // Drag the Payment badge from the first wallet onto the second wallet's Payment +
  const from = await p.locator('.wslot[data-role="payment"][data-from]').boundingBox();
  const to = await p.locator('.wslot-empty[data-role="payment"]').boundingBox();
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await p.mouse.down();
  await p.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await p.mouse.up();
  await p.waitForSelector('.wslot[data-role="payment"][data-from="DjEw4Rk2Vf8mXq9TbN3pL7sYc6ZaH5uG1eJrW2oQk9Ty"]');
  await shoot(p, `${width}-3-roles`);
  await closeUp(p, '#setupBody .setup-pay', 'bottom', `${width}-5-list-bottom`);
  await closeUp(p, '#setupBody .wslots', 'all', `${width}-6-slots`);
  await p.click('#setupNext');
  await p.waitForSelector('#setupBody a[href*="koho"]');
  await shoot(p, `${width}-4-cash-out`);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  await set(browser, 390, 860);
  await set(browser, 1280, 900);
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
