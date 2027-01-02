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
  put('blinko.html', real('blinko.html', '<!doctype html><html><head><style>.deck{}</style></head><body><section class="section" id="how"><img src="/assets/images/how.webp"></section><section class="section" id="cards"><img src="/assets/images/card.webp"></section><section class="section emotes-sec" id="emotes"><img src="/assets/images/emote.webp"></section><section id="get">store links</section></body></html>'));
  put('shop.html', real('shop.html', `<!doctype html><html><head><title>Shop</title></head><body><img src="/assets/images/a.webp">${nav}</body></html>`));
  put('wallet.html', '<!doctype html><html><head><title>Wallet</title></head><body></body></html>');
  put('callback.html', '<!doctype html><html><head></head><body></body></html>');
  put('redeem.html', '<!doctype html><html><head></head><body></body></html>');
  put('liquidity/core.css', 'body{background:url("/assets/images/bg.webp")}');
  put('liquidity/points/liquidity-panel.js', '');
  ['liquidity/page-turn.css', 'liquidity/loading.css', 'liquidity/demo-tab.css', 'liquidity/demo-tab.js', 'liquidity/header-tools.js', 'liquidity/wallet/wallet-status.js'].forEach((rel) => put(rel, real(rel, '')));   // the page turn, the chip and the Demo mode tab
  ['liquidity/points/session.js', 'liquidity/pulse.js', 'liquidity/account/sign-in.js', 'liquidity/wheel/daily-remind.js', 'liquidity/wheel/daily-remind.css'].forEach((rel) => put(rel, real(rel, '')));   // the app's points session and the panel's parts
  put('liquidity/ask-giddy.js', 'const m = "/liquidity/chat/site-panel.js";');
  put('liquidity/chat/site-panel.js', 'import { pin } from "./keyboard-pin.js";\nawait import(new URL("../../apps/giddys-blinko/src/chat/chatCore.js", import.meta.url).href);');
  put('liquidity/chat/keyboard-pin.js', '');
  put('apps/giddys-blinko/src/chat/chatCore.js', 'import "./turnstile.js";');
  put('apps/giddys-blinko/src/chat/turnstile.js', '');
  put('apps/giddys-blinko/src/main.js', '// the game: not needed');
  put('brands/ofidcrypt/brand.css', '');
  put('stores/giddys/store.json', '{}');
  put('stores/giddys-test/store.json', '{}');
  put('assets/js/site/servers.js', '');
  put('assets/js/wallet/sign-in/privy.js', '// privy');
  put('assets/wallet-abc123.js', '');
  put('assets/images/a.webp', 'x');
  put('assets/images/bg.webp', 'x');
  put('media/giddys/collectibles/heroes/giddy.webp', 'x');   // a card on the Blinko page
  put('assets/images/card.webp', 'x');
  put('assets/images/unused.webp', 'x');
  put('assets/videos/big.mp4', 'x');
  put('blog/latest.json', '[]');   // the side panel's Read list (blog/src/build.mjs)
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

test('the feature table: Apple hides wallet, redeem, token checkout, swap and Banxa; Android has them all in the app', () => {
  assert.deepStrictEqual(FEATURES.ios, { wallet: false, redeem: false, tokenCheckout: false, swapInApp: false, banxaInApp: false, testShop: false, sidePanel: false, dailyWheel: true, introVideo: false, bell: true, appLock: false });
  assert.deepStrictEqual(FEATURES.android, { wallet: true, redeem: true, tokenCheckout: true, swapInApp: true, banxaInApp: true, testShop: true, sidePanel: true, dailyWheel: true, introVideo: true, bell: true, appLock: true });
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
    const signIn = html.indexOf('/native/sign-in-return.js');
    assert.ok(signIn > tag && signIn < html.indexOf('</head>'), `${p}: sign-in return after shop-native, in the head`);
  });
  assert.match(fs.readFileSync(path.join(w, 'points.html'), 'utf8'), /<nav class="tabs"/);
  assert.match(fs.readFileSync(path.join(w, 'points.html'), 'utf8'), /no cash value/);
});

test('the wallet wallpaper: on the app\'s Shop and Points pages only', () => {
  const w = build('android');
  ['shop.html', 'points.html'].forEach((p) => assert.match(fs.readFileSync(path.join(w, p), 'utf8'), /<body[^>]*class="[^"]*\bhas-wallpaper\b/, p));
  ['redeem.html', 'callback.html'].forEach((p) => assert.doesNotMatch(fs.readFileSync(path.join(w, p), 'utf8'), /has-wallpaper/, p));
});

