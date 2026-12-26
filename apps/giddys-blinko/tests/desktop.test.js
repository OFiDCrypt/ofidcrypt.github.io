'use strict';
// The desktop pass (Tokin, Dec 26: "Start the desktop pass"): the shared LiquidityDesktop (src/liquidity/desktop.js) and Blinko's part of it
// (src/desktopPlay.js). Phones never change; a computer draws at the size it is shown, fills its sides, plays from the keys and reads computer words.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const GB = require('../src/sim/node.js');
require('../src/core/view.js');
require('../src/liquidity/desktop.js');
require('../src/desktopPlay.js');
const LD = globalThis.LiquidityDesktop;

const win = ({ hover = true, app = false, w = 1366, h = 768 } = {}) => {
  const listeners = {};
  return {
    innerWidth: w, innerHeight: h, listeners,
    Capacitor: app ? { isNativePlatform: () => true } : undefined,
    matchMedia: q => ({ matches: q === '(hover: hover) and (pointer: fine)' ? hover : false }),
    addEventListener: (t, f) => { listeners[t] = f; }, removeEventListener: t => { delete listeners[t]; },
    document: { activeElement: null, querySelector: () => null },
  };
};

test('a computer is a hovering, precise pointer and not a phone app; phones and store apps never count', () => {
  assert.equal(LD.computer(win()), true);
  assert.equal(LD.computer(win({ hover: false })), false, 'a phone (touch, no hover)');
  assert.equal(LD.computer(win({ app: true })), false, 'a store app\u2019s own web view');
  assert.equal(LD.computer({}), false, 'no matchMedia: as before');
});

test('the canvas density matches how big the game is shown: a 1x monitor no longer gets a stretched 360-pixel picture', () => {
  assert.equal(LD.res({ boxW: 1366, boxH: 768, unitsW: 360, unitsH: 640, dpr: 1 }), 2, '768 tall shows 1.2 px a unit: drawn at 2');
  assert.equal(LD.res({ boxW: 1920, boxH: 992, unitsW: 360, unitsH: 640, dpr: 1 }), 2, '1.55 px a unit: drawn at 2');
  assert.equal(LD.res({ boxW: 2560, boxH: 1400, unitsW: 360, unitsH: 640, dpr: 1 }), 3, 'a 1440p screen (2.2 px a unit): 3');
  assert.equal(LD.res({ boxW: 1440, boxH: 820, unitsW: 360, unitsH: 640, dpr: 2 }), 3, 'a 2x laptop: capped at 3');
  assert.equal(LD.res({ boxW: 1300, boxH: 640, unitsW: 360, unitsH: 640, dpr: 1 }), 1, 'exactly 1:1 stays 1');
  assert.equal(LD.res({ boxW: 0, boxH: 0, unitsW: 360, unitsH: 640, dpr: 2 }), 2, 'no size yet: the screen density');
});

test('computer words swap only the touch words, everywhere they appear, and leave anything else alone', () => {
  const say = LD.wording(GB.CONFIG.desktop.words);
  assert.equal(say('Tap the sky to drop a ball'), 'Click the sky to drop a ball');
  assert.equal(say('Swipe to choose a character'), 'Drag or press \u2190 \u2192 to choose a character');
  assert.equal(say('This phone only'), 'This device only');
  assert.equal(say('Swipe to browse  \u00b7  Tap to continue'), 'Drag to browse  \u00b7  Click to continue');
  assert.equal(say('Best score'), 'Best score');
  assert.equal(say(42), 42);
});

test('keys: Space, Enter and the arrows reach the game; held keys, typing and open dialogs keep theirs', () => {
  const w = win(), got = [];
  const stop = LD.keys(w, name => { got.push(name); return true; });
  let prevented = 0;
  const press = (key, more = {}) => w.listeners.keydown(Object.assign({ key, preventDefault: () => { prevented++; } }, more));
  press(' '); press('Enter'); press('ArrowLeft'); press('ArrowRight'); press('a'); press(' ', { repeat: true }); press(' ', { ctrlKey: true });
  assert.deepEqual(got, ['space', 'enter', 'left', 'right']);
  assert.equal(prevented, 4, 'the page doesn\u2019t scroll on a key the game used');
  w.document.activeElement = { tagName: 'INPUT', type: 'text' }; press(' ');
  w.document.activeElement = null; w.document.querySelector = () => ({}); press(' ');
  assert.equal(got.length, 4, 'typing in Ask Giddy or an open dialog keeps the keys');
  stop();
  assert.equal(w.listeners.keydown, undefined);
});

