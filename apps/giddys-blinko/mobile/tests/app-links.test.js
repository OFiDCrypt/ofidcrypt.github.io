'use strict';
// Android App Link hand-offs (native/app-links.js): a https://blinko.giddys.ca/ link that the phone opens in the app brings Trip Sheet's
// #signin= code or #link= token to the game, the same as the website reads them from its own address (src/core/linkHash.js).
// Runs with the game's own tests and needs no packages: Capacitor and its App plugin are faked here.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const mobile = path.join(__dirname, '..');
const game = path.join(mobile, '..');
const read = f => fs.readFileSync(f, 'utf8');
const CODE = 'AB12CD', TOKEN = 'lt_' + 'A'.repeat(43);

function load(launchUrl) {
  const listeners = {}, offered = [];
  const win = {
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {}, state: null },
    Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
    capacitorExports: { registerPlugin: name => (name === 'App' ? {
      getLaunchUrl: () => Promise.resolve(launchUrl ? { url: launchUrl } : undefined),
      addListener: (ev, fn) => { listeners[ev] = fn; return Promise.resolve({ remove() {} }); },
    } : null) },
  };
  win.window = win; win.globalThis = win;
  const ctx = vm.createContext(Object.assign(win, { URL, Promise, Set, decodeURIComponent }));
  vm.runInContext(read(path.join(game, 'src', 'core', 'linkHash.js')), ctx);
  const LH = ctx.GBlinko.LinkHash;
  LH.onSignIn((c, sent) => offered.push(sent && (sent.from || sent.acct) ? ['signin', c, sent.from, sent.acct] : ['signin', c]));
  LH.onToken(t => offered.push(['link', t]));
  vm.runInContext(read(path.join(mobile, 'native', 'app-links.js')), ctx);
  return { ctx, offered, open: url => listeners.appUrlOpen({ url }) };
}
const tick = () => new Promise(r => setTimeout(r, 5));

test('the address that started the app hands its sign-in code to the game, once', async () => {
  const a = load('https://blinko.giddys.ca/#signin=' + CODE);
  await tick(); a.open('https://blinko.giddys.ca/#signin=' + CODE); await tick();
  assert.deepEqual(a.offered, [['signin', CODE]]);
});

test('Giddy\'s Shop\'s Play Blinko: the code comes with who sent it and its account; broken hints are dropped', async () => {
  const a = load(null);
  a.open('https://blinko.giddys.ca/#signin=' + CODE + '&from=giddys-shop&acct=pl_42'); await tick();
  a.open('https://blinko.giddys.ca/#signin=ZZ99ZZ&from=Not%20An%20App&acct=%3Cx%3E'); await tick();
  assert.deepEqual(a.offered, [['signin', CODE, 'giddys-shop', 'pl_42'], ['signin', 'ZZ99ZZ']]);
});

test('a link opened while the app runs hands over its link token', async () => {
  const a = load(null);
  a.open('https://blinko.giddys.ca/#link=' + TOKEN); await tick();
  assert.deepEqual(a.offered, [['link', TOKEN]]);
});

test('other sites, plain http, bad codes and plain links hand over nothing', async () => {
  const a = load(null);
  ['https://evil.example/#signin=' + CODE, 'http://blinko.giddys.ca/#signin=' + CODE, 'https://blinko.giddys.ca.evil.example/#signin=' + CODE,
    'https://blinko.giddys.ca/#signin=ab12', 'https://blinko.giddys.ca/', 'not a url'].forEach(u => a.open(u));
  await tick();
  assert.deepEqual(a.offered, []);
});

test('the app build loads app-links.js, the manifest asks Android to verify blinko.giddys.ca, and the site file names the app', () => {
  const build = read(path.join(mobile, 'build-www.js'));
  assert.match(build, /'app-links\.js'/);
  assert.match(build, /native\/app-links\.js/);
  const manifest = read(path.join(mobile, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'));
  assert.match(manifest, /android:autoVerify="true"[\s\S]*android:scheme="https" android:host="blinko\.giddys\.ca"/);
  const links = JSON.parse(read(path.join(game, '.well-known', 'assetlinks.json')));
  assert.equal(links[0].target.package_name, JSON.parse(read(path.join(mobile, 'capacitor.config.json'))).appId);
  assert.deepEqual(links[0].relation, ['delegate_permission/common.handle_all_urls']);
});
