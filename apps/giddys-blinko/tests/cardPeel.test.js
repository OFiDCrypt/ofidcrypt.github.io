'use strict';
// The peelable strip on Golden Giddy (Madden, Dec 25: press and hold the round badge, drag left to right).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
require(path.join(__dirname, '..', 'src', 'view', 'cardPeel.js'));
const GB = globalThis.GBlinko;

function stub() {
  const o = { scene: true, visible: false, crop: null };
  ['setDepth', 'setPosition', 'setDisplaySize', 'setSize'].forEach(m => { o[m] = () => o; });
  o.setVisible = v => { o.visible = v; return o; };
  o.setCrop = (...a) => { o.crop = a; return o; };
  o.destroy = () => { o.scene = null; };
  o.texture = { getSourceImage: () => ({ width: 750 }) };
  return o;
}
function fakeScene() {
  const made = [];
  return { made, textures: { exists: () => true }, add: { image: () => { const s = stub(); made.push(s); return s; }, rectangle: () => { const s = stub(); made.push(s); return s; } } };
}
// a card shown 375 wide at (200, 300): one card unit is half a screen unit
const card = { x: 200, y: 300, displayWidth: 375, displayHeight: 525, scene: true, texture: { key: 'face' } };
const at = (x, y) => [card.x - 187.5 + x / 2, card.y - 262.5 + y / 2];

test('only a card with a printed panel can peel', () => {
  assert.equal(GB.CardPeel.attach(fakeScene(), card, { id: 'hero-giddy' }), null);
});

test('press and hold the badge, drag right most of the way: the strip comes off; a short drag sticks back', async () => {
  const kind = { id: 'golden-giddy', underImage: 'x.webp' };
  const sc = fakeScene(), peel = GB.CardPeel.attach(sc, card, kind, { faceKey: 'face' });
  const under = sc.made[0];
  assert.equal(peel.grab(...at(400, 500)), false, 'a press away from the badge is left to the viewer');
  assert.equal(peel.grab(...at(107, 918)), true, 'a press on the badge is the peel');
  peel.drag(...at(300, 918));
  assert.equal(under.visible, false, 'nothing moves before the hold');
  await new Promise(r => setTimeout(r, 200));
  peel.drag(...at(107, 918)); peel.drag(...at(250, 918));
  assert.equal(under.visible, true, 'after the hold the printed panel shows behind the fold');
  peel.release();
  assert.equal(peel.peeled, false, 'a short drag sticks back');
  peel.grab(...at(107, 918)); await new Promise(r => setTimeout(r, 200));
  peel.drag(...at(107, 918)); peel.drag(...at(650, 918)); peel.release();
  assert.equal(peel.peeled, true, 'most of the way: it comes off');
  assert.equal(peel.grab(...at(107, 918)), false, 'once off it stays off');
  peel.destroy();
  assert.ok(sc.made.every(o => o.scene === null));
});