test('Points has the shop page\'s outline: header with the menu button (no cart), menu and lower nav, no footer', () => {
  const html = fs.readFileSync(path.join(build('android'), 'points.html'), 'utf8');
  assert.match(html, /<header class="header"[\s\S]*class="menu-btn"[\s\S]*<\/header>/);
  assert.doesNotMatch(html.match(/<header[\s\S]*?<\/header>/)[0], /cartbtn/);
  assert.match(html, /<a class="brand" href="\/points.html"[\s\S]*?Giddy's Points/);
  assert.match(html, /<nav class="sheet" id="menu"/);
  assert.doesNotMatch(html, /site-footer/);   // no website footer in the app
  assert.doesNotMatch(html, /shop:(header|menu|footer)/);
  // Nothing is marked current in the copy: shop-native.js lights the Points tab (and draws its trophy) in the app.
  assert.match(html, /<nav class="tabs"[\s\S]*cashlinks\.html[\s\S]*?<\/nav>/);
  assert.doesNotMatch(html, /aria-current="page"/);
  assert.match(html, /\/liquidity\/core\.js/);
});

test('the Blinko tab: the website Blinko page\'s emote cards, cards and how to play, its styles, the shop outline and a pinned Play button', () => {
  ['android', 'ios'].forEach((platform) => {
    const w = build(platform);
    const html = fs.readFileSync(path.join(w, 'blinko.html'), 'utf8');
    assert.ok(html.indexOf('id="emotes"') > -1 && html.indexOf('id="emotes"') < html.indexOf('id="cards"'), `${platform}: the Series 1 emote cards on top`);
    assert.ok(html.indexOf('id="cards"') > -1 && html.indexOf('id="cards"') < html.indexOf('id="how"'), `${platform}: cards, then how to play`);
    assert.match(html, /\/liquidity\/drag-scroll\.js[\s\S]*\/liquidity\/blinko-page\.js/, `${platform}: the emote row and picture fade scripts`);
    assert.doesNotMatch(html, /id="get"|<!-- (shop|blinko):/, `${platform}: only the chosen sections, every place filled`);
    assert.match(html, /<style>[\s\S]*\.deck/, `${platform}: the Blinko page's own styles`);
    assert.match(html, /<a class="brand" href="\/blinko.html"[\s\S]*?Giddy's Blinko/);
    assert.doesNotMatch(html.match(/<header[\s\S]*?<\/header>/)[0], /cartbtn/);
    assert.match(html, /<main id="top" class="blinko-scroll">[\s\S]*<\/main>\s*<div class="play-bar blinko-play" data-nav-stack>\s*(<!--[^>]*-->\s*)?<a class="btn btn-primary btn-lg" href="https:\/\/blinko.giddys.ca\/">Play Blinko<\/a>/);
    assert.match(html, /<nav class="tabs"[\s\S]*<\/nav>\s*(<script src="[^"]+"><\/script>\s*)+<i id="lq-page-end" hidden><\/i>\s*<\/body>/);   // then the Demo tab and the page end
    assert.ok(html.indexOf('/native/shop-native.js') < html.indexOf('</head>'));
    assert.ok(has(w, 'media/giddys/collectibles/heroes/giddy.webp') || has(w, 'assets/images/card.webp'), `${platform}: the cards' pictures come along`);
  });
});

test('the Blinko tab: the lower nav and giddys.ca/blinko open it in the app; Play Blinko still starts the game', () => {
  const { route } = loadNative('android');
  assert.deepStrictEqual(route('https://giddys.ca/blinko'), { inApp: '/blinko.html' });
  assert.strictEqual(route('/blinko.html'), null, 'the app\'s own page: a plain link');
  assert.deepStrictEqual(route('https://blinko.giddys.ca/'), { browser: 'https://blinko.giddys.ca/' }, 'the game, from Play Blinko');
  const src = fs.readFileSync(path.join(MOBILE, 'native/shop-native.js'), 'utf8');
  assert.match(src, /\.tabs a\[href\][\s\S]*blinko\\\.giddys\\\.ca[\s\S]*'\/blinko\.html'/, 'the lower nav game button points at the Blinko tab');
});

test('the Demo checkout: Android carries the test store\'s payment settings and no second shop page; Apple neither', () => {
  const w = build('android');
  assert.ok(fs.existsSync(path.join(w, 'stores/giddys-test/store.json')), 'the settings the shop\'s Demo checkout uses');
  assert.ok(!fs.existsSync(path.join(w, 'test-shop.html')), 'the shop page itself runs the demo');
  assert.doesNotMatch(fs.readFileSync(path.join(MOBILE, 'native/shop-native.js'), 'utf8'), /test-shop\.html|appTestShop/);
  const i = build('ios');
  assert.ok(!fs.existsSync(path.join(i, 'stores/giddys-test')));
});

test('no website footer in the app: every page the copy carries leaves it out', () => {
  const w = build('android');
  ['shop.html', 'wallet.html', 'redeem.html', 'points.html', 'blinko.html'].filter(p => fs.existsSync(path.join(w, p))).forEach((p) => {
    assert.doesNotMatch(fs.readFileSync(path.join(w, p), 'utf8'), /site-footer|shop:footer/, p);
  });
});

test('the account spot and Leaderboard link open the app\'s Points tab, not the website', () => {
  const w = build('android');
  ['shop.html', 'wallet.html', 'points.html', 'blinko.html'].filter(p => fs.existsSync(path.join(w, p))).forEach((p) => {
    assert.match(fs.readFileSync(path.join(w, p), 'utf8'), /<meta name="liquidity-board" content="\/points\.html">/, p);
  });
});

test('the Points tab carries the privacy policy, contact and account deletion links (the app has no menu)', () => {
  const src = fs.readFileSync(path.join(MOBILE, 'native', 'shop-native.js'), 'utf8');
  ['Privacy policy', 'Contact us', 'Delete my account'].forEach(t => assert.ok(src.includes(`'${t}'`), t));
  assert.match(src, /pathname === '\/points\.html'/);
});

test('app pages have no menu: the header shows the account button (Sign in or the name)', () => {
  const w = build('android');
  ['shop.html', 'points.html', 'blinko.html'].forEach((p) => {
    assert.match(fs.readFileSync(path.join(w, p), 'utf8'), /<meta name="liquidity-header" content="account">/, p);
  });
});

test('header tools: Wallet, Cart, then the bell on every Android page, Cart and the bell on Apple (no wallet there), after core.js', () => {
  const tag = (content) => new RegExp(`<meta name="liquidity-header-tools" content="${content}" data-wallet="https://wallet\\.giddys\\.ca/" data-cart="https://shop\\.giddys\\.ca/#cart" data-cart-store="giddys">`);
  const a = build('android');
  ['shop.html', 'points.html', 'blinko.html', 'wallet.html', 'redeem.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(a, p), 'utf8');
    assert.match(html, tag('wallet cart bell'), p);
    // Right after the header: the wallet chip, then the header tools; at the very end the page-end mark the first frame waits for
    const at = (needle) => html.lastIndexOf(needle);
    const header = html.indexOf('</header>');
    assert.ok(at('<script src="/liquidity/wallet/wallet-status.js"></script>') > header && header > -1 || !html.includes('<header'), p + ': wallet chip after the header');
    assert.ok(at('/liquidity/wallet/wallet-status.js') < at('<script src="/liquidity/header-tools.js"></script>'), p + ': chip before tools');
    assert.ok(at('/liquidity/header-tools.js') < at('<script src="/native/page-end.js"></script>') && at('/native/page-end.js') < at('<i id="lq-page-end" hidden></i>'), p + ': page end last');
    assert.doesNotMatch(html, /defer src="\/liquidity\/header-tools\.js"/, p);
  });
  ['shop.html', 'points.html', 'blinko.html'].forEach((p) => { const h = fs.readFileSync(path.join(a, p), 'utf8'); assert.ok(h.indexOf('/liquidity/demo-tab.js') > h.indexOf('<nav class="tabs"'), p + ': Demo tab after the lower nav'); });
  const i = build('ios');
  ['shop.html', 'points.html', 'blinko.html'].forEach((p) => assert.match(fs.readFileSync(path.join(i, p), 'utf8'), tag('cart bell'), p));
  // The shop finds its store file by the first [data-store] on the page: nothing the app adds may carry one
  assert.match(fs.readFileSync(path.join(a, 'shop.html'), 'utf8'), /^[^]*?\sdata-store="stores\/giddys\/store\.json"/);
  assert.doesNotMatch(fs.readFileSync(path.join(a, 'shop.html'), 'utf8').match(/<head[^]*?<\/head>/)[0], /\sdata-store=/);
  // The shop's Cart button still comes off the Points and Blinko headers (its sheet is on the shop page only)
  ['points.html', 'blinko.html'].forEach((p) => assert.doesNotMatch(fs.readFileSync(path.join(a, p), 'utf8').match(/<header[\s\S]*?<\/header>/)[0], /cartbtn/, p));
});

// A tiny stand-in for the header, enough for liquidity/header-tools.js: .tools holds its children in order.
function headerToolsRun({ content, own = [], cart = null, ownCount = null }) {
  const el = (tag, cls) => ({ tagName: tag, className: cls || '', dataset: {}, attrs: {}, children: [], parent: null, innerHTML: '', textContent: '',
    setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.push(c); return c; },
    querySelectorAll(sel) {
      const m = sel.match(/\[data-tool="(\w+)"\] \.count/);
      if (m) return this.children.filter(c => c.dataset.tool === m[1]).flatMap(c => c.children.filter(x => x.className === 'count'));
      const own = sel.match(/^\.([\w-]+) \.count$/);   // a page's own button's count (the shop's .cartbtn #count)
      return own ? this.children.filter(c => c.className.split(' ').includes(own[1])).flatMap(c => c.children.filter(x => x.className === 'count')) : [];
    },
    querySelector(sel) { const m = sel.match(/^:scope > \.([\w-]+)$/); return m ? this.children.find(c => c.className.split(' ').includes(m[1])) || null : null; } });
  const tools = Object.assign(el('div', 'tools'), { scrollWidth: 0, clientWidth: 0 });
  own.forEach(c => { const b = tools.appendChild(el('x', c)); if (c === ownCount) b.appendChild(el('span', 'count')); });
  const meta = { content, dataset: { wallet: 'https://wallet.giddys.ca/', cart: 'https://shop.giddys.ca/#cart', cartStore: 'giddys' } };
  const store = { 'lq-cart-giddys': cart };
  const ctx = { document: { querySelector: s => (s.includes('liquidity-header-tools') ? meta : s === '.header .tools' ? tools : null), createElement: t => el(t), documentElement: { dataset: {} } },
    localStorage: { getItem: k => store[k] ?? null }, addEventListener() {}, JSON };
  vm.runInNewContext(fs.readFileSync(path.join(REPO, 'liquidity', 'header-tools.js'), 'utf8'), ctx);
  return tools.children;
}

test('header tools (liquidity/header-tools.js): order, the pages\' own buttons kept in their spot, the cart count', () => {
  // Points / Blinko: a hidden menu button, then a new Wallet link and a new Cart link with the count kept in this browser
  let kids = headerToolsRun({ content: 'wallet cart', own: ['menu-btn'], cart: JSON.stringify([{ id: 1, q: 2 }, { id: 2, q: 1 }]) });
  assert.deepStrictEqual(kids.map(k => k.dataset.tool || k.className), ['menu-btn', 'wallet', 'cart']);
  assert.strictEqual(kids[1].href, 'https://wallet.giddys.ca/');
  assert.strictEqual(kids[2].href, 'https://shop.giddys.ca/#cart');
  assert.strictEqual(kids[1].attrs['aria-label'], 'My wallet');
  assert.strictEqual(kids[2].attrs['aria-label'], 'My cart');
  assert.strictEqual(kids[2].children[0].textContent, 3);
  // Shop: its own Cart button stays (moved after the new Wallet link)
  kids = headerToolsRun({ content: 'wallet cart', own: ['cartbtn tool-btn', 'menu-btn'] });
  assert.deepStrictEqual(kids.map(k => k.dataset.tool || k.className), ['menu-btn', 'wallet', 'cartbtn tool-btn']);
  // ...and its own count is painted from the saved cart before store.js loads, so the number doesn't pop in (Madden, Dec 27)
  kids = headerToolsRun({ content: 'wallet cart', own: ['cartbtn tool-btn', 'menu-btn'], ownCount: 'cartbtn tool-btn', cart: JSON.stringify([{ id: 1, q: 2 }]) });
  assert.strictEqual(kids[2].children[0].textContent, 2);
  // Wallet page: its own Connect button is the wallet spot, then a Cart link (empty cart: no number)
  kids = headerToolsRun({ content: 'wallet cart', own: ['acct-wrap', 'menu-btn'], cart: '[]' });
  assert.deepStrictEqual(kids.map(k => k.dataset.tool || k.className), ['menu-btn', 'acct-wrap', 'cart']);
  assert.strictEqual(kids[2].children[0].textContent, '');
  // Apple: Cart alone
  kids = headerToolsRun({ content: 'cart', own: ['menu-btn'] });
  assert.deepStrictEqual(kids.map(k => k.dataset.tool || k.className), ['menu-btn', 'cart']);
});

test('page turn: every page asks for the browser\'s page transition and holds its first frame until its end is read', () => {
  const a = build('android');
  ['shop.html', 'points.html', 'blinko.html', 'wallet.html', 'redeem.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(a, p), 'utf8');
    assert.match(html, /<link rel="expect" href="#lq-page-end" blocking="render">/, p);
    assert.match(html, /<link rel="stylesheet" href="\/liquidity\/page-turn\.css">/, p);
    assert.match(html, /<i id="lq-page-end" hidden><\/i>/, p);
    assert.strictEqual(html.split('/liquidity/loading.css').length - 1, 1, p + ': loading.css once');
    assert.ok(html.split('/liquidity/demo-tab.js').length - 1 <= 1, p + ': demo tab once');
  });
  assert.ok(has(a, 'native/page-end.js') && has(a, 'liquidity/page-turn.css') && has(a, 'liquidity/demo-tab.css'));
  const css = fs.readFileSync(path.join(REPO, 'liquidity', 'page-turn.css'), 'utf8');
  assert.match(css, /@view-transition \{ navigation: auto; \}/);
  assert.match(css, /::view-transition-new\(root\) \{ animation: lq-reveal /);   // the shared reveal (liquidity/loading.css)
  assert.match(fs.readFileSync(path.join(REPO, 'liquidity', 'loading.css'), 'utf8'), /@keyframes lq-reveal/);
  // Apple: no wallet, so no chip and no Demo mode tab
  const i = build('ios');
  const ih = fs.readFileSync(path.join(i, 'shop.html'), 'utf8');
  assert.doesNotMatch(ih, /wallet-status\.js|demo-tab\.js/);
  assert.match(ih, /<script src="\/liquidity\/header-tools\.js"><\/script>/);
});

// A small stand-in page for liquidity/wallet/wallet-status.js: a chip's parts, found by the selectors the file uses.
function walletStatusRun(saved) {
  const store = { ofid_wallet: saved ? JSON.stringify(saved) : null };
  const node = (cls) => ({ className: cls, hidden: cls === 'wdrop', textContent: '', href: '', disabled: false, attrs: {}, dataset: {}, classList: { s: new Set(), toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this['on' + t] = f; } });
  const parts = { '.acct': node('acct'), '.acct-label': node('acct-label'), '.wdrop': node('wdrop'), '.wdrop-addr': node('wdrop-addr'), '[data-wallet-off]': node('off'), '[data-wallet-open]': node('open') };
  const wrap = { dataset: {}, set innerHTML(v) { this.html = v; }, querySelector: (s) => parts[s] };
  const assigned = [];
  const ctx = { document: { createElement: () => wrap, querySelector: () => null, addEventListener() {} }, localStorage: { getItem: (k) => store[k] ?? null, removeItem: (k) => { store[k] = null; } },
    location: { hash: '', assign: (u) => assigned.push(u) }, addEventListener() {}, JSON, String, Boolean, Set, Object };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(REPO, 'liquidity', 'wallet', 'wallet-status.js'), 'utf8'), ctx);
  const chip = ctx.LiquidityWalletStatus.chip('https://wallet.giddys.ca/');
  return { chip, parts, assigned, tap: () => parts['.acct'].onclick({ stopPropagation() {} }) };
}

test('wallet chip (liquidity/wallet/wallet-status.js): the saved wallet on every page; connected opens the menu, not the wallet page', () => {
  let r = walletStatusRun({ address: 'AbCdEf1234567890WxYz', walletName: 'Privy', signIn: true });
  assert.strictEqual(r.chip.dataset.state, 'on');
  assert.strictEqual(r.chip.dataset.tool, 'wallet');
  assert.strictEqual(r.parts['.acct-label'].textContent, 'Connected');
  assert.strictEqual(r.parts['.wdrop-addr'].textContent, 'AbCdEf...WxYz');
  assert.ok(r.parts['.acct'].classList.s.has('is-live'));
  r.tap();
  assert.strictEqual(r.parts['.wdrop'].hidden, false, 'menu open');
  assert.deepStrictEqual(r.assigned, [], 'no jump to the wallet page');
  assert.strictEqual(r.parts['[data-wallet-open]'].href, 'https://wallet.giddys.ca/');
  r = walletStatusRun(null);
  assert.strictEqual(r.chip.dataset.state, 'off');
  assert.strictEqual(r.parts['.acct-label'].textContent, 'Add wallet');
  r.tap();
  assert.deepStrictEqual(r.assigned, ['https://wallet.giddys.ca/#connect'], 'not connected: the wallet page with Connect open');
});

test('Demo mode: the top line is gone from the wallet page; the network tells the shared tab instead', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(REPO, 'wallet.html'), 'utf8'), /id="demoNote"/);
  assert.match(fs.readFileSync(path.join(REPO, 'liquidity', 'wallet', 'network.js'), 'utf8'), /LiquidityDemoTab\?\.set\(network\.name === "devnet"\)/);
  assert.match(fs.readFileSync(path.join(REPO, 'liquidity', 'demo-tab.js'), 'utf8'), /Demo mode/);
});

test('the Points tab mounts the panel behind the shared loading frame, the same as the website', () => {
  const w = build('android');
  const html = fs.readFileSync(path.join(w, 'points.html'), 'utf8');
  assert.match(html, /\/liquidity\/points\/panel-wait\.js/);
  assert.match(html, /\/liquidity\/loading\.css/);
  assert.match(fs.readFileSync(path.join(MOBILE, 'native', 'points.js'), 'utf8'), /LiquidityPanelWait/);
});

