'use strict';
/**
 * Copies the Giddy's Shop pages into mobile/www, which Capacitor puts inside the iOS or Android app.
 * Run from this folder: node build-www.js --platform android|ios   (npm run sync:android / sync:ios run it, then cap sync)
 *
 * Source: the built website in the repository's dist/ (root: npm ci && npm run build), because wallet.html is bundled by Vite.
 * SHOP_SITE_DIST points somewhere else (the tests use it).
 *
 * What goes in, from native/features.js's row for the platform:
 *   - Pages: shop.html (also the app's first page), points.html (native/, the app's Points tab), blinko.html (native/, the app's
 *     Blinko tab: chosen sections of the website's Blinko page, with Play Blinko pinned at the bottom), and only where the row turns them on,
 *     wallet.html + callback.html (wallet) and redeem.html (redeem). A page that is off is not in the copy at all.
 *     testShop brings stores/giddys-test/ along: the payment settings the shop's Demo checkout uses (liquidity/store/store.js).
 *   - Folders the pages use: liquidity/, brands/ofidcrypt/, stores/giddys/, assets/js/, assets/css/, assets/webfonts/, assets/icons/,
 *     and Vite's bundles at the top of dist/assets/. The Privy sign-in bundle only when the wallet is on.
 *   - Any other file a copied page, style sheet or script names by a local path (images, and modules such as Blinko's chat core,
 *     which the Ask Giddy panel imports).
 * Each copied page gets, at the top of its <head>: Capacitor's runtime, native/platform.js (this platform and its row, written here),
 * native/secure-kv.js, the app's one points session (servers.js, liquidity/points/session.js, native/points-session.js),
 * native/shop-native.js, native/blinko-handoff.js (and its .css), native/sign-in-return.js and native/card-tab.js (shop.html also native/intro-video.js, right after platform.js, where the row has introVideo), the header tools' tag (Wallet, then Cart, at the right of every header; Cart alone
 * where the row has no wallet), the page turn (liquidity/page-turn.css, liquidity/loading.css, a first-frame hold until #lq-page-end),
 * the Demo mode tab's style sheet, and where the row turns the side panel on, its meta tags, style sheet,
 * email sign-in (liquidity/account/sign-in.js), the Pulse checks (liquidity/pulse.js), native/app-panel.js and
 * liquidity/side-panel/giddys-panel.js (plus blog/latest.json for its Read list). In every page's <body>: the wallet chip
 * (liquidity/wallet/wallet-status.js) and liquidity/header-tools.js right after the header, the Demo mode tab (liquidity/demo-tab.js)
 * right after the lower nav, and native/page-end.js and the #lq-page-end mark at the end. points.html also gets the shop page's own header (menu button, no shop Cart button),
 * menu and lower nav (Points lit), so its outline is the site's. No page carries the website's footer in the app (SITE_FOOTER).
 * blinko.html gets the same outline (Giddy's Blinko in the header) and, in its blinko: places, the website Blinko page's own styles and
 * the sections named in BLINKO_SECTIONS, taken from dist/blinko.html at every build.
 * shop.html and points.html get class="has-wallpaper" on <body>: the wallet's wallpaper, on phones only (the website's shop page keeps its plain background).
 * The website's files are not changed. Writes www/app-build.txt with the app version and platform.
 */
const fs = require('fs');
const path = require('path');
const FEATURES = require('./native/features.js');
const VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));   // { code, name }: also in the side panel's footer

const arg = (name) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : null; };
const platform = arg('--platform');
if (!FEATURES[platform]) throw new Error(`say which app to build: node build-www.js --platform ${Object.keys(FEATURES).join('|')}`);
const features = FEATURES[platform];

const repo = path.join(__dirname, '..', '..', '..');
const dist = process.env.SHOP_SITE_DIST ? path.resolve(process.env.SHOP_SITE_DIST) : path.join(repo, 'dist');
const out = process.env.SHOP_WWW_OUT ? path.resolve(process.env.SHOP_WWW_OUT) : path.join(__dirname, 'www');
if (!fs.existsSync(path.join(dist, 'shop.html'))) throw new Error(`missing ${dist}/shop.html: build the site first (npm ci && npm run build at the repository root)`);