test('a phone boots exactly as before: no computer words, no sides, no density change', () => {
  const D = GB.DesktopPlay;
  assert.equal(D.boot(win({ hover: false }), null), false);
  assert.equal(D.active, false);
  assert.equal(GB.say, undefined);
  assert.equal(D.res({ clientWidth: 400, clientHeight: 800 }, 3), 0);
});

test('a computer boots with computer words and a density for its window; switching it off in config puts it back', () => {
  const D = GB.DesktopPlay;
  try {
    assert.equal(D.boot(win(), null), true);
    assert.equal(GB.say('Tap to skip'), 'Click to skip');
    GB.View.fit(1366, 768);
    assert.equal(D.res({ clientWidth: 1366, clientHeight: 768 }, 1), 2);
    GB.CONFIG.desktop.enabled = false;
    assert.equal(D.boot(win(), null), false);
  } finally { GB.CONFIG.desktop.enabled = true; D.active = false; delete GB.say; GB.View.fit(360, 640); }
});

test('home screen: Space or Enter presses START (its sound, a locked character\u2019s message), the arrows change character', () => {
  const pressed = [], steps = [];
  const scene = { state: GB.STATE.MENU, overlayOpen: false, drawers: { engaged: false },
    menu: { startButton: { pill: { emit: e => pressed.push(e) } }, step: d => steps.push(d) } };
  const D = GB.DesktopPlay;
  assert.equal(D.key(scene, 'space'), true);
  assert.equal(D.key(scene, 'enter'), true);
  assert.deepEqual(pressed, ['pointerdown', 'pointerdown']);
  D.key(scene, 'left'); D.key(scene, 'right');
  assert.deepEqual(steps, [-1, 1]);
  scene.overlayOpen = true;
  assert.equal(D.key(scene, 'space'), false, 'the collection or a drawer is open: nothing starts');
  scene.overlayOpen = false; scene.drawers.engaged = true;
  assert.equal(D.key(scene, 'left'), false);
});

test('in a round Space drops a ball where the mouse is (the same as a click there); the middle of the sky when the mouse is off the game', () => {
  const taps = [];
  const scene = { state: GB.STATE.PLAY, res: 2, drawers: { engaged: false }, deskAim: { x: 300, y: 120 },
    onPointerDown: p => taps.push(['down', p.x, p.y]), onPointerUp: p => taps.push(['up', p.x, p.y]) };
  const D = GB.DesktopPlay;
  assert.equal(D.key(scene, 'space'), true);
  assert.deepEqual(taps, [['down', 300, 120], ['up', 300, 120]]);
  taps.length = 0; scene.deskAim = null;
  D.key(scene, 'enter');
  assert.equal(taps[0][1], GB.CONFIG.width, 'the middle of the 360-unit field at 2x');
  assert.equal(taps[0][2], GB.View.zone(), 'half the sky at 2x');
  taps.length = 0; scene.exit = { open: true };
  assert.equal(D.key(scene, 'space'), false, 'the leave-this-round box is open: no drop');
  scene.exit = null; scene.state = GB.STATE.OUTRO;
  assert.equal(D.key(scene, 'space'), false, 'the lose zoom: nothing');
  assert.equal(D.key(scene, 'left'), false, 'arrows do nothing in a round');
});

test('the results move on with Space, the same as a click', () => {
  const taps = [];
  const scene = { state: GB.STATE.END, res: 1, drawers: { engaged: false }, deskAim: { x: 10, y: 10 },
    onPointerDown: () => taps.push('down'), onPointerUp: () => taps.push('up') };
  assert.equal(GB.DesktopPlay.key(scene, 'space'), true);
  assert.deepEqual(taps, ['down', 'up']);
});

test('the shared module names no app: no Blinko words or ids in it', () => {
  const src = fs.readFileSync(path.join(__dirname, '../src/liquidity/desktop.js'), 'utf8').replace(/^\s*\*.*$/gm, '');
  assert.ok(!/blinko|giddy|GBlinko/i.test(src));
});