test('side panel: Apple leaves it out (Android only for now): no tags, no app-panel.js, no Read list', () => {
  const w = build('ios');
  assert.ok(!has(w, 'native/app-panel.js') && !has(w, 'blog/latest.json'));
  assert.doesNotMatch(fs.readFileSync(path.join(w, 'shop.html'), 'utf8'), /liquidity-side-panel|giddys-panel/);
});

test('side panel: every page loads its tags after the link rules, and the Read list comes along', () => {
  for (const platform of ['android']) {
    const w = build(platform);
    assert.ok(has(w, 'blog/latest.json'), platform);
    assert.ok(has(w, 'native/app-panel.js'), platform);
    ['shop.html', 'points.html', 'blinko.html'].forEach((p) => {
      const html = fs.readFileSync(path.join(w, p), 'utf8');
      assert.match(html, /<meta name="liquidity-side-panel" content="on">/, p);
      assert.match(html, /\/liquidity\/side-panel\/side-panel\.css/, p);
      assert.match(html, /<meta name="liquidity-blog-live" content="https:\/\/blog\.ofidcrypt\.com\/latest\.json">/, p + ': live Read list');
      const at = (needle) => html.indexOf(needle);
      assert.ok(at('/native/shop-native.js') < at('/native/app-panel.js') && at('/native/app-panel.js') < at('/liquidity/side-panel/giddys-panel.js'), p + ': order');
    });
    assert.match(fs.readFileSync(path.join(w, 'native/platform.js'), 'utf8'), /version: "\d+\.\d+\.\d+"/);
  }
});

test('opening video: Android plays it on the shop page only, right after its viewport tag; Apple carries neither the script nor the video', () => {
  const w = build('android');
  const media = ['native/media/giddys-shop-intro.mp4', 'native/media/giddys-shop-intro.webp'];
  assert.ok(has(w, 'native/intro-video.js'));
  media.forEach((m) => assert.ok(has(w, m), m));
  const shop = fs.readFileSync(path.join(w, 'shop.html'), 'utf8');
  const at = shop.indexOf('/native/intro-video.js');
  const vp = shop.search(/<meta name="viewport"/);
  assert.ok(at > shop.indexOf('/native/platform.js') && at < shop.indexOf('</head>'), 'after platform.js, in the head');
  if (vp > -1) assert.ok(at > vp && at - vp < 200, 'right after the viewport tag, so its first frame is phone-sized');
  ['points.html', 'blinko.html', 'wallet.html', 'redeem.html'].forEach((p) => assert.doesNotMatch(fs.readFileSync(path.join(w, p), 'utf8'), /intro-video/, p));
  const i = build('ios');
  assert.ok(!has(i, 'native/intro-video.js'));
  media.forEach((m) => assert.ok(!has(i, m), m));
  assert.doesNotMatch(fs.readFileSync(path.join(i, 'shop.html'), 'utf8'), /intro-video/);
});

test('opening video: the files stay light (the video under 1.2 MB at full sharpness, H.264; its still under 40 KB)', () => {
  const v = fs.readFileSync(path.join(MOBILE, 'native', 'media', 'giddys-shop-intro.mp4'));
  assert.ok(v.length < 1200 * 1024, `${Math.round(v.length / 1024)} KB`);   // Madden, Jan 2: the full-sharpness version, about 1 MB
  assert.ok(v.includes(Buffer.from('avc1')), 'H.264, which every Android web view plays');
  const p = fs.readFileSync(path.join(MOBILE, 'native', 'media', 'giddys-shop-intro.webp'));
  assert.ok(p.length < 40 * 1024 && p.slice(8, 12).toString() === 'WEBP');
});

// Runs native/intro-video.js against a small stand-in page, clock and canvas. step(ms) moves the clock and draws the frames.
function introRun({ played = false, reduce = false, playFails = false, loading = true, shop = true, shopReady = false } = {}) {
  const calls = { lock: [], wheel: 0, play: 0, draws: 0, fades: [] };
  const listeners = {};
  const on = (key, f) => { (listeners[key] = listeners[key] || []).push(f); };
  let clock = 0;
  const frames = [];
  const el = (tag) => ({ tag, style: {}, attrs: {}, children: [], readyState: 0, currentTime: 0, videoWidth: 0,
    classList: { set: new Set(), add(c) { this.set.add(c); }, contains(c) { return this.set.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; if (k === 'src') this.src = ''; }, appendChild(c) { this.children.push(c); },
    addEventListener(t, f) { on(tag + ':' + t, f); }, remove() { this.removed = true; },
    pause() { this.paused = true; }, load() {}, play() { calls.play++; return playFails ? Promise.reject(new Error('no')) : Promise.resolve(); },
    animate(keys, opt) { let done; const finished = new Promise((ok) => { done = ok; }); calls.fades.push({ tag, keys, opt, done }); return { finished }; },
    getContext: () => ({ setTransform() {}, clearRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, fillRect() {},
      drawImage: () => { calls.draws++; } }) });
  const html = el('html');
  const store = played ? { 'giddys-shop:intro-played': '1' } : {};
  const timers = [];
  const main = { ready: shopReady, hasAttribute: (k) => k === 'data-ready' && main.ready };   // main.store[data-store]; store.js marks it ready
  const doc = { readyState: loading ? 'loading' : 'interactive', head: el('head'), documentElement: html, createElement: el,
    addEventListener: (t, f) => on('doc:' + t, f), querySelector: (q) => (shop && q === 'main.store[data-store]' ? main : null) };
  const ctx = {
    window: null, innerWidth: 384, innerHeight: 832, devicePixelRatio: 2, Math, Date, Image: function () { this.naturalWidth = 640; this.naturalHeight = 1408; },
    performance: { now: () => clock }, requestAnimationFrame: (f) => { frames.push(f); return frames.length; },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (i) => { if (timers[i - 1]) timers[i - 1].off = true; },
    GiddysShopApp: { features: { introVideo: true } },
    sessionStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    matchMedia: (q) => ({ matches: q.includes('reduced-motion') && reduce }),
    LiquidityPageLock: { set: (o, v) => calls.lock.push([o, v]) },
    GiddysShopDailyWheel: { check: () => { calls.wheel++; } },
    document: doc,
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native', 'intro-video.js'), 'utf8'), ctx);
  const fire = (key) => (listeners[key] || []).forEach((f) => f());
  const runTimers = (max) => timers.filter((t) => t.ms <= max && !t.off).forEach((t) => { t.off = true; t.f(); });   // each fires once, unless cleared
  const step = (ms) => { for (let t = 0; t < ms; t += 16) { clock += 16; frames.splice(0).forEach((f) => f(clock)); } };
  const layer = html.children[0];
  return { calls, html, layer, store, fire, runTimers, step, ctx, main, doc, video: layer && layer.children[0] };
}
const settle = () => new Promise((ok) => setImmediate(ok));

test('opening video: once per launch, skipped with reduce-motion; Madden\'s original video, with its first frame showing at once', () => {
  assert.strictEqual(introRun({ played: true }).html.children.length, 0, 'already played this launch');
  assert.strictEqual(introRun({ reduce: true }).html.children.length, 0, 'reduce-motion');
  const r = introRun();
  assert.strictEqual(r.store['giddys-shop:intro-played'], '1');
  assert.strictEqual(r.video.src, '/native/media/giddys-shop-intro.mp4');
  assert.strictEqual(r.video.poster, '/native/media/giddys-shop-intro.webp', 'the bag shows at once as a still');
  assert.strictEqual(r.video.muted, true);
});

test('opening video: the bag waits for the shop\'s first drawing and the video; then one cross-fade into the shop as the room goes dark', async () => {
  const r = introRun();
  r.fire('video:canplaythrough');
  r.fire('doc:DOMContentLoaded'); r.doc.readyState = 'interactive';
  r.step(200);
  assert.strictEqual(r.calls.play, 0, 'page read but the shop has not drawn its middle: the bag waits, so the shop never draws under the playing video (Madden, Jan 2)');
  r.main.ready = true;
  r.step(16);
  assert.strictEqual(r.calls.play, 0, 'two more frames for the shop\'s first drawing');
  r.step(32);
  assert.strictEqual(r.calls.play, 1);
  assert.ok(r.ctx.GiddysShopIntro.events.some((e) => /^shop-ready@/.test(e)));
  assert.deepStrictEqual(r.calls.lock, [['intro', true]]);
  r.video.duration = 1.75; r.video.readyState = 4; r.video.videoWidth = 640; r.video.videoHeight = 1408;
  r.fire('video:playing');
  r.video.currentTime = 0.6; r.step(32);
  assert.strictEqual(r.ctx.GiddysShopIntro.ended, '', 'while the bag bursts: just the video, nothing over it or cut into it');
  assert.strictEqual(r.calls.fades.length, 0);
  r.video.currentTime = 1.26; r.step(16);
  assert.strictEqual(r.ctx.GiddysShopIntro.ended, 'dark', 'the hand-over starts as the room goes dark (1.25 s of 1.75 s)');
  assert.strictEqual(r.calls.fades.length, 1, 'one cross-fade (Madden, Jan 2: no stitched squares, "it should seemless")');
  const f = r.calls.fades[0];
  assert.strictEqual(f.tag, 'div', 'the whole layer fades, the video playing inside it: nothing is swapped, so no gap and no flash');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(f.keys)), [{ opacity: 1 }, { opacity: 0 }]);
  assert.strictEqual(f.opt.duration, 550);
  assert.strictEqual(f.opt.easing, 'linear', 'an even mix all the way, no late rush');
  assert.strictEqual(r.calls.draws, 0, 'no canvas, no squares');
  assert.ok(r.layer.classList.contains('is-fading'), 'taps go through to the shop during the fade');
  assert.strictEqual(r.video.paused, undefined, 'the video keeps playing under the fade');
  assert.deepStrictEqual(r.calls.lock.slice(-1), [['intro', false]], 'the shop takes taps once the fade starts');
  assert.ok(!r.layer.removed, 'the layer stays until the fade has finished');
  f.done(); await settle();
  assert.ok(r.layer.removed, 'then it goes');
  assert.strictEqual(r.video.paused, true, 'and lets go of the video');
  assert.strictEqual(r.calls.wheel, 1, 'then the Daily Wheel may check');
});

test('opening video: a tap starts a quicker fade at once; never ready, refused or stuck, the still bag fades out', async () => {
  const tap = introRun({ loading: false });
  tap.fire('video:canplaythrough'); tap.fire('video:playing');
  tap.fire('div:click');
  assert.strictEqual(tap.ctx.GiddysShopIntro.ended, 'tap');
  assert.strictEqual(tap.calls.fades[0].opt.duration, 250);
  const slow = introRun();
  slow.runTimers(6000);
  assert.strictEqual(slow.ctx.GiddysShopIntro.ended, 'slow');
  assert.strictEqual(slow.calls.fades.length, 1, 'the still bag fades out');
  const refused = introRun({ playFails: true, loading: false, shopReady: true });
  refused.fire('video:canplaythrough');
  refused.step(48);
  await settle();
  assert.strictEqual(refused.ctx.GiddysShopIntro.ended, 'refused');
  const stuck = introRun({ loading: false });
  stuck.fire('video:canplaythrough'); stuck.fire('video:playing');
  stuck.runTimers(4300);
  assert.strictEqual(stuck.ctx.GiddysShopIntro.ended, 'cap', 'stuck before the dark: 3 s past it at most');
  const other = introRun({ loading: false, shop: false });
  other.fire('video:canplaythrough'); other.step(48);
  assert.strictEqual(other.calls.play, 1, 'a page without the store plays once it is read, as before');
});

