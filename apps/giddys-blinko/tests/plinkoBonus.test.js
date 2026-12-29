'use strict';
// Plinko bonus round in the game (build 119; Tokin, Dec 28: "add it and have it come up initially as a chance 1 in 39 between every game
// played"). A plug-in behind a switch that starts off; the roll and the Plinko round's seed both come from the game's round seed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
['src/config.js', 'src/plinkoBonus.js'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;

test('it is on at launch at 1 in 39 (his "on at launch"), and switched off no game gets a bonus round', () => {
  assert.deepEqual(GB.CONFIG.plinkoBonus, { enabled: true, oneIn: 39, app: false });
  const keep = GB.CONFIG.plinkoBonus;
  try { GB.CONFIG.plinkoBonus = { enabled: false, oneIn: 39 }; for (let s = 0; s < 2000; s++) assert.equal(GB.PlinkoBonus.roll(s), false); }
  finally { GB.CONFIG.plinkoBonus = keep; }
});

test('switched on, about 1 game in 39 gets it, and the same round seed always gives the same answer', () => {
  const keep = GB.CONFIG.plinkoBonus;
  try {
    GB.CONFIG.plinkoBonus = { enabled: true, oneIn: 39 };
    let hits = 0; const n = 39000;
    for (let s = 1; s <= n; s++) if (GB.PlinkoBonus.roll(s * 2654435761 >>> 0)) hits++;
    assert.ok(Math.abs(hits / n - 1 / 39) < 0.004, `rate ${(hits / n).toFixed(4)}`);
    for (let s = 1; s < 200; s++) assert.equal(GB.PlinkoBonus.roll(s), GB.PlinkoBonus.roll(s));
    GB.CONFIG.plinkoBonus = { enabled: true, oneIn: 1 };
    assert.equal(GB.PlinkoBonus.roll(12345), true, 'oneIn 1 = every game (for testing)');
    assert.equal(GB.PlinkoBonus.roll(undefined), false, 'no round seed, no bonus');
  } finally { GB.CONFIG.plinkoBonus = keep; }
  assert.equal(GB.PlinkoBonus.bonusSeed(777), GB.PlinkoBonus.bonusSeed(777));
  assert.ok(GB.PlinkoBonus.bonusSeed(777) > 0 && GB.PlinkoBonus.bonusSeed(777) !== GB.PlinkoBonus.bonusSeed(778));
});

test('it is wired in as a plug-in: one script line, the round seed kept, opened over the home screen, nothing counted', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), scene = fs.readFileSync(path.join(root, 'src/scenes/gameScene.js'), 'utf8');
  const mod = fs.readFileSync(path.join(root, 'src/plinkoBonus.js'), 'utf8'), app = fs.readFileSync(path.join(root, 'plinko/js/app.js'), 'utf8');
  assert.ok(html.indexOf('src/plinkoBonus.js') > html.indexOf('src/cardGifts.js') && html.indexOf('src/plinkoBonus.js') < html.indexOf('src/main.js'));
  assert.match(scene, /this\.roundSeed = seed;/);
  assert.match(scene, /this\.plinkoPending = !!\(GB\.PlinkoBonus && GB\.PlinkoBonus\.roll\(this\.roundSeed, \{ roundId: this\.plinkoRoundId \}\)\);/);
  assert.match(scene, /GB\.PlinkoBonus\.show\(\{ seed: s, roundId \}\)/);
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|bridge\.|GB\.Sim|src\/sim/.test(mod.replace(/\/\*[\s\S]*?\*\//, '')), 'sends nothing, counts nothing, no game rules');
  assert.match(mod, /body\.style\.overflow = 'hidden'/, 'page scrolling locked while open');
  assert.match(mod, /class="gb-pkb-link" type="button" data-close>Not now/, 'Not now is the small underlined link');
  assert.match(mod, /plinko\/index\.html\?bonus=1&seed=\$\{bonusSeed\(seed\)\}/);
  assert.match(app, /bonus && \/\^\\d\+\$\/\.test\(qs\.get\('seed'\)/, 'the Plinko page plays its round from that seed');
  assert.match(app, /up\(\{ done: true \}\)/);
  assert.match(app, /parent\.postMessage\(Object\.assign\(\{ type: 'blinko-plinko' \}, msg\), '\*'\)/);
});

test('the store apps get no bonus round until their build carries the Plinko page (CONFIG.plinkoBonus.app)', () => {
  const keep = GB.CONFIG.plinkoBonus, cap = globalThis.Capacitor;
  try {
    globalThis.Capacitor = { isNativePlatform: () => true };
    GB.CONFIG.plinkoBonus = { enabled: true, oneIn: 1, app: false };
    assert.equal(GB.PlinkoBonus.roll(12345), false, 'off in the app');
    GB.CONFIG.plinkoBonus = { enabled: true, oneIn: 1, app: true };
    assert.equal(GB.PlinkoBonus.roll(12345), true, 'on once the app carries plinko/');
    globalThis.Capacitor = { isNativePlatform: () => false };
    GB.CONFIG.plinkoBonus = { enabled: true, oneIn: 1, app: false };
    assert.equal(GB.PlinkoBonus.roll(12345), true, 'web pages are not the app');
  } finally { GB.CONFIG.plinkoBonus = keep; if (cap === undefined) delete globalThis.Capacitor; else globalThis.Capacitor = cap; }
});

test('120: the test switch ?plinko=1 opens the bonus after the next game, once, even switched off, marked as a test; never in the store apps', () => {
  const load = (search, app) => {
    const ctx = vm.createContext({ URLSearchParams, location: { search }, ...(app ? { Capacitor: { isNativePlatform: () => true } } : {}) });
    ctx.globalThis = ctx;
    ['src/config.js', 'src/plinkoBonus.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
    ctx.GBlinko.CONFIG.plinkoBonus.enabled = false;
    return ctx.GBlinko.PlinkoBonus;
  };
  const on = load('?plinko=1');
  assert.equal(on.roll(12345), true, 'the next finished game opens it');
  assert.equal(on.roll(12345), false, 'once per page load; after that the normal chance (switched off here)');
  assert.equal(load('').roll(12345), false, 'no switch in the address, nothing');
  assert.equal(load('?plinko=1', true).roll(12345), false, 'not inside the store apps');
  const mod = fs.readFileSync(path.join(root, 'src/plinkoBonus.js'), 'utf8');
  assert.match(mod, /\(test && !counted \? ' \(test\)' : ''\)/, 'the window says it is a test');
});
