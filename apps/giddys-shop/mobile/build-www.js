'use strict';
/**
 * Copies the Giddy's Shop pages into mobile/www, which Capacitor puts inside the iOS or Android app.
 * Run from this folder: node build-www.js --platform android|ios   (npm run sync:android / sync:ios run it, then cap sync)
 *
 * Source: the built website in the repository's dist/ (root: npm ci && npm run build), because wallet.html is bundled by Vite.
 * SHOP_SITE_DIST points somewhere else (the tests use it).
 *
 * What goes in, from native/features.js's row for the platform:
 *   - Pages: shop.html (also the app's first page), points.html (native/, the app's Points tab), and only where the row turns them on,
 *     wallet.html + callback.html (wallet), redeem.html (redeem) and test-shop.html (testShop: shop.html's own page with the test
 *     store, stores/giddys-test/store.json, in place of the shop's). A page that is off is not in the copy at all.
 *   - Folders the pages use: liquidity/, brands/ofidcrypt/, stores/giddys/, assets/js/, assets/css/, assets/webfonts/, assets/icons/,
 *     and Vite's bundles at the top of dist/assets/. The Privy sign-in bundle only when the wallet is on.
 *   - Any other file a copied page, style sheet or script names by a local path (images, and modules such as Blinko's chat core,
 *     which the Ask Giddy panel imports).
 * Each copied page gets, at the top of its <head>: Capacitor's runtime, native/platform.js (this platform and its row, written here),
 * native/secure-kv.js, native/shop-native.js and native/sign-in-return.js. points.html also gets the shop page's own lower nav, so the bar is the site's.
 * The website's files are not changed. Writes www/app-build.txt with the app version and platform.
 */
const fs = require('fs');
const path = require('path');
const FEATURES = require('./native/features.js');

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
const NATIVE = ['secure-kv.js', 'shop-native.js', 'sign-in-return.js', 'points.js'];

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
  `window.GiddysShopApp = Object.freeze({ platform: ${JSON.stringify(platform)}, features: Object.freeze(${JSON.stringify(features)}) });\n`);

// The app's scripts go first in every page's <head>, before the page's own scripts.
const APP_TAGS = [
  '<script src="/native/capacitor.js"></script>',
  '<script src="/native/platform.js"></script>',
  '<script src="/native/secure-kv.js"></script>',
  '<script src="/native/shop-native.js"></script>',
  '<script src="/native/sign-in-return.js"></script>',   // Android: Google sign-in comes back to the app (before the Privy plug-in loads)
].join('\n  ');
const addAppTags = (html, name) => {
  const head = html.match(/<head[^>]*>/i);
  if (!head) throw new Error(`${name} has no <head>: update mobile/build-www.js`);
  return html.replace(head[0], `${head[0]}\n  ${APP_TAGS}`);
};
PAGES.forEach((p) => fs.writeFileSync(path.join(out, p), addAppTags(fs.readFileSync(path.join(out, p), 'utf8'), p)));

// points.html: the shop page's own lower nav, so the app's bar is the site's bar.
const shopHtml = fs.readFileSync(path.join(dist, 'shop.html'), 'utf8');
const nav = shopHtml.match(/<nav class="tabs"[\s\S]*?<\/nav>/);
if (!nav) throw new Error('could not find the lower nav (<nav class="tabs">) in shop.html: update mobile/build-www.js');
const points = fs.readFileSync(path.join(__dirname, 'native', 'points.html'), 'utf8').replace('</body>', `  ${nav[0]}\n</body>`);
fs.writeFileSync(path.join(out, 'points.html'), addAppTags(points, 'points.html'));
// test-shop.html: the shop page itself, reading the test store's data (the test shop: no real money). One page, two stores.
if (features.testShop) {
  const SHOP_STORE = 'data-store="stores/giddys/store.json"';
  if (!shopHtml.includes(SHOP_STORE)) throw new Error(`could not find ${SHOP_STORE} in shop.html: update mobile/build-www.js`);
  const test = shopHtml.replace(SHOP_STORE, 'data-store="stores/giddys-test/store.json"')
    .replace(/<title>[^<]*<\/title>/i, '<title>Giddy\'s Test Shop (no real money)</title>');
  fs.writeFileSync(path.join(out, 'test-shop.html'), addAppTags(test, 'test-shop.html'));
}
// The app opens on the shop page.
fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Giddy\'s Shop</title><script>location.replace("/shop.html")</script>\n');

const version = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'app-build.txt'), `Giddy's Shop ${version.name} (${version.code}) for ${platform}\n`);
console.log(`mobile/www ready for ${platform}: ${files} files, ${(bytes / 1048576).toFixed(1)} MB, pages ${PAGES.concat('points.html', features.testShop ? ['test-shop.html'] : []).join(', ')}`);