test('build-www refuses a missing or unknown platform', () => {
  assert.throws(() => execFileSync(process.execPath, ['build-www.js'], { cwd: MOBILE, stdio: 'pipe' }));
  assert.throws(() => execFileSync(process.execPath, ['build-www.js', '--platform', 'web'], { cwd: MOBILE, stdio: 'pipe' }));
});

// The link rules, in a stand-in window.
function loadNative(platform, builtFor = platform, adjust = () => {}) {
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
  adjust(win);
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

test('a token\'s Details opens the token drawer the page provides; with none, the token page in the browser', () => {
  const { route, win, opened } = loadNative('android');
  assert.deepStrictEqual(route('/tokens#expb'), { drawer: 'token', browser: 'https://giddys.ca/tokens#expb' });
  assert.deepStrictEqual(route('https://giddys.ca/tokens#giddy'), { drawer: 'token', browser: 'https://giddys.ca/tokens#giddy' });
  // The click: one listener on the page, so call it with a stand-in link inside a card
  let clickHandler = null;
  const win2 = loadNative('android', 'android', (w) => { w.document.addEventListener = (n, fn) => { if (n === 'click') clickHandler = fn; }; });
  const card = { id: 'card-EXPB' };
  const link = { getAttribute: () => '/tokens#expb', closest: (sel) => (sel === 'a[href]' ? link : sel === '.tcard' ? card : null) };
  const ev = { target: { closest: (sel) => (sel === 'a[href]' ? link : null) }, preventDefault() {}, stopPropagation() {} };
  let openedCard = null;
  win2.win.LiquidityTokenDrawer = { open: (c) => { openedCard = c; } };
  clickHandler(ev);
  assert.strictEqual(openedCard, card);
  assert.deepStrictEqual(win2.opened, []);
  delete win2.win.LiquidityTokenDrawer;
  clickHandler(ev);
  assert.deepStrictEqual(win2.opened, ['https://giddys.ca/tokens#expb'], 'no drawer on the page: the token page in the browser');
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

test('Android: swap and buy/sell open the page\'s own sheets in the app, not the browser', () => {
  const { win, opened } = loadNative('android');
  let swapped = null, ramp = null;
  win.openSwap = (a, b) => { swapped = [a, b]; };
  win.openOnOffRampModal = (m) => { ramp = m; };
  win.openSwap('SOL', 'EXPB');
  win.openOnOffRampModal('default');
  assert.deepStrictEqual(swapped, ['SOL', 'EXPB']);
  assert.strictEqual(ramp, 'default');
  assert.deepStrictEqual(opened, []);
});

test('Apple (and a copy built for the other platform): swap and buy/sell open the wallet site in the browser, whatever the page sets', () => {
  const { win, opened } = loadNative('ios');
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

// Google sign-in in the Android app (native/sign-in-return.js), in a stand-in window.
function loadSignIn({ platform = 'android', builtFor = platform, page = '/wallet.html', search = '', launchUrl = null, session = {} } = {}) {
  const seen = { replaced: [], closed: 0, listeners: {} };
  const ss = { ...session };
  const win = {
    location: { pathname: page, search, replace: (to) => seen.replaced.push(to) },
    sessionStorage: { getItem: k => (k in ss ? ss[k] : null), setItem: (k, v) => { ss[k] = String(v); } },
    GiddysShopApp: { platform: builtFor, features: FEATURES[builtFor] },
    Capacitor: {
      isNativePlatform: () => true, getPlatform: () => platform,
      Plugins: {
        Browser: { close: () => { seen.closed++; return Promise.resolve(); } },
        App: { addListener: (name, fn) => { seen.listeners[name] = fn; }, getLaunchUrl: () => Promise.resolve(launchUrl ? { url: launchUrl } : undefined) },
      },
    },
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/sign-in-return.js'), 'utf8'), { window: win, URL, URLSearchParams, Promise });
  return { win, seen, ss, open: (url) => seen.listeners.appUrlOpen({ url }) };
}
const BACK = 'https://shop.giddys.ca/app-signin?privy_oauth_code=c0de-1&privy_oauth_state=st4te&privy_oauth_provider=google';
const tick = () => new Promise(r => setImmediate(r));

test('sign-in: the Android app asks Privy to come back to shop.giddys.ca/app-signin; Apple and a wrong copy don\'t', () => {
  assert.strictEqual(loadSignIn().win.GIDDYS_APP_SIGN_IN.returnUrl, 'https://shop.giddys.ca/app-signin');
  assert.strictEqual(loadSignIn({ platform: 'ios' }).win.GIDDYS_APP_SIGN_IN, undefined);
  assert.strictEqual(loadSignIn({ platform: 'ios', builtFor: 'android' }).win.GIDDYS_APP_SIGN_IN, undefined);
});

test('sign-in: back from Google, the page it started on reopens with Privy\'s values only', async () => {
  const s = loadSignIn({ page: '/shop.html' });
  s.open(BACK + '&next=https%3A%2F%2Fevil.example');
  assert.deepStrictEqual(s.seen.replaced, ['/shop.html?privy_oauth_code=c0de-1&privy_oauth_state=st4te&privy_oauth_provider=google']);
  await tick();
  assert.strictEqual(s.seen.closed, 1, 'any tab left open is closed');
});

test('sign-in: each sign-in is finished once, and a page opened on the way back is not remembered as the start', () => {
  const first = loadSignIn({ page: '/wallet.html' });
  first.open(BACK);
  const again = loadSignIn({ page: '/wallet.html', search: '?privy_oauth_code=c0de-1', session: first.ss });
  again.open(BACK);
  assert.deepStrictEqual(again.seen.replaced, [], 'the same sign-in is not sent twice');
  assert.strictEqual(again.ss['giddys-shop:sign-in-page'], '/wallet.html');
});

test('sign-in: the app started by the return address (Android had closed it) goes to the wallet', async () => {
  const s = loadSignIn({ page: '/shop.html', launchUrl: BACK, session: {} });
  await tick();
  // shop.html is the first page after a fresh start, so it is remembered; the sign-in goes back to it
  assert.deepStrictEqual(s.seen.replaced, ['/shop.html?privy_oauth_code=c0de-1&privy_oauth_state=st4te&privy_oauth_provider=google']);
  const unknown = loadSignIn({ page: '/index.html', launchUrl: BACK, session: {} });
  await tick();
  assert.match(unknown.seen.replaced[0], /^\/wallet\.html\?privy_oauth_code=/, 'a page that can\'t sign in sends it to the wallet');
});

test('sign-in: other addresses, other sites and a cancelled sign-in reopen nothing', () => {
  const s = loadSignIn();
  ['https://shop.giddys.ca/', 'https://shop.giddys.ca/app-signin', 'http://shop.giddys.ca/app-signin?privy_oauth_code=x',
    'https://evil.example/app-signin?privy_oauth_code=x', 'https://shop.giddys.ca/app-signin-x?privy_oauth_code=x',
    'https://shop.giddys.ca/app-signin?privy_oauth_error=access_denied', 'not a url'].forEach(u => s.open(u));
  assert.deepStrictEqual(s.seen.replaced, []);
});

// ---------- side panel (native/app-panel.js and the Back button) ----------
test('side panel: links that open in the browser are marked, and Help gets account deletion', () => {
  const { win } = loadNative('android');
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/app-panel.js'), 'utf8'), { window: win, URL });
  const host = win.LiquiditySidePanelHost;
  assert.strictEqual(host.leavesApp('https://giddys.ca/tokens'), true);
  assert.strictEqual(host.leavesApp('https://shop.giddys.ca/'), false);
  assert.strictEqual(host.blogBrand, 'giddys');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(host.help)).map((x) => x.text), ['Delete my account']);
});

test('side panel: the Android Back button closes an open panel before going back a page', () => {
  let back = null, wentBack = 0, open = true;
  const { win } = loadNative('android', 'android', (w) => {
    w.Capacitor.Plugins.App.addListener = (name, fn) => { if (name === 'backButton') back = fn; };
    w.history.back = () => { wentBack++; };
    w.LiquiditySidePanel = { closeAny: () => { const was = open; open = false; return was; } };
  });
  assert.ok(back && win);
  back({ canGoBack: true });
  assert.strictEqual(wentBack, 0, 'the first Back closes the panel');
  back({ canGoBack: true });
  assert.strictEqual(wentBack, 1, 'the next Back goes back a page');
});

// ---------- the app's one points session (liquidity/points/session.js) and the Pulse checks (liquidity/pulse.js) ----------
const LIQ = path.join(REPO, 'liquidity');
// A stand-in window with a pretend points engine: answers by "METHOD path", and records each call with its token
function engineWindow(routes) {
  const calls = [], chip = [];
  const mem = new Map();
  const win = {
    navigator: { onLine: true }, addEventListener() {},
    localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    LiquidityAccount: { set: (a) => chip.push(a ? JSON.parse(JSON.stringify(a)) : null) },
    fetch: (url, o = {}) => {
      const u = new URL(url), key = `${o.method || 'GET'} ${u.pathname}`;
      calls.push({ key, auth: (o.headers || {}).Authorization || '', body: o.body ? JSON.parse(o.body) : undefined, app: (o.headers || {})['X-App'] });
      const r = routes[key];
      if (!r) return Promise.reject(new Error('no route ' + key));
      const [status, body] = typeof r === 'function' ? r(o) : r;
      return Promise.resolve({ status, ok: status < 300, text: () => Promise.resolve(JSON.stringify(body)), json: () => Promise.resolve(body) });
    },
    setTimeout, Promise, JSON, Date, Math, Object, Array, String, Number, encodeURIComponent,
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(LIQ, 'points', 'session.js'), 'utf8'), win);
  return { win, calls, chip, mem };
}
const ME = (name, extra = {}) => ({ profile: Object.assign({ id: 'p1', name, guest: false, points: 10, onLeaderboards: false, avatarUrl: 'https://x/pic.webp' }, extra) });

test('points session: one per app on a page, sharing the panel\'s storage keys', async () => {
  const { win, mem } = engineWindow({});
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk', refreshToken: 'rt' }));
  mem.set('lq:giddys-shop:me', JSON.stringify(ME('Tokin')));
  const a = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  const b = win.LiquidityPointsSession.open({ engine: 'https://other.test', app: 'giddys-shop' });
  assert.strictEqual(a, b, 'the Points tab and the side panel get the same session');
  await a.ready;
  assert.strictEqual(a.me().profile.name, 'Tokin');
  assert.strictEqual(a.hasAccount(), true);
});

test('points session: signs in with the refresh token, then the player key, and keeps the new refresh token', async () => {
  const { win, calls, mem } = engineWindow({
    'POST /v1/auth/refresh': [401, { error: { code: 'bad_refresh' } }],
    'POST /v1/auth/player-key': [200, { accessToken: 'at2', refreshToken: 'rt2' }],
    'GET /v1/me': [200, ME('Tokin')],
  });
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk', refreshToken: 'rt' }));
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop', client: 'android' });
  await s.refresh();
  assert.deepStrictEqual(calls.slice(0, 3).map((c) => c.key), ['POST /v1/auth/refresh', 'POST /v1/auth/player-key', 'GET /v1/me'], 'nothing kept yet: it asks once on its own');
  assert.ok(calls.slice(3).every((c) => c.key === 'GET /v1/me'), 'then only the player again, on the same token');
  assert.strictEqual(calls[2].auth, 'Bearer at2');
  assert.strictEqual(calls[2].app, 'giddys-shop');
  assert.deepStrictEqual(JSON.parse(mem.get('lq:giddys-shop:account')), { playerKey: 'pk', refreshToken: 'rt2' });
});

test('points session: the header picture shows a named player (engine avatarUrl), never a guest, and clears on sign-out', async () => {
  const { win, chip, mem } = engineWindow({ 'POST /v1/players': [201, { playerKey: 'pk', refreshToken: 'rt', accessToken: 'at', me: ME('Guest-123', { guest: true }) }],
    'PATCH /v1/me': (o) => [200, ME(JSON.parse(o.body).name, { onLeaderboards: JSON.parse(o.body).onLeaderboards })] });
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  await s.ready;
  await s.startPlayer();
  assert.deepStrictEqual(chip.at(-1), null, 'a guest is not shown');
  const me = await s.setBoards(true, 'Tokin');
  assert.strictEqual(me.profile.onLeaderboards, true);
  assert.deepStrictEqual(chip.at(-1), { name: 'Tokin', picture: 'https://x/pic.webp' });
  s.forget();
  assert.deepStrictEqual(chip.at(-1), null);
  assert.strictEqual(mem.get('lq:giddys-shop:account'), undefined);
});

test('points session: Blinko\'s calls: link code, unlink wallet, award wallet, share card, delete account', async () => {
  const { win, calls, mem } = engineWindow({
    'POST /v1/link/code': [201, { code: 'ABC123' }],
    'DELETE /v1/me/wallets/W1': [200, { me: ME('Tokin') }],
    'PATCH /v1/me/award-wallet': [200, {}],
    'GET /v1/me': [200, ME('Tokin')],
    'GET /v1/me/share-card': [200, { name: 'Tokin', rank: 1, points: 5 }],
    'DELETE /v1/me': [200, { deleted: true }],
  });
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk' }));
  mem.set('lq:giddys-shop:me', JSON.stringify(ME('Tokin')));   // kept from before, so it doesn't ask on its own
  win.fetch = ((f) => (url, o) => (/player-key/.test(url) ? Promise.resolve({ status: 200, ok: true, text: () => Promise.resolve('{"accessToken":"at"}') }) : f(url, o)))(win.fetch);
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  assert.strictEqual((await s.linkCode()).code, 'ABC123');
  await s.unlinkWallet('W1');
  await s.setAwardWallet('H5BF');
  assert.strictEqual((await s.shareCard('giddys', 'week')).rank, 1);
  await s.deleteAccount();
  assert.deepStrictEqual(calls.map((c) => c.key), ['POST /v1/link/code', 'DELETE /v1/me/wallets/W1', 'PATCH /v1/me/award-wallet', 'GET /v1/me', 'GET /v1/me/share-card', 'DELETE /v1/me']);
  assert.deepStrictEqual(calls[2].body, { address: 'H5BF' });
  assert.strictEqual(s.hasAccount(), false, 'a deleted account is forgotten on this phone');
});

test('points session: Blinko linked is known from the kept player, and checked with the engine once per app start (Madden, Dec 27)', async () => {
  const LINKED = Object.assign(ME('Tokin'), { apps: [{ app: 'giddys-shop', provider: 'player-key' }, { app: 'blinko', provider: 'player-key' }] });
  const { win, calls, mem } = engineWindow({ 'POST /v1/auth/player-key': [200, { accessToken: 'at' }], 'GET /v1/me': [200, LINKED] });
  const pages = new Map();
  win.sessionStorage = { getItem: (k) => (pages.has(k) ? pages.get(k) : null), setItem: (k, v) => pages.set(k, String(v)) };
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk' }));
  mem.set('lq:giddys-shop:me', JSON.stringify(ME('Tokin')));   // kept before Blinko was linked
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop', checkAtStart: true });
  await s.ready;
  assert.strictEqual(s.isLinked('blinko'), false, 'the kept player first');
  await new Promise((r) => setTimeout(r, 20));
  assert.deepStrictEqual(calls.map((c) => c.key), ['POST /v1/auth/player-key', 'GET /v1/me'], 'asked once at start');
  assert.strictEqual(s.isLinked('blinko'), true, 'the engine says Blinko is on this account');
  assert.strictEqual(JSON.parse(mem.get('lq:giddys-shop:me')).apps.length, 2, 'kept for the Points tab\'s panel');
  // The next page of the same app start doesn't ask again
  const next = engineWindow({});
  next.win.sessionStorage = win.sessionStorage;
  next.mem.set('lq:giddys-shop:account', mem.get('lq:giddys-shop:account'));
  next.mem.set('lq:giddys-shop:me', mem.get('lq:giddys-shop:me'));
  const s2 = next.win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop', checkAtStart: true });
  await s2.ready; await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(next.calls.length, 0);
  assert.strictEqual(s2.isLinked('blinko'), true);
});

test('side panel: Link Giddy\'s Blinko turns into a greyed Blinko linked once Blinko is on the account', () => {
  const acct = fs.readFileSync(path.join(LIQ, 'side-panel', 'account-panel.js'), 'utf8');
  assert.match(acct, /session\.isLinked\("blinko"\)/);
  assert.match(acct, /gp-linked", disabled: true, "aria-disabled": "true", text: "Blinko linked"/);
  assert.match(fs.readFileSync(path.join(LIQ, 'side-panel', 'side-panel.css'), 'utf8'), /\.gp-btn\.gp-linked/);
  assert.match(fs.readFileSync(path.join(MOBILE, 'native', 'points.js'), 'utf8'), /short: 'Blinko'/, 'the Points tab\'s panel reads Blinko linked too');
  assert.match(fs.readFileSync(path.join(MOBILE, 'native', 'points-session.js'), 'utf8'), /checkAtStart: true/);
});

test('points session: a deleted account (410) is forgotten; no connection rejects with status 0', async () => {
  const { win, mem } = engineWindow({ 'POST /v1/auth/refresh': [200, { accessToken: 'at' }], 'GET /v1/me': [410, { error: { code: 'account_deleted' } }] });
  mem.set('lq:giddys-shop:account', JSON.stringify({ refreshToken: 'rt' }));
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  await assert.rejects(s.refresh(), (e) => e.status === 410);
  assert.strictEqual(s.hasAccount(), false);
  win.fetch = () => Promise.reject(new Error('offline'));
  await assert.rejects(s.startPlayer(), (e) => e.status === 0);
});

test('pulse: Signal, Giddy HQ, Point Vault and Solana Link, green to red as services go down', async () => {
  const win = { navigator: { onLine: true }, addEventListener() {}, setTimeout, Promise, JSON, Date, Math, Object, Array, String };
  win.window = win;
  win.fetch = (url) => (/giddys\.ca/.test(url) ? Promise.resolve({ ok: true }) : /\/health/.test(url) ? Promise.reject(new Error('down'))
    : /solana-health/.test(url) ? Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'ok' }) }) : Promise.reject(new Error('?')));
  vm.runInNewContext(fs.readFileSync(path.join(LIQ, 'pulse.js'), 'utf8'), win);
  const p = win.LiquidityPulse.create({ site: 'https://giddys.ca/', points: 'https://points.test', solanaHealth: 'https://api.test/api/solana-health' });
  await p.check();
  const rows = JSON.parse(JSON.stringify(p.rows()));
  assert.deepStrictEqual(rows.map((r) => `${r.name}: ${r.text}`), ['Signal: Online', 'Giddy HQ: Ready', 'Point Vault: Can\u2019t reach', 'Solana Link: Ready']);
  assert.strictEqual(p.color(), '#facc15', 'one down: yellow');
  win.navigator.onLine = false;
  await p.check();
  assert.strictEqual(p.rows()[0].text, 'Offline');
});

