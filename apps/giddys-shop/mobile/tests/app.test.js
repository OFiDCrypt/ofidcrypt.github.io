'use strict';
// Giddy's Shop app: the per-platform copy (build-www.js), the link rules (native/shop-native.js) and the secure store (native/secure-kv.js).
// Run: npm test   (no packages needed; SHOP_NO_CAP_RUNTIME=1 skips Capacitor's runtime file)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const MOBILE = path.join(__dirname, '..');
const REPO = path.join(MOBILE, '..', '..', '..');
const FEATURES = require('../native/features.js');

// A small stand-in for the built site: the real pages where this checkout has them, plus the folders build-www.js reads.
function fakeDist() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-dist-'));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), text); };
  const real = (rel, fallback) => (fs.existsSync(path.join(REPO, rel)) ? fs.readFileSync(path.join(REPO, rel), 'utf8') : fallback);
  const nav = '<nav class="tabs" aria-label="Apps"><a href="https://shop.giddys.ca/">Shop</a><a href="https://wallet.giddys.ca/">Wallet</a><a href="https://giddys.ca/cashlinks.html">Cash Wheel</a></nav>';
  put('shop.html', real('shop.html', `<!doctype html><html><head><title>Shop</title></head><body><img src="/assets/images/a.webp">${nav}</body></html>`));
  put('wallet.html', '<!doctype html><html><head><title>Wallet</title></head><body></body></html>');
  put('callback.html', '<!doctype html><html><head></head><body></body></html>');
  put('redeem.html', '<!doctype html><html><head></head><body></body></html>');
  put('liquidity/core.css', 'body{background:url("/assets/images/bg.webp")}');
  put('liquidity/points/liquidity-panel.js', '');
  put('liquidity/ask-giddy.js', 'const m = "/liquidity/chat/site-panel.js";');
  put('liquidity/chat/site-panel.js', 'import { pin } from "./keyboard-pin.js";\nawait import(new URL("../../apps/giddys-blinko/src/chat/chatCore.js", import.meta.url).href);');
  put('liquidity/chat/keyboard-pin.js', '');
  put('apps/giddys-blinko/src/chat/chatCore.js', 'import "./turnstile.js";');
  put('apps/giddys-blinko/src/chat/turnstile.js', '');
  put('apps/giddys-blinko/src/main.js', '// the game: not needed');
  put('brands/ofidcrypt/brand.css', '');
  put('stores/giddys/store.json', '{}');
  put('assets/js/site/servers.js', '');
  put('assets/js/wallet/sign-in/privy.js', '// privy');
  put('assets/wallet-abc123.js', '');
  put('assets/images/a.webp', 'x');
  put('assets/images/bg.webp', 'x');
  put('assets/images/unused.webp', 'x');
  put('assets/videos/big.mp4', 'x');
  return d;
}

function build(platform) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'shop-www-'));
  execFileSync(process.execPath, ['build-www.js', '--platform', platform], {
    cwd: MOBILE, env: { ...process.env, SHOP_SITE_DIST: fakeDist(), SHOP_WWW_OUT: out, SHOP_NO_CAP_RUNTIME: '1' }, stdio: 'pipe',
  });
  return out;
}
const has = (dir, rel) => fs.existsSync(path.join(dir, rel));

test('the feature table: Apple hides wallet, redeem and token checkout; swap and Banxa never run in the app', () => {
  assert.deepStrictEqual(FEATURES.ios, { wallet: false, redeem: false, tokenCheckout: false, swapInApp: false, banxaInApp: false });
  assert.deepStrictEqual(FEATURES.android, { wallet: true, redeem: true, tokenCheckout: true, swapInApp: false, banxaInApp: false });
});

test('Android copy: every page, the Privy bundle and the Vite bundles', () => {
  const w = build('android');
  ['index.html', 'shop.html', 'wallet.html', 'callback.html', 'redeem.html', 'points.html', 'assets/js/wallet/sign-in/privy.js',
    'assets/wallet-abc123.js', 'native/platform.js', 'native/shop-native.js', 'native/secure-kv.js', 'native/points.js'].forEach(f => assert.ok(has(w, f), f));
  assert.match(fs.readFileSync(path.join(w, 'native/platform.js'), 'utf8'), /"platform":?\s*|platform: "android"/);
});

