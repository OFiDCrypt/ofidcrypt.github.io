'use strict';
const test = require('node:test');
const assert = require('node:assert');
require('../src/core/viewport.js');
const { Viewport } = globalThis.GBlinko;

function fakeWin(w, h, touch) {
  const l = {}, made = [];
  const win = {
    innerWidth: w, innerHeight: h,
    matchMedia: () => ({ matches: touch }),
    addEventListener: (n, f) => { (l[n] = l[n] || []).push(f); },
    removeEventListener: (n, f) => { l[n] = (l[n] || []).filter(x => x !== f); },
    setTimeout: (f) => { return 0; }, clearTimeout() {},
    screen: { orientation: { lock: () => Promise.reject(new Error('refused')) } },
    document: { body: { appendChild: e => made.push(e), }, createElement: () => ({ style: {}, parentNode: null }) },
    fire: n => (l[n] || []).slice().forEach(f => f()), made,
  };
  win.document.body.removeChild = () => {};
  return win;
}

test('a touch phone held sideways is held; upright it is released and re-measured', () => {
  const win = fakeWin(360, 640, true), calls = [];
  const v = Viewport.watch({}, { win, refresh: () => calls.push('refresh'), pause: () => calls.push('pause'), resume: () => calls.push('resume') });
  assert.strictEqual(v.held, false);
  win.innerWidth = 640; win.innerHeight = 360; win.fire('orientationchange');
  assert.strictEqual(v.held, true);
  assert.ok(calls.includes('pause'));
  win.innerWidth = 360; win.innerHeight = 640; calls.length = 0; win.fire('orientationchange');
  assert.strictEqual(v.held, false);
  assert.ok(calls.includes('resume') && calls.includes('refresh'), 'it measures again after coming back upright');
  v.destroy();
});

test('computers and mouse screens are never blocked, however wide', () => {
  const win = fakeWin(1280, 720, false), calls = [];
  const v = Viewport.watch({}, { win, refresh() {}, pause: () => calls.push('pause') });
  assert.strictEqual(v.held, false);
  assert.deepStrictEqual(calls, []);
});

test('a refused portrait lock does not break anything, and destroy stops listening', () => {
  const win = fakeWin(360, 640, true);
  const v = Viewport.watch({}, { win, refresh() {} });
  v.destroy();
  win.innerWidth = 640; win.innerHeight = 360; win.fire('resize');
  assert.strictEqual(v.held, false);
});

test('a turn, or coming back to the app, tells the host the screen may have changed (so the next touch re-measures)', () => {
  const win = fakeWin(360, 640, true); let changed = 0;
  const v = Viewport.watch({}, { win, refresh() {}, changed: () => { changed++; } });
  win.fire('orientationchange'); assert.strictEqual(changed, 1);
  win.fire('pageshow'); assert.strictEqual(changed, 2);
  v.destroy();
});

test('while the "turn upright" card is up the game is not re-measured, so the turn stays smooth', () => {
  const win = fakeWin(360, 640, true), calls = [];
  const v = Viewport.watch({}, { win, refresh: () => calls.push('refresh') });
  calls.length = 0;
  win.innerWidth = 640; win.innerHeight = 360; win.fire('orientationchange'); win.fire('resize'); v.remeasure();
  assert.strictEqual(v.held, true);
  assert.deepStrictEqual(calls, [], 'no resizing of the picture under the card');
  v.destroy();
});

test('the "turn upright" card wears the Blinko Legacy purple when that look is on, and the Liquidity colours otherwise', () => {
  const card = look => { const win = fakeWin(640, 360, true); const v = Viewport.watch({}, { win, refresh() {}, look: () => look }); const css = win.made[0].style.cssText; v.destroy(); return css; };
  assert.match(card('legacy'), /background:#120a24;color:#ffffff/);
  assert.doesNotMatch(card('liquidity'), /#120a24/);
});
