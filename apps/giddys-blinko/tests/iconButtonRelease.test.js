'use strict';
// The round icon buttons (src/view/ui.js IconButton). The world builder's crane opens a new tab, which iPhone allows only from a finished
// tap, so it acts on release (onRelease); the other buttons keep acting on touch-down (Madden, Dec 30: the crane did nothing on iPhone).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { install } = require('./phaserMock');
install();
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
[...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => f !== 'src/main.js')
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;

function rig(onRelease) {
  let clicks = 0, opened = 0;
  const scene = { add: { image: () => require('./phaserMock').makeObject() }, sfx: { click: () => { clicks++; } } };
  const b = new GB.IconButton(scene, { x: 0, y: 0, icon: 'ui/icon-crane', onClick: () => { opened++; }, ...(onRelease ? { onRelease: true } : {}) });
  return { h: b.bg.handlers, clicks: () => clicks, opened: () => opened };
}

test('an icon button still acts on touch-down by default (gear, trophy, help, themes)', () => {
  const r = rig(false);
  r.h.pointerdown();
  assert.equal(r.opened(), 1);
  assert.equal(r.clicks(), 1);
  assert.equal(r.h.pointerup, undefined, 'no release handler: unchanged');
});

test('the crane (onRelease) opens when the finger lifts over it, inside the tap, with the click sound on touch-down', () => {
  const r = rig(true);
  r.h.pointerdown();
  assert.equal(r.clicks(), 1, 'the sound plays at once');
  assert.equal(r.opened(), 0, 'nothing opens on touch-down (touchstart: iPhone would drop the new tab)');
  r.h.pointerup();
  assert.equal(r.opened(), 1, 'opens on release (touchend: iPhone allows the new tab)');
  r.h.pointerup();
  assert.equal(r.opened(), 1, 'a second release with no new press opens nothing');
});

test('the crane: a press that slides off before lifting opens nothing, and a release that began elsewhere opens nothing', () => {
  const r = rig(true);
  r.h.pointerdown(); r.h.pointerupoutside(); r.h.pointerup();
  assert.equal(r.opened(), 0);
  r.h.pointerup();
  assert.equal(r.opened(), 0);
});

test('only the crane opens on release', () => {
  const bar = fs.readFileSync(path.join(root, 'src/view/menuTopBar.js'), 'utf8');
  assert.equal((bar.match(/onRelease: true/g) || []).length, 1);
  assert.match(bar, /icon: 'ui\/icon-crane', onClick: onBuilder, onRelease: true/);
});