test('points session and side panel scripts: in every page\'s head, in order, on both platforms (the panel parts on Android only)', () => {
  for (const platform of ['android', 'ios']) {
    const w = build(platform);
    assert.ok(has(w, 'native/points-session.js') && has(w, 'liquidity/points/session.js') && has(w, 'liquidity/pulse.js'), platform);
    ['shop.html', 'points.html', 'blinko.html'].forEach((p) => {
      const html = fs.readFileSync(path.join(w, p), 'utf8');
      const at = (needle) => html.indexOf(needle);
      assert.ok(at('/native/secure-kv.js') < at('/assets/js/site/servers.js') && at('/assets/js/site/servers.js') < at('/liquidity/points/session.js')
        && at('/liquidity/points/session.js') < at('/native/points-session.js') && at('/native/points-session.js') < at('</head>'), `${platform} ${p}: session order`);
      assert.strictEqual(html.split('/assets/js/site/servers.js').length - 1, 1, `${platform} ${p}: servers.js once`);
      if (platform === 'android') assert.ok(at('/liquidity/account/sign-in.js') > 0 && at('/liquidity/pulse.js') > 0 && at('/liquidity/pulse.js') < at('/native/app-panel.js'), `${p}: sign-in and Pulse before the panel`);
      else assert.ok(at('/liquidity/account/sign-in.js') < 0 && at('/liquidity/pulse.js') < 0, `ios ${p}: no panel parts`);
    });
  }
});

test('side panel: the app tells it about the points session, the Pulse checks, and how to open and share', () => {
  const { win } = loadNative('android', 'android', (w) => {
    w.GiddysShopPoints = { me: () => null };
    w.GIDDYS_SERVERS = { points: 'https://points.giddys.ca', swap: 'https://api.giddys.ca' };
  });
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/app-panel.js'), 'utf8'), { window: win, URL });
  const host = win.LiquiditySidePanelHost;
  assert.strictEqual(host.points, win.GiddysShopPoints);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(host.pulse)), { site: 'https://giddys.ca/', points: 'https://points.giddys.ca', solanaHealth: 'https://api.giddys.ca/api/solana-health' });
  assert.strictEqual(typeof host.open, 'function');
  assert.strictEqual(typeof host.share, 'function');
});

test('side panel: no Giddy\'s page links in the left panel; Blinko\'s account options are its first part', () => {
  const src = fs.readFileSync(path.join(LIQ, 'side-panel', 'giddys-panel.js'), 'utf8');
  assert.doesNotMatch(src, /GIDDYS_LINKS|Explore Giddy/);
  assert.match(src, /account \? \[account\.left\(\)\] : \[\]\), readSection\(\)/);
  const acct = fs.readFileSync(path.join(LIQ, 'side-panel', 'account-panel.js'), 'utf8');
  ['Show me on leaderboards', 'Change my name', 'Link another app', 'Unlink wallet', 'Change award wallet', 'Share my rank', 'Delete account', 'Sign in with email']
    .forEach((words) => assert.ok(acct.includes(words), words));
});

