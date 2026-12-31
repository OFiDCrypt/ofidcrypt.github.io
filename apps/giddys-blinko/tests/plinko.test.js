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
  assert.ok(L.dropMin < L.pitch && L.dropMax > 360 - L.pitch, 'a ball can be dropped anywhere across the top (113)');
  assert.equal(L.bumpers.length, 12, 'half-round bumpers on both walls of every other row');
});

test('the same seed, drop spot and cup always give the same path (replayable)', () => {
  for (let s = 1; s <= 20; s++) assert.equal(P.run(12, s, 150 + s, s % 13), P.run(12, s, 150 + s, s % 13));
  const path = s => { const sim = P.create({ rows: 12, seed: s }), b = sim.drop(180, 6), xs = []; while (!b.cup) { sim.step(); xs.push(Math.round(b.x)); } return xs.join(); };
  assert.equal(path(5), path(5));
  assert.notEqual(path(5), path(6), 'another seed bounces another way, though it lands in the same cup');
});

test('a guided ball lands in the cup the table picked, from anywhere across the top', () => {
  const L = P.layout(12);
  let miss = 0;
  for (let c = 0; c < 13; c++) for (let s = 1; s <= 60; s++) {
    const x = L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin);
    if (P.run(12, s * 31 + c, x, c) !== c) miss++;
  }
  assert.ok(miss <= 2, `${miss} of 780 missed`);
});

test('the table picks cups by its tier odds, and the odds can be tuned', () => {
  const r = P.rng(9), n = 60000, tiers = {};
  for (let i = 0; i < n; i++) { const t = T.TABLE.cups[T.pickCup(T.TABLE, r())]; tiers[t] = (tiers[t] || 0) + 1; }
  const want = T.tierShares(T.TABLE);
  Object.keys(want).forEach(t => assert.ok(Math.abs(tiers[t] / n - want[t]) < 0.01, `${t}: ${tiers[t] / n} vs ${want[t]}`));
  assert.ok(Math.abs(want.rare - 0.006) < 0.001 && Math.abs(want.good - 0.032) < 0.001, 'defaults are a fair board');
  const tuned = { ...T.TABLE, odds: { rare: 10, good: 0, small: 0, empty: 0 } };
  for (let i = 0; i < 200; i++) assert.equal(tuned.cups[T.pickCup(tuned, r())], 'rare');
  assert.equal(T.pickCup({ ...T.TABLE, odds: {} }, 0.3), 6, 'no odds at all: the middle cup');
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
  assert.ok(!T.TABLE.prizes.small.some(p => p.icon === 'ball'), 'no bouncy-ball pictures in the 10-point cups (113)');
  assert.ok(!/tier === 'small'\) draw\('ball'/.test(code), 'the cups draw no ball picture');
  const css = fs.readFileSync(path.join(root, 'plinko/plinko.css'), 'utf8');
  assert.ok(/\.pk-board \{[^}]*-webkit-tap-highlight-color: transparent/.test(css), 'no blue flash on a tap');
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
    for (const x of [12, 180, 350]) { el('board').on.pointerdown({ clientX: x, clientY: 140 }); tick(400); }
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

test('118: the ball falls through the pegs with small sideways steps, a little slower, and still lands in its cup', () => {
  const L = P.layout(12); let span = 0, n = 0, miss = 0;
  for (let c = 0; c < 13; c++) for (let s = 1; s <= 12; s++) {
    const sim = P.create({ rows: 12, seed: s * 31 + c }), b = sim.drop(L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin), c);
    let lo = 1e9, hi = -1e9;
    while (!b.cup && sim.t < 30) { sim.step(); if (b.y < L.cupTop) { lo = Math.min(lo, b.x); hi = Math.max(hi, b.x); } }
    n++; span += hi - lo; if (!b.cup || b.cup.index !== c) miss++;
  }
  assert.equal(miss, 0, 'every ball lands in the cup the table picked');
  assert.ok(span / n < 170, `sideways travel stays narrow (average ${Math.round(span / n)}px across a 360px board)`);
  const app = fs.readFileSync(path.join(__dirname, '../plinko/js/app.js'), 'utf8');
  assert.match(app, /for \(let i = 0; i < 3; i\+\+\) sim\.step\(\);/, '3 physics steps a frame (was 6)');
});

test('118: the odds are printed along the bottom from the same table, and the board fits the screen height', () => {
  const app = fs.readFileSync(path.join(__dirname, '../plinko/js/app.js'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '../plinko/plinko.css'), 'utf8');
  assert.match(app, /function oddsText\(\) \{\s*const sh = T\.tierShares\(table\)/, 'printed tier odds come from the live table');
  assert.match(app, /D\.chances\(D\.load\(cardList\), cardList, 'plinko'\)/, 'printed card odds come from the card distribution settings');
  assert.match(css, /100dvh/, 'the board is sized by the screen height');
});

test('145: balls bounce off each other and never pass through, still land in their own cups; the win test never touches a counted round', () => {
  const L = P.layout(12); let miss = 0, n = 0, minD = 1e9;
  for (let s = 1; s <= 120; s++) {
    const sim = P.create({ rows: 12, seed: s }), r = P.rng(s * 99), balls = [], want = [], base = L.dropMin + r() * (L.dropMax - L.dropMin);
    const at = [0, 0.1 + r() * 0.25, 0.2 + r() * 0.4]; let k = 0;
    while (sim.t < 40) {
      if (k < 3 && sim.t >= at[k]) { const c = Math.floor(r() * 13); want.push(c); balls.push(sim.drop(Math.max(L.dropMin, Math.min(L.dropMax, base + (r() - 0.5) * 20)), c)); k++; }
      sim.step();
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) if (!(balls[i].cup && balls[j].cup)) minD = Math.min(minD, Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y));
      if (k === 3 && balls.every(b => b.cup)) break;
    }
    balls.forEach((b, i) => { n++; if (!b.cup || b.cup.index !== want[i]) miss++; });
  }
  assert.equal(miss, 0, `every ball in its own cup (${n} balls dropped three at a time, close together)`);
  assert.ok(minD > 2 * L.ballR - 2, `balls never pass through each other (closest centres ${minD.toFixed(1)}px)`);
  const app = fs.readFileSync(path.join(__dirname, '../plinko/js/app.js'), 'utf8'), bonus = fs.readFileSync(path.join(__dirname, '../src/plinkoBonus.js'), 'utf8');
  assert.match(app, /const winTest = !counting && WIN\[qs\.get\('win'\)\]/, 'no win test in a counted round');
  assert.match(bonus, /const win = test && !counted && /, 'the game passes ?win only to a round that does not count');
});