const PAGES = ['shop.html']
  .concat(features.wallet ? ['wallet.html', 'callback.html'] : [])
  .concat(features.redeem ? ['redeem.html'] : []);
const FOLDERS = ['liquidity', 'brands/ofidcrypt', 'stores/giddys', 'assets/js', 'assets/css', 'assets/webfonts', 'assets/icons']
  .concat(features.testShop ? ['stores/giddys-test'] : []);
const LEAVE_OUT = features.wallet ? [] : ['assets/js/wallet/sign-in'];   // the Privy sign-in bundle
// The opening video's files (native/intro-video.js): the video and its first frame as a still that shows at once while it loads.
const INTRO_MEDIA = ['media/giddys-shop-intro.mp4', 'media/giddys-shop-intro.webp'];
const NATIVE = ['secure-kv.js', 'points-session.js', 'shop-native.js', 'blinko-handoff.js', 'blinko-handoff.css', 'sign-in-return.js', 'card-tab.js', 'points.js', 'points.css', 'page-end.js'].concat(features.sidePanel ? ['app-panel.js'] : []).concat(features.dailyWheel ? ['daily-wheel.js'] : [])
  .concat(features.introVideo ? ['intro-video.js'].concat(INTRO_MEDIA) : [])   // the opening video when the app opens
  .concat(features.bell ? ['notices-app.js'] : [])   // what the bell lists (liquidity/notify/)
  .concat(features.appLock ? ['app-lock.js'] : []);   // fingerprint or face confirm (Settings switch)

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
let files = 0, bytes = 0;
const copied = new Set();
const copyFile = (from, rel) => {
  if (copied.has(rel)) return;
  const to = path.join(out, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  copied.add(rel); files++; bytes += fs.statSync(from).size;
};
const copyTree = (rel) => {
  if (LEAVE_OUT.some(l => rel === l || rel.startsWith(l + '/'))) return;
  const from = path.join(dist, rel);
  if (!fs.existsSync(from)) return;
  if (fs.statSync(from).isDirectory()) fs.readdirSync(from).forEach(n => copyTree(rel + '/' + n));
  else copyFile(from, rel);
};

PAGES.forEach(p => copyFile(path.join(dist, p), p));
FOLDERS.forEach(copyTree);
// The side panel's Read list (blog/latest.json, made by the blog build): the newest posts as of this app build. Pictures load from
// the blog's own addresses, so only the list itself is carried.
if (features.sidePanel && fs.existsSync(path.join(dist, 'blog', 'latest.json'))) copyFile(path.join(dist, 'blog', 'latest.json'), 'blog/latest.json');
// Vite's bundles: the files straight inside dist/assets (wallet-1a2b.js and the like), not its folders.
const viteDir = path.join(dist, 'assets');
if (fs.existsSync(viteDir)) fs.readdirSync(viteDir).filter(n => fs.statSync(path.join(viteDir, n)).isFile()).forEach(n => copyFile(path.join(viteDir, n), 'assets/' + n));

// Files the copied pages, style sheets and scripts name by a local path that the folders above didn't bring: images from
// src, href and url(), and modules from import, import() and new URL(..., import.meta.url) (the Ask Giddy panel loads Blinko's
// chat core this way). Each file brought in is read in turn, so a module's own imports come along too.
const LOCAL = /(?:src|href)\s*=\s*"([^"#?:]+)[^"]*"|url\(\s*['"]?([^'")#?:]+)[^)]*\)/g;
const MODULE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|new URL\(\s*)["'](\.{0,2}\/[^"'?#]+)["']/g;
const pullIn = (rel) => {
  const text = fs.readFileSync(path.join(out, rel), 'utf8');
  const refs = /\.js$/.test(rel) ? [...text.matchAll(MODULE)].map(m => m[1]) : [...text.matchAll(LOCAL)].map(m => m[1] || m[2]);
  for (const ref of refs) {
    if (!ref || ref.startsWith('//') || ref.startsWith('data')) continue;
    const target = path.posix.normalize(ref.startsWith('/') ? ref.slice(1) : path.posix.join(path.posix.dirname(rel), ref));
    if (target.startsWith('..') || copied.has(target) || LEAVE_OUT.some(l => target.startsWith(l))) continue;
    const from = path.join(dist, target);
    if (!fs.existsSync(from) || !fs.statSync(from).isFile()) continue;
    copyFile(from, target);
    if (/\.(html|css|js)$/.test(target)) pullIn(target);
  }
};
[...copied].filter(r => /\.(html|css|js)$/.test(r)).forEach(pullIn);

// The app's own files.
const nativeOut = path.join(out, 'native');
fs.mkdirSync(nativeOut, { recursive: true });
const capRuntime = path.join(__dirname, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
// SHOP_NO_CAP_RUNTIME=1 is only for the tests on a machine without packages; a real app build always needs it.
if (fs.existsSync(capRuntime)) copyFile(capRuntime, 'native/capacitor.js');
else if (process.env.SHOP_NO_CAP_RUNTIME !== '1') throw new Error('missing node_modules/@capacitor/core: run npm ci in this folder first');
NATIVE.forEach(n => copyFile(path.join(__dirname, 'native', n), 'native/' + n));
fs.writeFileSync(path.join(nativeOut, 'platform.js'),
  `// Written by build-www.js from native/features.js for the ${platform} app. Do not edit.\n` +
  `window.GiddysShopApp = Object.freeze({ platform: ${JSON.stringify(platform)}, version: ${JSON.stringify(VERSION.name || '')}, features: Object.freeze(${JSON.stringify(features)}) });\n`);

// The app's scripts go first in every page's <head>, before the page's own scripts.
const APP_TAGS = [
  '<meta name="liquidity-board" content="/points.html">',
  '<meta name="liquidity-header" content="account">',   // no menu: the header's account button takes its place (liquidity/core.js)   // the account spot and Leaderboard link open the Points tab, not the website (liquidity/core.js)
  '<script src="/native/capacitor.js"></script>',
  '<script src="/native/platform.js"></script>',
  '<script src="/native/secure-kv.js"></script>',
].concat(features.appLock ? [
  // Fingerprint or face confirm: early in the head, so the wallet stays hidden until it passes (liquidity/app-lock/gate.js asks it)
  '<script src="/native/app-lock.js"></script>',
] : []).concat([
  // The app's one points session, shared by the Points tab and the side panel (liquidity/points/session.js, native/points-session.js)
  '<script src="/assets/js/site/servers.js"></script>',
  '<script src="/liquidity/points/session.js"></script>',
  '<script src="/native/points-session.js"></script>',
  '<script src="/native/shop-native.js"></script>',
  // How the app opens Giddy's Blinko: the Blinko app when it is on the phone (asked once), signed in to the shop's account (Dec 29)
  '<link rel="stylesheet" href="/native/blinko-handoff.css">',
  '<script src="/native/blinko-handoff.js"></script>',
  '<script src="/native/sign-in-return.js"></script>',   // Android: Google sign-in comes back to the app (before the Privy plug-in loads)
  '<script src="/native/card-tab.js"></script>',         // Android: the card step pays in a browser tab (Google Pay won't run in the web view)
  // Wallet then Cart at the right of every tab's header (Madden, Dec 27); no wallet where this platform has none. The scripts are
  // at the page's end (END_TAGS below). liquidity/header-tools.js
  `<meta name="liquidity-header-tools" content="${(features.wallet ? 'wallet cart' : 'cart') + (features.bell ? ' bell' : '')}" data-wallet="https://wallet.giddys.ca/" data-cart="https://shop.giddys.ca/#cart" data-cart-store="giddys">`,
  // Smooth page turns (Madden, Dec 27): the browser's own page-to-page transition with the shared reveal (liquidity/page-turn.css,
  // liquidity/loading.css), and the first frame held until the page's end is read, so it shows the whole page at once.
  '<link rel="expect" href="#lq-page-end" blocking="render">',
  '<link rel="stylesheet" href="/liquidity/loading.css">',
  '<link rel="stylesheet" href="/liquidity/page-turn.css">',
]).concat(features.dailyWheel ? [
  // The daily spin reminder (Dec 31): the sheet's "Don't remind me" box and the Spin reminder switch in Settings (native/app-panel.js)
  '<script src="/liquidity/wheel/daily-remind.js"></script>',
] : []).concat(features.bell ? [
  // The bell (liquidity/notify/): header-tools.js draws it, notices.js opens its list, notices-app.js says what's on it
  '<link rel="stylesheet" href="/liquidity/notify/notices.css">',
  '<script src="/native/notices-app.js"></script>',
  '<script type="module" src="/liquidity/notify/notices.js"></script>',
] : []).concat(features.wallet ? [
  '<link rel="stylesheet" href="/liquidity/demo-tab.css">',   // the Demo mode tab above the lower nav (liquidity/demo-tab.js)
] : []).concat(features.sidePanel ? [
  // Side panel: the account picture opens it (liquidity/core.js section 5). app-panel.js tells it about the app, then the panel loads.
  '<meta name="liquidity-side-panel" content="on">',
  '<meta name="liquidity-blog-feed" content="/blog/latest.json">',                    // the Read list as of this build, for when the live one can't load
  '<meta name="liquidity-blog-live" content="https://blog.ofidcrypt.com/latest.json">',  // the live Read list (open to the app: functions/_middleware.js isOpenFeed)
  '<link rel="stylesheet" href="/liquidity/share.css">',   // the blog's Share button, on Settings' account card
  '<link rel="stylesheet" href="/liquidity/side-panel/side-panel.css">',
  '<script src="/liquidity/account/sign-in.js"></script>',   // email sign-in (the account service), as Giddy's Blinko and the Leaderboard page
  '<script src="/liquidity/pulse.js"></script>',             // the Pulse box's checks, at the bottom of Settings
  '<script src="/native/app-panel.js"></script>',
  '<script type="module" src="/liquidity/side-panel/giddys-panel.js"></script>',
] : []);
// The website's footer stays on the website: phone apps don't carry one (the lower nav does that job), so every app page's copy
// leaves it out here, in one place. Privacy, contact and account deletion are in the app's menu instead (native/shop-native.js).
const SITE_FOOTER = /\s*<footer class="footer site-footer"[\s\S]*?<\/footer>/g;
// The app's scripts in the page's <body>, each right after what it draws on, so it is there as soon as that part shows: the wallet
// chip and the header tools after the header (Wallet then Cart in its .tools; core.js, later, puts the account spot last by CSS
// order), the Demo mode tab after the lower nav, and at the very end native/page-end.js (the lower nav's buttons) and the mark the
// first frame waits for (#lq-page-end).
const AFTER_HEADER = [].concat(
  features.wallet ? ['<script src="/liquidity/wallet/wallet-status.js"></script>'] : [],
  ['<script src="/liquidity/header-tools.js"></script>'],
);
const AFTER_TABS = (html) => (features.wallet && !html.includes('/liquidity/demo-tab.js') ? ['<script src="/liquidity/demo-tab.js"></script>'] : []);   // wallet.html has its own
// The once-a-day wheel (native/daily-wheel.js) on the shop page only; it loads its own parts when it opens.
const END_TAGS = ['<script src="/native/page-end.js"></script>'].concat(features.dailyWheel ? ['<script src="/native/daily-wheel.js"></script>'] : []).concat(['<i id="lq-page-end" hidden></i>']);
// Puts tags right after the first match; a page without that part gets them at its end, before page-end.js
const after = (html, re, tags, late) => {
  const m = tags.length ? re.exec(html) : null;
  if (!m) { late.push(...tags); return html; }
  const at = m.index + m[0].length;
  return html.slice(0, at) + '\n  ' + tags.join('\n  ') + html.slice(at);
};
const addAppTags = (html, name) => {
  html = html.replace(SITE_FOOTER, '');
  const head = html.match(/<head[^>]*>/i);
  if (!head) throw new Error(`${name} has no <head>: update mobile/build-www.js`);
  // A style sheet the page already links (points.html: loading.css; wallet.html: demo-tab.css) isn't linked twice
  const tags = APP_TAGS.filter((t) => { const m = t.match(/^<link rel="stylesheet" href="([^"]+)">$/); return !m || !html.includes(m[1]); });
  // The opening (native/intro-video.js) on the shop page only, the app's first page. It goes right after the page's viewport tag,
  // so its layer is sized to the phone from its first frame (before that tag the browser lays pages out 980 px wide), and after
  // platform.js, which it reads. A page without a viewport tag gets it right after platform.js.
  const INTRO_TAG = '<script src="/native/intro-video.js"></script>';
  const viewport = html.match(/<meta name="viewport"[^>]*>/i);
  if (name === 'shop.html' && features.introVideo && viewport) html = html.replace(viewport[0], `${viewport[0]}\n  ${INTRO_TAG}`);
  else if (name === 'shop.html' && features.introVideo) tags.splice(tags.indexOf('<script src="/native/platform.js"></script>') + 1, 0, INTRO_TAG);
  html = html.replace(head[0], `${head[0]}\n  ${tags.join('\n  ')}`);
  const late = [];
  html = after(html, /<header class="header"[\s\S]*?<\/header>/, AFTER_HEADER, late);
  html = after(html, /<nav class="tabs"[\s\S]*?<\/nav>/, AFTER_TABS(html), late);
  const end = html.lastIndexOf('</body>');
  const ends = `  ${late.concat(END_TAGS).join('\n  ')}\n`;
  return end < 0 ? html + '\n' + ends : html.slice(0, end) + ends + html.slice(end);
};
// The app's pages that carry the wallet's wallpaper on phones (liquidity/core.css shows it only under body.has-wallpaper).
const WALLPAPER = ['shop.html', 'points.html'];
const addWallpaper = (html, name) => {
  if (!WALLPAPER.includes(name)) return html;
  const body = html.match(/<body[^>]*>/i);
  if (!body) throw new Error(`${name} has no <body>: update mobile/build-www.js`);
  if (/class="[^"]*\bhas-wallpaper\b/.test(body[0])) return html;
  const tag = /\sclass="/.test(body[0]) ? body[0].replace(/\sclass="/, ' class="has-wallpaper ') : body[0].replace(/>$/, ' class="has-wallpaper">');
  return html.replace(body[0], tag);
};
PAGES.forEach((p) => fs.writeFileSync(path.join(out, p), addWallpaper(addAppTags(fs.readFileSync(path.join(out, p), 'utf8'), p), p)));

// points.html: the shop page's own header, menu and lower nav, so the Points page's outline is the site's (no footer in the app).
// The header keeps the menu button but not the shop's Cart button (its cart sheet is on the shop page only; the app's header tools
// put a Cart link to the shop in its place), its brand reads Giddy's Points, and nothing is
// marked as the page you are on: in the app, native/shop-native.js turns the Cash Wheel tab into Points (the trophy) and lights it.
const shopHtml = fs.readFileSync(path.join(dist, 'shop.html'), 'utf8');
const SHOP_PARTS = {
  header: /<header class="header"[\s\S]*?<\/header>/,
  menu: /<nav class="sheet"[\s\S]*?<\/nav>/,
  tabs: /<nav class="tabs"[\s\S]*?<\/nav>/,
};
const shopPart = (name) => {
  const m = shopHtml.match(SHOP_PARTS[name]);
  if (!m) throw new Error(`could not find the ${name} in shop.html: update mobile/build-www.js`);
  return m[0].replace(/\s+aria-current="page"/g, '');
};
const pointsParts = {
  header: shopPart('header')
    .replace(/<button class="cartbtn[^"]*"[\s\S]*?<\/button>\s*/, '')   // its sheet is on the shop page only; liquidity/header-tools.js links there
    .replace(/<a class="brand" href="[^"]*" aria-label="[^"]*">([\s\S]*?<img[^>]*>)\s*[^<]*<\/a>/, '<a class="brand" href="/points.html" aria-label="Giddy\'s Points">$1\n        Giddy\'s Points\n      </a>'),
  menu: shopPart('menu'),
};
let points = fs.readFileSync(path.join(__dirname, 'native', 'points.html'), 'utf8');
for (const [name, html] of Object.entries(pointsParts)) {
  if (!points.includes(`<!-- shop:${name} -->`)) throw new Error(`native/points.html has no <!-- shop:${name} --> place: update it or mobile/build-www.js`);
  points = points.replace(`<!-- shop:${name} -->`, html);
}
points = points.replace('</body>', `  ${shopPart('tabs')}\n</body>`);
fs.writeFileSync(path.join(out, 'points.html'), addWallpaper(addAppTags(points, 'points.html'), 'points.html'));

// blinko.html: the Blinko tab (Madden, Dec 27). The lower nav opens it, and only its pinned Play Blinko button starts the game.
// Its sections come from the website's own Blinko page (giddys.ca/blinko) at every build, so the tab always shows what the site
// shows. BLINKO_SECTIONS lists them, by id, in the order they appear here: the Series 1 emote cards (Coming soon, with the
// silver pack) on top (Madden, Dec 28), then the cards, then how to play.
const BLINKO_SECTIONS = ['emotes', 'cards', 'how'];
const blinkoHtml = fs.readFileSync(path.join(dist, 'blinko.html'), 'utf8');
const blinkoSection = (id) => {
  const m = blinkoHtml.match(new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?<\\/section>`));
  if (!m) throw new Error(`could not find the ${id} section in blinko.html: update BLINKO_SECTIONS in mobile/build-www.js`);
  return m[0];
};
const blinkoStyles = (blinkoHtml.match(/<head[\s\S]*?<\/head>/i)[0].match(/<style>[\s\S]*?<\/style>/) || [''])[0];
const blinkoParts = {
  'shop:header': pointsParts.header.replace(/(<a class="brand" href=")[^"]*(" aria-label=")[^"]*(">[\s\S]*?<img[^>]*>)\s*Giddy's Points/, "$1/blinko.html$2Giddy's Blinko$3\n        Giddy's Blinko"),
  'shop:menu': pointsParts.menu,
  'blinko:styles': blinkoStyles,
  'blinko:sections': BLINKO_SECTIONS.map(blinkoSection).join('\n'),
};
let blinko = fs.readFileSync(path.join(__dirname, 'native', 'blinko.html'), 'utf8');
for (const [place, html] of Object.entries(blinkoParts)) {
  if (!blinko.includes(`<!-- ${place} -->`)) throw new Error(`native/blinko.html has no <!-- ${place} --> place: update it or mobile/build-www.js`);
  blinko = blinko.replace(`<!-- ${place} -->`, () => html);
}
blinko = blinko.replace('</body>', () => `  ${shopPart('tabs')}\n</body>`);
fs.writeFileSync(path.join(out, 'blinko.html'), addAppTags(blinko, 'blinko.html'));
copied.add('blinko.html');   // this page, not the website's blinko.html, which its own links name
pullIn('blinko.html');       // the sections' pictures (cards, how to play) come along
// The app opens on the shop page.
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Giddy\'s Shop</title><script>location.replace("/shop.html")</script>\n');

fs.writeFileSync(path.join(out, 'app-build.txt'), `Giddy's Shop ${VERSION.name} (${VERSION.code}) for ${platform}\n`);
console.log(`mobile/www ready for ${platform}: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, pages ${PAGES.concat('points.html', 'blinko.html').join(', ')}`);
