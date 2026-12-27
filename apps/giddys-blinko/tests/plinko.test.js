'use strict';
// The Plinko bonus round test page (plinko/): its own ball physics, the board as drawn, the prize table, and that it stays a hidden plug-in
// that counts nothing (Tokin, Dec 27: "Build a test version").
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const P = require('../plinko/js/physics.js');
const T = require('../plinko/js/table.js');

test('the board is 13 cups for 12 rows, mirror-symmetric, with rare prizes at the edges', () => {
  const cups = T.TABLE.cups;
  assert.equal(cups.length, 13); assert.equal(T.TABLE.rows + 1, cups.length);
  assert.deepEqual(cups, [...cups].reverse(), 'the same from either side');
  assert.equal(cups[0], 'rare'); assert.equal(cups[12], 'rare');
  assert.ok(cups.includes('empty'), 'some cups are empty');
  cups.forEach(t => assert.ok(T.TABLE.tiers[t] && T.TABLE.prizes[t], `tier ${t} has a look and prizes`));
  const L = P.layout(12);
  assert.equal(L.cups, 13); assert.equal(L.edges.length, 14);
  assert.ok(L.dropMin > L.edges[2] && L.dropMax < L.edges[11], 'balls start in the middle, so the edge cups stay rare');
});

test('the same seed and drop spot always land in the same cup (replayable)', () => {
  for (let s = 1; s <= 20; s++) assert.equal(P.run(12, s, 150 + s), P.run(12, s, 150 + s));
});

test('every ball settles in a cup, and the odds come close to a fair board', () => {
  const L = P.layout(12), n = 1500, counts = Array(13).fill(0);
  for (let s = 1; s <= n; s++) { const c = P.run(12, s, L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin)); assert.ok(c >= 0, `seed ${s} settled`); counts[c]++; }
  const fair = T.fairOdds(12), share = tier => T.TABLE.cups.reduce((a, t, k) => a + (t === tier ? counts[k] / n : 0), 0);
  const fairShare = tier => T.TABLE.cups.reduce((a, t, k) => a + (t === tier ? fair[k] : 0), 0);
  assert.ok(share('rare') < 0.03, `rare stays rare (${share('rare')})`);
  assert.ok(Math.abs(share('good') - fairShare('good')) < 0.03, `good near ${fairShare('good')} (${share('good')})`);
  assert.ok(Math.abs(share('empty') - fairShare('empty')) < 0.06, `empty near ${fairShare('empty')} (${share('empty')})`);
  assert.ok(Math.abs(share('small') - fairShare('small')) < 0.06, `small near ${fairShare('small')} (${share('small')})`);
});

test('fair odds add up to one, and a prize is picked by its share within the tier', () => {
  assert.ok(Math.abs(T.fairOdds(12).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.equal(T.pick(T.TABLE, 'rare', 0).id, 'card');     // the first 40% of the rare tier
  assert.equal(T.pick(T.TABLE, 'rare', 0.39).id, 'card');
  assert.equal(T.pick(T.TABLE, 'rare', 0.41).id, 'gold');
  assert.equal(T.pick({ prizes: { x: [{ id: 'a', weight: 0 }, { id: 'b', weight: 5 }] } }, 'x', 0).id, 'b', 'a zero share is never picked');
  assert.equal(T.pick({ prizes: { x: [] } }, 'x', 0.5), null);
});

test('the page is a hidden plug-in: kept out of search, not loaded by the game, and it counts nothing', () => {
  const page = fs.readFileSync(path.join(root, 'plinko/index.html'), 'utf8');
  assert.ok(page.includes('noindex'), 'kept out of search results');
  assert.ok(!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('plinko/'), 'the game page never loads it');
  const code = ['physics.js', 'table.js', 'app.js'].map(f => fs.readFileSync(path.join(root, 'plinko/js', f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');   // the code, not its notes
  assert.ok(!/src\/sim|GB\.|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(code), 'no game rules, no engine, nothing sent anywhere');
  assert.equal(T.TABLE.enabled, true);
});

test('the page runs: three balls drop, each lands with a prize line, then Play again shows', async () => {
  const els = {}, raf = [];
  let now = 1000;
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (/^create/.test(k) ? () => ({ addColorStop() {} }) : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
  const el = id => els[id] || (els[id] = { id, hidden: false, textContent: '', innerHTML: '', classList: { add() {} }, dataset: {}, on: {},
    addEventListener(e, f) { this.on[e] = f; }, getContext: () => ctx, clientWidth: 360, querySelector: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 640 }) });
  const keep = {};
  const env = { document: { getElementById: el, querySelector: () => el('main') }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    requestAnimationFrame: f => raf.push(f), addEventListener() {}, devicePixelRatio: 1, performance: { now: () => now },
    Image: class { set src(v) { this._s = v; } } };
  Object.keys(env).forEach(k => { keep[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: env[k], configurable: true, writable: true }); });
  try {
    delete require.cache[require.resolve('../plinko/js/app.js')];
    require('../plinko/js/app.js');
    const tick = n => { for (let i = 0; i < n; i++) { now += 16.7; raf.splice(0).forEach(f => f(now)); } };
    assert.equal(els.balls.textContent, '3 balls left');
    el('board').on.pointerdown({ clientX: 180, clientY: 400 }); assert.equal(els.balls.textContent, '3 balls left', 'a tap on the pegs drops nothing');
    for (const x of [150, 180, 210]) { el('board').on.pointerdown({ clientX: x, clientY: 140 }); tick(400); }
    assert.equal(els.balls.textContent, 'No balls left');
    assert.equal((els.won.innerHTML.match(/<li>Cup \d+/g) || []).length, 3, 'three prize lines');
    assert.equal(els.again.hidden, false);
    els.again.on.click();
    assert.equal(els.balls.textContent, '3 balls left'); assert.ok(els.won.innerHTML.includes('No drops yet'));
  } finally {
    Object.keys(env).forEach(k => (keep[k] ? Object.defineProperty(globalThis, k, keep[k]) : delete globalThis[k]));
    delete globalThis.PlinkoTestPage;
  }
});