// The card step in a browser tab (native/card-tab.js), in a stand-in window.
function loadCardTab({ platform = 'android', builtFor = platform } = {}) {
  const seen = { opened: [], closed: 0, listeners: {} };
  const win = {
    GiddysShopApp: { platform: builtFor, features: FEATURES[builtFor] },
    Capacitor: {
      isNativePlatform: () => true, getPlatform: () => platform,
      Plugins: {
        Browser: { open: ({ url }) => { seen.opened.push(url); return Promise.resolve(); }, close: () => { seen.closed++; return Promise.resolve(); } },
        App: { addListener: (name, fn) => { seen.listeners[name] = fn; } },
      },
    },
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/card-tab.js'), 'utf8'), { window: win, URL, URLSearchParams, Promise });
  return { win, seen, back: (url) => seen.listeners.appUrlOpen({ url }) };
}
const PAY_URL = 'https://shop.giddys.ca/app-pay?h=0f8e2a4c-1b3d-4e5f-9a7b-6c5d4e3f2a1b';

test('card tab: the Android app opens only its own payment page in a browser tab; iOS keeps the card form', () => {
  const t = loadCardTab();
  t.win.GIDDYS_APP_CARD_TAB.open(PAY_URL);
  assert.deepStrictEqual(t.seen.opened, [PAY_URL]);
  assert.throws(() => t.win.GIDDYS_APP_CARD_TAB.open('https://evil.example/app-pay?h=0f8e2a4c-1b3d-4e5f-9a7b-6c5d4e3f2a1b'));
  assert.throws(() => t.win.GIDDYS_APP_CARD_TAB.open(PAY_URL + '&next=x'));
  assert.strictEqual(loadCardTab({ platform: 'ios' }).win.GIDDYS_APP_CARD_TAB, undefined);
});

test('card tab: back from paying, the tab closes; other addresses do nothing', async () => {
  const t = loadCardTab();
  t.back('https://shop.giddys.ca/app-signin?privy_oauth_code=x');
  t.back('https://shop.giddys.ca/app-paid?order=not-an-id');
  await tick();
  assert.strictEqual(t.seen.closed, 0);
  t.back('https://shop.giddys.ca/app-paid?order=0f8e2a4c-1b3d-4e5f-9a7b-6c5d4e3f2a1b');
  await tick();
  assert.strictEqual(t.seen.closed, 1);
  assert.strictEqual(t.win.GiddysShopCardTab.paidOrder('https://shop.giddys.ca/app-paid?order=0f8e2a4c-1b3d-4e5f-9a7b-6c5d4e3f2a1b'), '0f8e2a4c-1b3d-4e5f-9a7b-6c5d4e3f2a1b');
});

test('card tab: Android opens the app for /app-paid as well as /app-signin', () => {
  const manifest = fs.readFileSync(path.join(MOBILE, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:host="shop\.giddys\.ca" android:pathPrefix="\/app-paid"/);
  assert.match(manifest, /android:host="shop\.giddys\.ca" android:pathPrefix="\/app-signin"/);
});

// The Points tab's line above the panel (native/points.js drawWho), in a small stand-in page: Sign in with email, or "Signed in as".
// Madden, Dec 29: "The sign in with email button on leaderboard should instead show signed in as [account] if the user is already
// signed in from the account slider".
function fakeEl(tag) {
  const el = {
    tag, kids: [], attrs: {}, hidden: false, className: '', type: '', listeners: {}, _text: '',
    get textContent() { return this._text + this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); },
    set textContent(v) { this._text = String(v); this.kids = []; },
    append(...k) { this.kids.push(...k); },
    replaceChildren(...k) { this._text = ''; this.kids = k; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); },
    click() { (this.listeners.click || []).forEach((fn) => fn()); },
    find(cls) { for (const k of this.kids) { if (typeof k === 'string') continue; if ((' ' + k.className + ' ').includes(' ' + cls + ' ')) return k; const f = k.find(cls); if (f) return f; } return null; },
  };
  return el;
}
async function loadPointsTab({ me = null, account = !!me, panel = true }) {
  const before = [];
  const target = Object.assign(fakeEl('div'), { before: (n) => before.push(n) });
  const listeners = [], winListeners = {};
  const calls = { signIn: 0, openAccount: 0 };
  let current = me;
  const session = {
    ready: Promise.resolve(), me: () => current, hasAccount: () => account, storage: {},
    subscribe: (fn) => listeners.push(fn), setMe: (m) => { current = m; listeners.forEach((fn) => fn(m)); }, forget: () => {},
  };
  const win = {
    document: { createElement: fakeEl, getElementById: () => target },
    GiddysShopPoints: session, GiddysShopApp: { platform: 'android' }, GIDDYS_SERVERS: { points: 'https://points.giddys.ca' },
    LiquidityPanel: { mount: () => ({ destroy() {}, refresh() {} }) },
    addEventListener: (t, fn) => { winListeners[t] = fn; },
  };
  if (panel) win.LiquiditySidePanel = { signIn: () => { calls.signIn++; return true; }, openAccount: () => { calls.openAccount++; return true; } };
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native', 'points.js'), 'utf8'), { window: win });
  await tick(); await tick();
  return { line: before[0], calls, change: (m, acc = !!m) => { account = acc; session.setMe(m); } };
}
const EMAIL_ME = { profile: { id: 'p1', name: 'Madden', guest: false }, apps: [{ app: 'giddys-shop', provider: 'device' }, { app: 'accounts', provider: 'account' }] };

test('Points tab: no account on this phone shows Sign in with email, which opens the side panel\'s sign-in', async () => {
  const t = await loadPointsTab({});
  assert.strictEqual(t.line.hidden, false);
  const b = t.line.find('points-sign-in');
  assert.strictEqual(b.textContent, 'Sign in with email');
  b.click();
  assert.strictEqual(t.calls.signIn, 1);
});

test('Points tab: signed in with an email shows "Signed in as <name>" and Account opens the side panel', async () => {
  const t = await loadPointsTab({ me: EMAIL_ME });
  assert.strictEqual(t.line.hidden, false);
  assert.strictEqual(t.line.find('points-sign-in'), null, 'no Sign in with email');
  assert.strictEqual(t.line.find('points-who-name').textContent, 'Signed in as Madden');
  t.line.find('lq-link').click();
  assert.strictEqual(t.calls.openAccount, 1);
});

test('Points tab: signing in from the side panel turns the button into "Signed in as" at once, and signing out turns it back', async () => {
  const t = await loadPointsTab({});
  assert.ok(t.line.find('points-sign-in'));
  t.change(EMAIL_ME);
  assert.strictEqual(t.line.find('points-who-name').textContent, 'Signed in as Madden');
  t.change(null);
  assert.ok(t.line.find('points-sign-in'));
});

test('Points tab: a player with no email yet shows neither line; no side panel (iOS) still says who is signed in', async () => {
  const noEmail = { profile: { id: 'p2', name: 'Rex', guest: false }, apps: [{ app: 'giddys-shop', provider: 'device' }] };
  assert.strictEqual((await loadPointsTab({ me: noEmail })).line.hidden, true);
  const ios = await loadPointsTab({ me: EMAIL_ME, panel: false });
  assert.strictEqual(ios.line.find('points-who-name').textContent, 'Signed in as Madden');
  assert.strictEqual(ios.line.find('lq-link'), null, 'no Account link without the side panel');
  assert.strictEqual((await loadPointsTab({ panel: false })).line.hidden, true, 'no sign-in button without the side panel');
});

test('Daily Wheel: daily-wheel.js comes with both apps, last before the page end, and opens only on the shop page for an account', () => {
  ['android', 'ios'].forEach((p) => {
    const w = build(p);
    assert.ok(has(w, 'native/daily-wheel.js'), p);
    const shop = fs.readFileSync(path.join(w, 'shop.html'), 'utf8');
    assert.ok(shop.indexOf('/native/daily-wheel.js') > shop.indexOf('/native/page-end.js') && shop.indexOf('/native/daily-wheel.js') < shop.indexOf('id="lq-page-end"'), p);
  });
  const src = fs.readFileSync(path.join(MOBILE, 'native', 'daily-wheel.js'), 'utf8');
  assert.match(src, /features\.dailyWheel/);
  assert.match(src, /hasAccount\(\)/, 'existing account holders only');
  assert.match(src, /LiquidityPageLock\.isLocked\(\)/, 'never over another panel or sheet');
});

