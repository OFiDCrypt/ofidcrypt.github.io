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

/** A window with a document that reports focus, for the app-keyboard hold. */
function typingWin(app) {
  const win = fakeWin(412, 915, true), dl = {};
  win.setTimeout = f => { f(); return 0; };
  Object.assign(win.document, {
    addEventListener: (n, f) => { (dl[n] = dl[n] || []).push(f); }, removeEventListener: (n, f) => { dl[n] = (dl[n] || []).filter(x => x !== f); },
    activeElement: null,
  });
  win.focus = el => { win.document.activeElement = el; (dl.focusin || []).forEach(f => f({ target: el })); };
  win.blur = () => { const el = win.document.activeElement; win.document.activeElement = null; (dl.focusout || []).forEach(f => f({ target: el })); };
  if (app) win.Capacitor = { isNativePlatform: () => true };
  return win;
}

test('in a store app, typing holds the game box at its size: the keyboard shrinking the page neither re-fits the game nor shows the sideways card', () => {
  const win = typingWin(true), el = { clientWidth: 412, clientHeight: 915, style: {} }, calls = [];
  const v = Viewport.watch(el, { win, refresh: () => calls.push('refresh'), pause: () => calls.push('pause') });
  calls.length = 0;
  win.focus({ tagName: 'INPUT', type: 'text' });
  assert.strictEqual(v.typing, true);
  assert.deepStrictEqual([el.style.width, el.style.height], ['412px', '915px'], 'kept at its size from before the keyboard');
  win.innerHeight = 380; win.fire('resize');   // the keyboard: the page is now wider than tall
  assert.deepStrictEqual(calls, [], 'no re-fit, no "turn upright" card');
  assert.strictEqual(v.held, false);
  win.innerHeight = 915; win.blur();
  assert.strictEqual(v.typing, false);
  assert.deepStrictEqual([el.style.width, el.style.height], ['', ''], 'let go: the page\'s own size again');
  assert.ok(calls.includes('refresh'), 'and measured again');
  v.destroy();
});

test('a browser or home-screen copy, and buttons in an app, never take the typing hold', () => {
  const web = typingWin(false), el = { clientWidth: 412, clientHeight: 915, style: {} }, calls = [];
  const v = Viewport.watch(el, { win: web, refresh: () => calls.push('refresh') });
  web.focus({ tagName: 'INPUT', type: 'text' });
  assert.strictEqual(v.typing, false);
  assert.strictEqual(el.style.height, undefined);
  v.destroy();
  const app = typingWin(true), el2 = { clientWidth: 412, clientHeight: 915, style: {} };
  const w = Viewport.watch(el2, { win: app, refresh() {} });
  app.focus({ tagName: 'BUTTON' });
  app.focus({ tagName: 'INPUT', type: 'checkbox' });
  assert.strictEqual(w.typing, false);
  app.focus({ tagName: 'TEXTAREA' });
  assert.strictEqual(w.typing, true);
  w.destroy();
  assert.strictEqual(Viewport.inApp({}), false);
  assert.strictEqual(Viewport.inApp({ Capacitor: { isNativePlatform: () => false } }), false);
});

test('a keyboard that shrinks the page never shows the sideways card: the phone\'s own orientation decides (wallet browser, Dec 25)', () => {
  const win = fakeWin(390, 844, true);
  win.screen.orientation.type = 'portrait-primary';
  const v = Viewport.watch({}, { win, refresh() {}, app: false });
  // The keyboard opens in a wallet app's browser and the page becomes wider than tall, while the phone is still upright.
  win.innerHeight = 330; win.fire('resize');
  assert.strictEqual(v.held, false, 'upright phone, short page: no card');
  // A real turn still shows it.
  win.screen.orientation.type = 'landscape-primary'; win.innerWidth = 844; win.innerHeight = 390; win.fire('orientationchange');
  assert.strictEqual(v.held, true);
  v.destroy();
});

test('older iPhones report window.orientation, and a focused text box keeps the card away', () => {
  const win = fakeWin(390, 330, true);
  delete win.screen.orientation.type;
  win.orientation = 0;
  assert.strictEqual(Viewport.sideways(win), false, 'orientation 0 is upright whatever the page shape');
  win.orientation = 90;
  assert.strictEqual(Viewport.sideways(win), true);
  win.document.activeElement = { tagName: 'INPUT', type: 'email' };
  assert.strictEqual(Viewport.sideways(win), false, 'typing in a text box: never the card');
});

test('every sign-in box keeps the card away on a sideways reading: email, emailed code and Trip Sheet code', () => {
  const win = fakeWin(844, 330, true);
  win.screen.orientation.type = 'landscape-primary';
  for (const box of [{ tagName: 'INPUT', type: 'email' }, { tagName: 'INPUT', type: 'text', inputMode: 'numeric' }, { tagName: 'INPUT', type: 'text' }]) {
    win.document.activeElement = box;
    assert.strictEqual(Viewport.sideways(win), false, box.type);
  }
  win.document.activeElement = { tagName: 'BUTTON' };
  assert.strictEqual(Viewport.sideways(win), true, 'a button is not a text box');
});