test('Apple copy leaves the wallet, Redeem and the Privy bundle out entirely', () => {
  const w = build('ios');
  ['wallet.html', 'callback.html', 'redeem.html', 'assets/js/wallet/sign-in/privy.js'].forEach(f => assert.ok(!has(w, f), f));
  ['shop.html', 'points.html', 'index.html'].forEach(f => assert.ok(has(w, f), f));
  const p = fs.readFileSync(path.join(w, 'native/platform.js'), 'utf8');
  assert.match(p, /platform: "ios"/);
  assert.match(p, /"wallet":false/);
});

test('only files the pages use: named images come along, videos and unused images stay out', () => {
  const w = build('android');
  assert.ok(has(w, 'assets/images/bg.webp'), 'image named by a style sheet');
  assert.ok(!has(w, 'assets/videos/big.mp4'));
  assert.ok(!has(w, 'assets/images/unused.webp'));
});

test('modules a copied script imports come along, and their own imports too (Ask Giddy needs Blinko\'s chat core)', () => {
  const w = build('ios');
  assert.ok(has(w, 'apps/giddys-blinko/src/chat/chatCore.js'));
  assert.ok(has(w, 'apps/giddys-blinko/src/chat/turnstile.js'));
  assert.ok(!has(w, 'apps/giddys-blinko/src/main.js'));
});

test('each page loads the app scripts first in its head, and Points gets the shop page\'s own nav', () => {
  const w = build('android');
  ['shop.html', 'wallet.html', 'redeem.html', 'points.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(w, p), 'utf8');
    const head = html.indexOf('<head');
    const tag = html.indexOf('/native/shop-native.js');
    assert.ok(tag > head && tag < html.indexOf('</head>'), p);
    assert.ok(html.indexOf('/native/platform.js') < tag, `${p}: platform before shop-native`);
  });
  assert.match(fs.readFileSync(path.join(w, 'points.html'), 'utf8'), /<nav class="tabs"/);
  assert.match(fs.readFileSync(path.join(w, 'points.html'), 'utf8'), /no cash value/);
});

test('build-www refuses a missing or unknown platform', () => {
  assert.throws(() => execFileSync(process.execPath, ['build-www.js'], { cwd: MOBILE, stdio: 'pipe' }));
  assert.throws(() => execFileSync(process.execPath, ['build-www.js', '--platform', 'web'], { cwd: MOBILE, stdio: 'pipe' }));
});

// The link rules, in a stand-in window.
function loadNative(platform, builtFor = platform) {
  const opened = [];
  const win = {
    location: { protocol: platform === 'ios' ? 'capacitor:' : 'https:', host: 'localhost', pathname: '/shop.html', assign() {} },
    history: { back() {} },
    document: { readyState: 'complete', addEventListener() {}, querySelectorAll: () => [], getElementById: () => null },
    GiddysShopApp: { platform: builtFor, features: FEATURES[builtFor] },
    Capacitor: {
      isNativePlatform: () => true, getPlatform: () => platform,
      Plugins: { Browser: { open: (o) => { opened.push(o.url); return Promise.resolve(); } }, App: { addListener() {}, exitApp() {} } },
    },
  };
  win.location.href = win.location.protocol + '//localhost/shop.html';
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/shop-native.js'), 'utf8'), { window: win, URL });
  // The window's objects come from another realm, so they are compared as plain JSON.
  return { win, opened, route: (href) => JSON.parse(JSON.stringify(win.GiddysShopNative.route(href))) };
}

test('Android: shop, wallet and redeem links open in the app; Cash Wheel opens Points; other sites open the browser', () => {
  const { route } = loadNative('android');
  assert.deepStrictEqual(route('https://shop.giddys.ca/'), { inApp: '/shop.html' });
  assert.deepStrictEqual(route('https://wallet.giddys.ca/'), { inApp: '/wallet.html' });
  assert.deepStrictEqual(route('https://giddys.ca/redeem'), { inApp: '/redeem.html' });
  assert.deepStrictEqual(route('https://giddys.ca/cashlinks.html'), { inApp: '/points.html' });
  assert.deepStrictEqual(route('https://blinko.giddys.ca/'), { browser: 'https://blinko.giddys.ca/' });
  assert.strictEqual(route('mailto:hello@giddys.ca'), null);
});