// ---------- The daily spin reminder (liquidity/wheel/daily-remind.js; Madden, Dec 31: "a checkbox for do not remind me") ----------
function loadRemind(saved) {
  const mem = new Map(saved ? [['lq:wheel:remind', saved]] : []);
  const win = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) }, document: {} };
  win.window = win;
  vm.createContext(win);
  ['daily-remind.js', 'daily-offer.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(REPO, 'liquidity', 'wheel', f), 'utf8'), win));
  return { win, mem };
}
test('Daily spin reminder: "Don\'t remind me" on the account keeps the once-a-day sheet shut; on, it opens as before', async () => {
  const W = (remind) => ({ enabled: true, canSpin: true, resetsAt: '2027-01-02T08:00:00.000Z', remind });
  const offer = async (env, w) => { let opened = 0; const r = await env.win.LiquidityDailyWheel.offer({ load: () => Promise.resolve(w), open: () => { opened++; }, key: 'k' }); return { r, opened }; };
  assert.deepStrictEqual(await offer(loadRemind(), W(true)), { r: true, opened: 1 });
  const off = loadRemind();
  assert.deepStrictEqual(await offer(off, W(false)), { r: false, opened: 0 });
  assert.strictEqual(off.mem.get('lq:wheel:remind'), '0', 'this device keeps a copy of the account\'s choice');
  assert.deepStrictEqual(await offer(loadRemind('0'), W(undefined)), { r: false, opened: 0 }, 'an engine with no answer: go by the copy');
  const posts = [];
  const env = loadRemind();
  await env.win.LiquidityWheelRemind.set(false, (on) => { posts.push(on); return Promise.resolve(); });
  assert.deepStrictEqual(posts, [false]); assert.strictEqual(env.win.LiquidityWheelRemind.remembered(), false);
  await assert.rejects(env.win.LiquidityWheelRemind.set(true, () => Promise.reject({ status: 0 })));
  assert.strictEqual(env.win.LiquidityWheelRemind.remembered(), false, 'offline: the choice goes back');
});
test('Daily spin reminder: both apps load daily-remind.js in every page head, the sheet has the box, Settings has Notifications for an account', () => {
  ['android', 'ios'].forEach((p) => {
    const w = build(p);
    const shop = fs.readFileSync(path.join(w, 'shop.html'), 'utf8');
    assert.ok(shop.indexOf('/liquidity/wheel/daily-remind.js') > -1 && shop.indexOf('/liquidity/wheel/daily-remind.js') < shop.indexOf('</head>'), p);
    assert.ok(has(w, 'liquidity/wheel/daily-remind.css'), p);
  });
  const wheel = fs.readFileSync(path.join(MOBILE, 'native', 'daily-wheel.js'), 'utf8');
  assert.match(wheel, /LiquidityWheelRemind\.checkbox\(/);
  assert.match(wheel, /daily-remind\.css/);
  const panel = fs.readFileSync(path.join(MOBILE, 'native', 'app-panel.js'), 'utf8');
  assert.match(panel, /label: 'Notifications'/);
  assert.match(panel, /P\.hasAccount\(\)/, 'a guest gets no reminder switch');
});

// ---------- Play Blinko: the Blinko app when it is on the phone, signed in to the shop's account (native/blinko-handoff.js, Dec 29) ----------
// A tester with both apps (Madden, Dec 29: "Start on all four"): Play Blinko opened the web game, and the account didn't come along.
const LINKED = { profile: { id: 'pl_7', name: 'Diamondra', guest: false }, apps: [{ app: 'giddys-shop' }, { app: 'blinko' }] };
const T_ = 'lt_' + 'B'.repeat(43);
function loadHandoff({ platform = 'android', installed = true, pref = null, me = LINKED, code = 'AB12CD', codeFails = false } = {}) {
  const mem = new Map(pref ? [['giddys-shop:blinko-open', pref]] : []);
  const browser = [], app = [], codes = [];
  const win = {
    location: { protocol: 'https:', host: 'localhost', pathname: '/blinko.html', href: 'https://localhost/blinko.html', assign() {} },
    document: { readyState: 'complete', addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
    localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    GiddysShopApp: { platform, features: FEATURES[platform] },
    GiddysShopPoints: {
      ready: Promise.resolve(), me: () => me, hasAccount: () => !!me,
      isLinked: (a) => !!(me && (me.apps || []).some((x) => x.app === a)),
      linkCode: () => { codes.push('code'); return codeFails ? Promise.reject({ status: 429, code: 'rate_limited' }) : Promise.resolve({ code, expiresAt: 'x' }); },
      linkToken: (a) => { codes.push('token:' + a); return codeFails ? Promise.reject({ status: 429, code: 'rate_limited' }) : Promise.resolve({ token: T_, for: a }); },
    },
    Capacitor: {
      isNativePlatform: () => true, getPlatform: () => platform,
      Plugins: {
        Browser: { open: (o) => { browser.push(o.url); return Promise.resolve(); } },
        App: { addListener() {}, exitApp() {} },
        ...(platform === 'android' ? { BlinkoApp: { isInstalled: () => Promise.resolve({ installed }), open: (o) => { app.push(o.url); return Promise.resolve({ opened: true }); } } } : {}),
      },
    },
    addEventListener() {}, removeEventListener() {},
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/shop-native.js'), 'utf8'), { window: win, URL });
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/blinko-handoff.js'), 'utf8'), { window: win, URL, Promise, setTimeout, encodeURIComponent });
  return { win, browser, app, codes, mem, H: win.GiddysBlinkoHandoff };
}
const flush = () => new Promise((r) => setTimeout(r, 10));

test('Play Blinko: the game\'s links go to the hand-off; other links keep their rules', () => {
  const { win } = loadHandoff();
  const route = (h) => JSON.parse(JSON.stringify(win.GiddysShopNative.route(h)));
  assert.deepStrictEqual(route('https://blinko.giddys.ca/'), { blinko: 'https://blinko.giddys.ca/', browser: 'https://blinko.giddys.ca/' });
  assert.deepStrictEqual(route('https://giddys.ca/blinko'), { inApp: '/blinko.html' }, 'the Blinko tab is still the app\'s own page');
  assert.deepStrictEqual(route('https://blinko.giddys.ca.evil.example/'), { browser: 'https://blinko.giddys.ca.evil.example/' });
  assert.deepStrictEqual(route('http://blinko.giddys.ca/'), { browser: 'http://blinko.giddys.ca/' }, 'only https is the game');
});

test('Play Blinko with "Always": the Blinko app opens by name, signed in with a one-time code, who sent it and the account', async () => {
  const { H, app, browser } = loadHandoff({ pref: 'app' });
  await H.open('https://blinko.giddys.ca/'); await flush();
  assert.deepStrictEqual(app, ['https://blinko.giddys.ca/#signin=AB12CD&from=giddys-shop&acct=pl_7']);
  assert.deepStrictEqual(browser, []);
});

test('Play Blinko without the Blinko app (or on iOS): the web game in a browser tab, still signed in', async () => {
  for (const o of [{ installed: false }, { platform: 'ios' }]) {
    const { H, app, browser } = loadHandoff(o);
    await H.open('https://blinko.giddys.ca/'); await flush();
    assert.deepStrictEqual(app, []);
    assert.deepStrictEqual(browser, ['https://blinko.giddys.ca/#signin=AB12CD&from=giddys-shop&acct=pl_7']);
  }
});

test('Play Blinko before Blinko is on the shop\'s account: a link token, so Blinko shows both accounts and links them once confirmed', async () => {
  const { H, app, codes } = loadHandoff({ pref: 'app', me: { profile: { id: 'pl_7', name: 'Diamondra', guest: false }, apps: [{ app: 'giddys-shop' }] } });
  await H.open('https://blinko.giddys.ca/'); await flush();
  assert.deepStrictEqual(app, ['https://blinko.giddys.ca/#link=' + T_]);
  assert.deepStrictEqual(codes, ['token:blinko'], 'a link token for Blinko, no sign-in code');
});

test('Play Blinko: no account on this phone, or no code just now, opens the game as it is', async () => {
  for (const o of [{ me: null }, { codeFails: true }]) {
    const { H, app } = loadHandoff(Object.assign({ pref: 'app' }, o));
    await H.open('https://blinko.giddys.ca/'); await flush();
    assert.deepStrictEqual(app, ['https://blinko.giddys.ca/']);
  }
});

test('Link Giddy\'s Blinko: the link token goes to the Blinko app as it is, with no sign-in code added', async () => {
  const T = 'lt_' + 'A'.repeat(43);
  const { H, app, codes } = loadHandoff({ pref: 'app' });
  await H.open('https://blinko.giddys.ca/#link=' + T); await flush();
  assert.deepStrictEqual(app, ['https://blinko.giddys.ca/#link=' + T]);
  assert.strictEqual(codes.length, 0, 'no code made');
});

test('the Blinko app choice: Always is kept on this phone, Settings turns it back to asking; other addresses never open the app', async () => {
  const { H, mem, app, browser } = loadHandoff();
  assert.strictEqual(H.alwaysApp(), false, 'asks first by default');
  H.setAlwaysApp(true);
  assert.strictEqual(mem.get('giddys-shop:blinko-open'), 'app');
  H.setAlwaysApp(false);
  assert.strictEqual(mem.has('giddys-shop:blinko-open'), false);
  await H.open('https://evil.example/'); await flush();
  assert.deepStrictEqual(app.concat(browser), [], 'not the game: nothing opens from here');
});

test('the hand-off is in every page\'s head on both platforms, after the link rules; Android names the Blinko app and opens only it', () => {
  ['android', 'ios'].forEach((platform) => {
    const w = build(platform);
    const html = fs.readFileSync(path.join(w, 'shop.html'), 'utf8');
    assert.ok(html.indexOf('/native/shop-native.js') < html.indexOf('/native/blinko-handoff.js') && html.indexOf('/native/blinko-handoff.js') < html.indexOf('</head>'), platform);
    assert.match(html, /\/native\/blinko-handoff\.css/);
    assert.ok(has(w, 'native/blinko-handoff.js') && has(w, 'native/blinko-handoff.css'));
  });
  const manifest = fs.readFileSync(path.join(MOBILE, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /<queries>\s*<package android:name="ca\.giddys\.blinko" \/>\s*<\/queries>/);
  const java = fs.readFileSync(path.join(MOBILE, 'android/app/src/main/java/ca/giddys/shop/BlinkoAppPlugin.java'), 'utf8');
  assert.match(java, /setPackage\(PACKAGE\)/);
  assert.match(java, /"blinko\.giddys\.ca"/);
  assert.match(fs.readFileSync(path.join(MOBILE, 'android/app/src/main/java/ca/giddys/shop/MainActivity.java'), 'utf8'), /registerPlugin\(BlinkoAppPlugin\.class\)/);
});

test('Points tab: says how points are earned and used, with How points work, and names no way to earn that the engine lacks', () => {
  const html = fs.readFileSync(path.join(MOBILE, 'native/points.html'), 'utf8');
  const head = html.match(/<div class="section-head">[\s\S]*?<\/details>/)[0];
  assert.match(head, /playing Giddy's Blinko, logging shifts in Trip Sheet and spinning the Daily Wheel/);
  assert.match(head, /<details class="points-how">\s*<summary>How points work<\/summary>/);
  assert.doesNotMatch(head.replace(/<!--[\s\S]*?-->/g, ''), /shopping|buying|purchase/i, 'the shop pays no points');
});


test('points sign-in: the Points tab panel and the session refresh the saved account once, and a 429 says too many sign-ins (Dec 28)', async () => {
  const src = fs.readFileSync(path.join(REPO, 'liquidity/points/session.js'), 'utf8');
  const calls = []; let status = 200;
  const root = { Response, setTimeout, console, fetch: async (url) => {
    calls.push(url.replace('https://e', '')); await new Promise((r) => setTimeout(r, 10));
    if (/auth\/refresh/.test(url)) return status === 200 ? new Response(JSON.stringify({ accessToken: 'A', refreshToken: 'r2' }), { status }) : new Response('{}', { status });
    return new Response(JSON.stringify({ profile: { id: 1, name: 'x' }, apps: [] }), { status: 200 });
  } };
  root.window = root;
  vm.runInNewContext(src, root);
  const mem = { 'lq:shop-test:account': JSON.stringify({ playerKey: 'pk', refreshToken: 'r1' }) };
  const s = root.LiquidityPointsSession.open({ engine: 'https://e', app: 'shop-test', storage: { get: (k) => mem[k] ?? null, set: (k, v) => { mem[k] = v; }, remove: (k) => { delete mem[k]; } } });
  await s.ready;
  const panelAsks = () => s.authFetch('https://e/v1/auth/refresh', { method: 'POST' }).then((r) => r.json());
  const got = await Promise.all([panelAsks(), panelAsks(), s.refresh()]);
  assert.equal(calls.filter((c) => c === '/v1/auth/refresh').length, 1, calls.join(' '));
  assert.equal(got[0].accessToken, 'A');
  const t = root.LiquidityPointsSession.open({ engine: 'https://e', app: 'shop-test-2', storage: { get: (k) => (k.endsWith(':account') ? '{"refreshToken":"z"}' : null), set() {}, remove() {} } });
  await t.ready; status = 429;
  await assert.rejects(t.refresh(), (e) => e.status === 429 && /Too many sign-ins from this network/.test(e.message));
  const points = fs.readFileSync(path.join(MOBILE, 'native/points.js'), 'utf8');
  assert.match(points, /fetch: session\.authFetch/);
  assert.match(points, /'Signed in'/);   // drawWho's "Signed in as" line (team 2, 1.0.33)
});

test('the bell: its list module, its style and the app notices on every page; header-tools draws a bell button with a count', () => {
  ['android', 'ios'].forEach((pl) => {
    const w = build(pl);
    assert.ok(has(w, 'native/notices-app.js'), pl);
    ['shop.html', 'points.html'].forEach((p) => {
      const h = fs.readFileSync(path.join(w, p), 'utf8');
      ['/liquidity/notify/notices.css', '/native/notices-app.js', '<script type="module" src="/liquidity/notify/notices.js">'].forEach((t) => assert.ok(h.includes(t), pl + ' ' + p + ' ' + t));
      assert.ok(h.indexOf('/native/points-session.js') < h.indexOf('/native/notices-app.js'), p + ': the points session first');
    });
  });
  const tools = fs.readFileSync(path.join(REPO, 'liquidity', 'header-tools.js'), 'utf8');
  assert.match(tools, /name === "bell"/);
  assert.match(tools, /class="count"/);
  const n = fs.readFileSync(path.join(REPO, 'liquidity', 'notify', 'notices.js'), 'utf8');
  assert.match(n, /createDrawer/, 'the shared drawer, its page lock and swipe');
  assert.ok(!/addEventListener\([^)]*\bopen\b/.test(n.replace('btn.addEventListener("click", open)', '')), 'the list opens only from the bell');
});

test('points session: the same read asked again shares one answer, a change clears it, and the per-minute limit is not called a sign-in', async () => {
  let wheel = 0;
  const { win, calls, mem } = engineWindow({
    'GET /v1/me': [200, ME('Tokin')],
    'GET /v1/wheel': () => { wheel += 1; return [200, { enabled: true, n: wheel }]; },
    'POST /v1/wheel/remind': [200, {}],
    'GET /v1/me/share-card': [429, { error: { code: 'rate_limited', message: 'too many requests, try again shortly' } }],
    'POST /v1/auth/refresh': [429, { error: { code: 'rate_limited' } }],
  });
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk' }));
  mem.set('lq:giddys-shop:me', JSON.stringify(ME('Tokin')));
  win.fetch = ((f) => (url, o) => (/player-key/.test(url) ? Promise.resolve({ status: 200, ok: true, text: () => Promise.resolve('{"accessToken":"at"}') }) : f(url, o)))(win.fetch);
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  const [a, b] = await Promise.all([s.wheel(), s.wheel()]);
  assert.strictEqual(a, b, 'two panels opening at once: one read');
  assert.strictEqual((await s.wheel()).n, 1, 'asked again straight after: the same answer');
  await s.wheelRemind(true);
  assert.strictEqual((await s.wheel()).n, 2, 'a change asks afresh');
  assert.strictEqual(calls.filter((c) => c.key === 'GET /v1/wheel').length, 2);
  await assert.rejects(s.shareCard('giddys', 'week'), (e) => e.status === 429 && /Lots of taps just now/.test(e.message) && !/sign-ins/.test(e.message));
  await assert.rejects(s.shareCard('giddys', 'week'), (e) => e.status === 429, 'a refused read is not kept: it asks again');
  assert.strictEqual(calls.filter((c) => c.key === 'GET /v1/me/share-card').length, 2);
});

test('points session: the engine panel\'s reads through authFetch share too, each caller gets its own copy', async () => {
  let n = 0;
  const { win, mem } = engineWindow({});
  win.Response = class { constructor(t, o) { this._t = t; this.status = o.status; this.ok = o.status < 300; this.headers = { get: () => 'application/json' }; } text() { return Promise.resolve(this._t); } };
  win.fetch = () => { n += 1; return Promise.resolve(new win.Response(JSON.stringify({ n }), { status: 200 })); };
  mem.set('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk' }));
  mem.set('lq:giddys-shop:me', JSON.stringify(ME('Tokin')));
  const s = win.LiquidityPointsSession.open({ engine: 'https://points.test', app: 'giddys-shop' });
  await s.ready;
  const init = { headers: { Authorization: 'Bearer at' } };
  const [r1, r2] = await Promise.all([s.authFetch('https://points.test/v1/catalog', init), s.authFetch('https://points.test/v1/catalog', init)]);
  assert.notStrictEqual(r1, r2, 'two copies');
  assert.deepStrictEqual([await r1.text(), await r2.text()], ['{"n":1}', '{"n":1}'], 'one read, both readable');
  assert.strictEqual(n, 1);
  await s.authFetch('https://points.test/v1/me', { method: 'PATCH', headers: init.headers });
  await s.authFetch('https://points.test/v1/catalog', init);
  assert.strictEqual(n, 3, 'a change, then the read asks afresh');
});

test('linked apps: on the side panel\'s Link another app, not the Points tab; a sign-in row stays, as in Blinko (Jan 2)', () => {
  const points = fs.readFileSync(path.join(MOBILE, 'native/points.js'), 'utf8');
  assert.match(points, /sections: \['account', 'boards', 'share'\]/);
  const side = fs.readFileSync(path.join(REPO, 'liquidity/side-panel/account-panel.js'), 'utf8');
  assert.match(side, /session\.myApps\(\)/);
  assert.match(side, /sign \|\| r\.canUnlink === false \? h\("span", \{ class: "gp-out", text: "Stays" \}\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(MOBILE, 'native/points.css'), 'utf8'), /#points \.lq-tab \{/);
});


// ---------- Fingerprint or face confirm (native/app-lock.js, liquidity/app-lock/gate.js; Madden, Jan 2, 2027: "Go with option 1") ----------
test('app lock: Android loads it early in every page\'s head and carries the file; Apple carries neither', () => {
  const w = build('android');
  ['shop.html', 'wallet.html', 'redeem.html', 'points.html'].forEach((p) => {
    const html = fs.readFileSync(path.join(w, p), 'utf8');
    const tag = html.indexOf('/native/app-lock.js');
    assert.ok(tag > html.indexOf('/native/secure-kv.js') && tag < html.indexOf('/native/shop-native.js'), `${p}: after secure-kv, before shop-native`);
  });
  assert.ok(has(w, 'native/app-lock.js'));
  const i = build('ios');
  assert.ok(!has(i, 'native/app-lock.js'));
  assert.doesNotMatch(fs.readFileSync(path.join(i, 'shop.html'), 'utf8'), /app-lock\.js/);
});

function loadLock({ on = false, path: at = '/shop.html', away = null, stale = null, answers = [], available = true, plugin = true, awayMs = 1000 } = {}) {
  const mem = new Map();
  if (on) mem.set('giddys-shop:app-lock', '1');
  if (away !== null) mem.set('giddys-shop:app-lock:away', String(away));
  if (stale !== null) mem.set('giddys-shop:app-lock:stale', stale);
  const asked = [], classes = new Set(), moves = [], docL = {}, appL = {};
  const win = {
    __shopLockAwayMs: awayMs,
    location: { pathname: at, replace: (u) => moves.push('replace:' + u) },
    history: { length: 2, back: () => moves.push('back') },
    localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    document: {
      visibilityState: 'visible',
      documentElement: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } },
      head: { appendChild() {} },
      createElement: () => ({ setAttribute() {}, append() {}, addEventListener() {}, isConnected: true }),
      addEventListener: (t, f) => { docL[t] = f; },
    },
    addEventListener() {},
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        App: { addListener: (t, f) => { appL[t] = f; } },
        ...(plugin ? { AppLock: {
          status: () => Promise.resolve({ available, biometric: available }),
          verify: (o) => { asked.push(o.subtitle); const ok = answers.length ? answers.shift() : true; return Promise.resolve({ ok }); },
        } } : {}),
      },
    },
  };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(MOBILE, 'native/app-lock.js'), 'utf8'), { window: win, Promise, Date, Number, String, setTimeout });
  return { win, mem, asked, classes, moves, docL, appL, L: win.LiquidityAppLock };
}
function loadGate(lock) {
  const src = fs.readFileSync(path.join(REPO, 'liquidity/app-lock/gate.js'), 'utf8').replace('export function', 'function') + '\nout.appLockOk = appLockOk;';
  const ctx = { globalThis: {}, Promise, out: {} };
  if (lock) ctx.globalThis.LiquidityAppLock = lock;
  vm.runInNewContext(src, ctx);
  return ctx.out.appLockOk;
}

