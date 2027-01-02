'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { GB } = require('./helpers');

const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('the offline worker is valid and its saved copy is named after the current build (bump it with GB.BUILD)', () => {
  assert.doesNotThrow(() => new vm.Script(sw));
  const m = sw.match(/const CACHE = '([^']+)'/);
  assert.ok(m, 'CACHE constant');
  GB.CONFIG; // sim build exposes the config
  const cfg = fs.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8');
  const build = cfg.match(/GB\.BUILD = (\d+)/)[1];
  assert.equal(m[1], `giddys-blinko-build-${build}`);
});

test('the page registers the worker only on the standalone page over http(s)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(main, /serviceWorker/);
  assert.match(main, /\^https\?:\$/);
  assert.match(main, /register\('sw\.js'\)/);
});

// ---- update check (build 40) ----
const fs2 = require('fs');
require(path.join('..', 'src', 'core', 'update.js'));

test('the update check reads the build number out of config.js', () => {
  assert.equal(GB.UpdateCheck.parseBuild("  GB.BUILD = 41;   // counts up"), 41);
  assert.equal(GB.UpdateCheck.parseBuild('nothing here'), null);
  assert.equal(GB.UpdateCheck.parseBuild(fs2.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8')), +fs2.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8').match(/GB\.BUILD = (\d+)/)[1]);
});

test('a newer build shows the banner once, never during a round, and an equal or older one shows nothing', async () => {
  const run = async (remote, busy) => {
    const shown = []; let isBusy = busy;
    const w = GB.UpdateCheck.watch({ running: 40, everyMs: 1e9, fetch: async url => { assert.match(url, /src\/config\.js\?ping=/); return { ok: true, text: async () => `GB.BUILD = ${remote};` }; },
      isBusy: () => isBusy, show: l => { shown.push(l); return { remove() {} }; }, listen: () => () => {}, setTimer: () => 1, clearTimer: () => {} });
    await w.check();
    return { shown, w, setBusy: v => { isBusy = v; } };
  };
  assert.deepEqual((await run(40, false)).shown, []);
  assert.deepEqual((await run(39, false)).shown, []);
  assert.deepEqual((await run(41, false)).shown, [41]);
  const r = await run(41, true);
  assert.deepEqual(r.shown, [], 'not while a round is being played');
  r.setBusy(false); await r.w.check();
  assert.deepEqual(r.shown, [41], 'shown at the next check after the round');
  await r.w.check();
  assert.deepEqual(r.shown, [41], 'only once');
});

test('the update check survives a failed fetch', async () => {
  const shown = [];
  const w = GB.UpdateCheck.watch({ running: 40, fetch: async () => { throw new Error('offline'); }, show: l => shown.push(l), listen: () => () => {}, setTimer: () => 1, clearTimer: () => {} });
  assert.equal(await w.check(), null);
  assert.deepEqual(shown, []);
});

// ---- the worker never mixes builds on one page (the cause of the stuck loading screen after an update) ----
function runWorker({ saved = {}, network }) {
  const vm = require('node:vm');
  const handlers = {};
  const store = new Map(Object.entries(saved));
  const cache = { match: async req => store.get(typeof req === 'string' ? req : req.url) || undefined, put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res); } };
  const fetches = [];
  const ctx = {
    self: { location: new URL('https://x.test/apps/giddys-blinko/sw.js'), addEventListener: (n, f) => { handlers[n] = f; }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: (req, init) => { fetches.push({ url: typeof req === 'string' ? req : req.url, init }); return network(typeof req === 'string' ? req : req.url, init); },
    URL, setTimeout, clearTimeout, Promise, Map, Object,
  };
  vm.createContext(ctx); vm.runInContext(sw.replace(/\bconst CACHE\b/, 'var CACHE').replace(/'use strict';/, ''), ctx);
  const ask = (url, o) => new Promise((resolve, reject) => {
    const event = Object.assign({ request: { url, method: 'GET', mode: o.mode || 'no-cors' }, respondWith: p => p.then(resolve, reject) }, o.ids);
    handlers.fetch(event);
  });
  return { ask, fetches, store };
}
const ok = body => ({ ok: true, type: 'basic', body, clone() { return this; } });

test('worker: every network read revalidates with the server (the host\'s 10-minute cache must not serve an old file)', async () => {
  const w = runWorker({ network: async url => ok('new ' + url) });
  const res = await w.ask('https://x.test/apps/giddys-blinko/src/config.js', { ids: { clientId: 'a' } });
  assert.equal(res.body, 'new https://x.test/apps/giddys-blinko/src/config.js');
  assert.equal(w.fetches[0].init.cache, 'no-cache');
});

test('worker: a page that opened from the network never gets an old saved file for one of its scripts, even on a slow signal', async () => {
  const url = 'https://x.test/apps/giddys-blinko/', file = url + 'src/host.js';
  const w = runWorker({ saved: { [url]: ok('old page'), [file]: ok('OLD host.js') }, network: async u => { if (u === file) await new Promise(r => setTimeout(r, 300)); return ok('new ' + u.slice(-10)); } });
  const page = await w.ask(url, { mode: 'navigate', ids: { resultingClientId: 'tab1' } });
  assert.match(page.body, /^new/);
  const script = await w.ask(file, { ids: { clientId: 'tab1' } });
  assert.match(script.body, /^new/, 'the script comes from the network with the new page');
});

test('worker: a page that opened from the saved copy keeps getting its files from the saved copy, and offline still works', async () => {
  const url = 'https://x.test/apps/giddys-blinko/', file = url + 'src/host.js';
  const w = runWorker({ saved: { [url]: ok('old page'), [file]: ok('OLD host.js') }, network: async () => { throw new Error('offline'); } });
  const page = await w.ask(url, { mode: 'navigate', ids: { resultingClientId: 'tab2' } });
  assert.equal(page.body, 'old page');
  const script = await w.ask(file, { ids: { clientId: 'tab2' } });
  assert.equal(script.body, 'OLD host.js');
});

// Jan 2 2027 (Tokin, "Do all four" privacy changes): the splash font comes from the game's own files, never from Google, and every file is
// on the offline keep list
test('the Jost font is served from the game itself, with its licence, and kept for offline', () => {
  const root = path.join(__dirname, '..');
  const code = ['src/view/splash.js', 'src/view/loadError.js', 'src/main.js', 'index.html'].map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  assert.doesNotMatch(code, /fonts\.(googleapis|gstatic)\.com/, 'no Google Fonts request');
  require('../src/view/splash.js');
  const files = GB.Splash.fontFiles;
  assert.deepEqual(files, ['assets/fonts/jost.css', 'assets/fonts/jost-latin-400-normal.woff2', 'assets/fonts/jost-latin-500-normal.woff2', 'assets/fonts/jost-latin-700-normal.woff2']);
  files.forEach(f => assert.ok(fs.existsSync(path.join(root, f)), f));
  const css = fs.readFileSync(path.join(root, 'assets/fonts/jost.css'), 'utf8');
  [400, 500, 700].forEach(w => assert.match(css, new RegExp(`font-weight: ${w};[\\s\\S]*?jost-latin-${w}-normal\\.woff2`)));
  assert.match(css, /font-display: swap/);
  assert.match(fs.readFileSync(path.join(root, 'assets/fonts/OFL.txt'), 'utf8'), /SIL Open Font License/);
  assert.match(fs.readFileSync(path.join(root, 'src/main.js'), 'utf8'), /Splash\.fontFiles/);
});