test('Apple: wallet and redeem links are hidden, and a stray tap opens the shop site', () => {
  const { route } = loadNative('ios');
  assert.deepStrictEqual(route('https://wallet.giddys.ca/'), { hidden: true, browser: 'https://shop.giddys.ca/' });
  assert.deepStrictEqual(route('https://giddys.ca/redeem.html'), { hidden: true, browser: 'https://shop.giddys.ca/' });
  assert.deepStrictEqual(route('/wallet.html'), { hidden: true, browser: 'https://shop.giddys.ca/' });
  assert.deepStrictEqual(route('https://shop.giddys.ca/'), { inApp: '/shop.html' });
});

test('a copy built for the other platform turns everything optional off', () => {
  const { route } = loadNative('ios', 'android');
  assert.ok(route('https://wallet.giddys.ca/').hidden);
});

test('swap and buy/sell open the wallet site in the browser, whatever the page sets', () => {
  const { win, opened } = loadNative('android');
  win.openSwap = () => { throw new Error('in-app swap ran'); };
  win.openSwap('SOL', 'EXPB');
  win.openOnOffRampModal('default');
  assert.deepStrictEqual(opened, ['https://wallet.giddys.ca/', 'https://wallet.giddys.ca/']);
});

// The secure store, with a stand-in plugin.
function loadSecure(plugin, web = {}) {
  const ls = { ...web };
  const win = {
    __shopSecureTimeoutMs: 50,
    localStorage: { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    Capacitor: plugin ? { isNativePlatform: () => true, Plugins: { SecureStoragePlugin: plugin } } : undefined,
  };
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/secure-kv.js'), 'utf8'), { window: win, setTimeout, Promise });
  return { secure: win.GiddysShopSecure, ls };
}
function fakePlugin() {
  const kept = {};
  return {
    kept,
    get: async ({ key }) => { if (!(key in kept)) throw new Error('Item with given key does not exist'); return { value: kept[key] }; },
    set: async ({ key, value }) => { kept[key] = value; return { value: true }; },
    remove: async ({ key }) => { delete kept[key]; return { value: true }; },
  };
}
const KEY = 'lq:giddys-shop:account';

test('secure store: the account key lives in the plugin, other keys in web storage', async () => {
  const plugin = fakePlugin();
  const { secure, ls } = loadSecure(plugin);
  const store = await secure.open([KEY]);
  store.set(KEY, '{"playerKey":"k"}');
  store.set('lq:giddys-shop:me', '{}');
  await store.whenWritten();
  assert.strictEqual(plugin.kept[KEY], '{"playerKey":"k"}');
  assert.ok(!(KEY in ls));
  assert.strictEqual(ls['lq:giddys-shop:me'], '{}');
  assert.strictEqual(store.get(KEY), '{"playerKey":"k"}');
});

test('secure store: an account left in web storage moves in, and leaves web storage only after the move', async () => {
  const plugin = fakePlugin();
  const { secure, ls } = loadSecure(plugin, { [KEY]: 'old' });
  const store = await secure.open([KEY]);
  assert.strictEqual(store.get(KEY), 'old');
  assert.strictEqual(plugin.kept[KEY], 'old');
  assert.ok(!(KEY in ls));
});

test('secure store: when the plugin does not answer, nothing is written or erased', async () => {
  const plugin = { get: () => new Promise(() => {}), set: async () => { throw new Error('must not write'); }, remove: async () => { throw new Error('must not erase'); } };
  const { secure, ls } = loadSecure(plugin, { [KEY]: 'old' });
  const store = await secure.open([KEY]);
  assert.strictEqual(store.get(KEY), 'old');
  store.set(KEY, 'new');
  store.remove(KEY);
  await store.whenWritten();
  assert.strictEqual(ls[KEY], 'old');
});

test('secure store in a plain browser is web storage', async () => {
  const { secure, ls } = loadSecure(null);
  const store = await secure.open([KEY]);
  store.set(KEY, 'v');
  assert.strictEqual(ls[KEY], 'v');
});

test('no signing files or keys in the app folder', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.name === 'node_modules' || e.name === 'www' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [e.name]));
  const bad = walk(MOBILE).filter(n => /\.(jks|keystore|p12|p8|mobileprovision)$|^keystore\.properties$/.test(n));
  assert.deepStrictEqual(bad, []);
});