test('146: a ball drops from wherever it was tapped above the pegs, as in Blinko, and still lands in its cup, corners included', () => {
  const L = P.layout(12); let miss = 0, n = 0;
  assert.ok(L.dropTop < L.dropY && L.dropBottom > L.dropY && L.dropBottom < L.pegs[0].y - L.pegR - L.ballR, 'the drop space runs from the top of the board to just above the pegs');
  for (let c = 0; c < 13; c++) for (let s = 1; s <= 20; s++) {
    const x = L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin), y = L.dropTop + ((s * 0.414213) % 1) * (L.dropBottom - L.dropTop);
    const sim = P.create({ rows: 12, seed: s * 37 + c }), b = sim.drop(x, c, y);
    assert.ok(Math.abs(b.y - y) < 1e-9, 'it starts where it was tapped');
    while (!b.cup && sim.t < 30) sim.step(); n++; if (!b.cup || b.cup.index !== c) miss++;
  }
  for (const [x, c] of [[L.dropMin, 12], [L.dropMax, 0]]) for (const y of [L.dropTop, L.dropBottom]) for (let s = 1; s <= 10; s++) {
    const sim = P.create({ rows: 12, seed: s * 11 }), b = sim.drop(x, c, y); while (!b.cup && sim.t < 30) sim.step(); n++; if (!b.cup || b.cup.index !== c) miss++;
  }
  assert.equal(miss, 0, `${n} drops, from all over the space above the pegs, each in its own cup`);
  assert.equal(P.create({ rows: 12, seed: 1 }).drop(100, 3, 9999).y, L.dropBottom, 'a tap lower down starts just above the pegs');
  const app = fs.readFileSync(path.join(__dirname, '../plinko/js/app.js'), 'utf8');
  assert.match(app, /const b = sim\.drop\(x, cup, y\);/);
});