test('app lock: off, a send passes with no prompt; on, the phone asks, and Cancel stops it', async () => {
  const off = loadLock();
  assert.strictEqual(await off.L.confirm('Send 5 GIDDY'), true);
  assert.deepStrictEqual(off.asked, []);
  const on = loadLock({ on: true, answers: [true, false] });
  assert.strictEqual(await on.L.confirm('Send 5 GIDDY'), true);
  assert.strictEqual(await on.L.confirm('Pay $12.00'), false);
  assert.deepStrictEqual(on.asked, ['Send 5 GIDDY', 'Pay $12.00']);
});

test('app lock: two asks at once share one prompt', async () => {
  const { L, asked } = loadLock({ on: true });
  const [a, b] = await Promise.all([L.confirm('Send'), L.confirm('Send')]);
  assert.ok(a && b);
  assert.strictEqual(asked.length, 1);
});

test('app lock: the switch asks before it turns on or off, and stays put when cancelled', async () => {
  const { L, mem, asked } = loadLock({ answers: [false, true, true] });
  assert.strictEqual(await L.setOn(true), false);
  assert.strictEqual(mem.get('giddys-shop:app-lock'), undefined);
  assert.strictEqual(await L.setOn(true), true);
  assert.strictEqual(await L.setOn(false), false);
  assert.deepStrictEqual(asked, ['Turn on fingerprint or face confirm', 'Turn on fingerprint or face confirm', 'Turn off fingerprint or face confirm']);
});

test('app lock: the wallet after 5 minutes away stays hidden until it passes; Cancel goes back', async () => {
  const long = loadLock({ on: true, path: '/wallet.html', away: Date.now() - 5000, answers: [false] });
  assert.ok(long.classes.has('lq-app-locked'), 'hidden before the page draws');
  await flush();
  assert.deepStrictEqual(long.asked, ['Open your wallet']);
  assert.deepStrictEqual(long.moves, ['back']);
  const pass = loadLock({ on: true, path: '/wallet.html', away: Date.now() - 5000 });
  await flush();
  assert.ok(!pass.classes.has('lq-app-locked'));
  assert.strictEqual(pass.mem.get('giddys-shop:app-lock:stale'), '0');
});

test('app lock: moving between pages or a short trip away doesn\'t ask; coming back after 5 minutes does', async () => {
  const near = loadLock({ on: true, path: '/wallet.html', away: Date.now(), stale: '0' });
  await flush();
  assert.deepStrictEqual(near.asked, []);
  assert.ok(!near.classes.has('lq-app-locked'));
  near.appL.appStateChange({ isActive: false });
  near.mem.set('giddys-shop:app-lock:away', String(Date.now() - 5000));   // away longer than the test's 1 second
  near.appL.appStateChange({ isActive: true });
  await flush();
  assert.deepStrictEqual(near.asked, ['Open your wallet']);
  const shop = loadLock({ on: true, away: Date.now() - 5000 });
  await flush();
  assert.deepStrictEqual(shop.asked, [], 'only the wallet asks on its own; the shop asks at Pay');
  const off = loadLock({ path: '/wallet.html', away: Date.now() - 5000 });
  await flush();
  assert.deepStrictEqual(off.asked, [], 'switch off: the wallet opens as before');
});

test('app lock: no native plugin or a plain browser leaves no lock, and the pages go on as before', async () => {
  const { L } = loadLock({ plugin: false });
  assert.strictEqual(L, undefined);
  assert.strictEqual(await loadGate(null)('Send'), true);
  assert.strictEqual(await loadGate({ confirm: () => Promise.resolve(false) })('Send'), false);
  assert.strictEqual(await loadGate({ confirm: () => Promise.reject(new Error('x')) })('Send'), false, 'an error never pays');
  assert.strictEqual(await loadGate({ confirm: () => Promise.resolve(true) })('Send'), true);
});

test('app lock: Send, Swap and both Pay buttons ask before the wallet or the card step; Settings has the switch', () => {
  const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
  const send = read('liquidity/wallet/send-sheet.js');
  assert.ok(send.indexOf('await appLockOk(') < send.indexOf('await signAndSend('));
  const swap = read('liquidity/wallet/swap-sheet.js');
  assert.ok(swap.indexOf('await appLockOk(') < swap.indexOf('await swap('));
  const co = read('liquidity/store/checkout.js');
  const card = co.indexOf('async function payByCard'), sign = co.indexOf('async function signAndPay');
  assert.ok(co.indexOf('await appLockOk(', card) < co.indexOf('await card.pay(', card));
  assert.ok(co.indexOf('await appLockOk(', sign) < co.indexOf('await wallet.signAndSend(', sign));
  assert.match(read('apps/giddys-shop/mobile/native/app-panel.js'), /label: 'Security', node: root\.LiquidityAppLock\.settingsRow\(\)/);
  const java = read('apps/giddys-shop/mobile/android/app/src/main/java/ca/giddys/shop/MainActivity.java');
  assert.match(java, /registerPlugin\(AppLockPlugin\.class\)/);
  assert.match(read('apps/giddys-shop/mobile/android/app/build.gradle'), /androidx\.biometric:biometric:\$androidxBiometricVersion/);
});

test('shop start (Madden, Jan 2): the page draws without waiting on the Demo checkout server, and never fades in twice', () => {
  const js = fs.readFileSync(path.join(REPO, 'liquidity/store/store.js'), 'utf8');
  const css = fs.readFileSync(path.join(REPO, 'liquidity/store/store.css'), 'utf8');
  assert.match(js, /const DEMO_WAIT = 350;/);
  assert.match(js, /Promise\.race\(\[demoAnswer, /, 'the server answer is waited for at most DEMO_WAIT');
  assert.ok(js.indexOf('root.dataset.ready') < js.indexOf('await demoAnswer'), 'the ready mark comes before a late demo answer is awaited');
  assert.match(js, /root\.dataset\.ready = performance\.now\(\) > 1400 \? 'late' : ''/);
  assert.match(css, /main\.store\[data-store\]\[data-ready="late"\] \{ animation: none; \}/);
});
