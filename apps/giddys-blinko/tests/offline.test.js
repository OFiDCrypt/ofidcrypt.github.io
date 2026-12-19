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
