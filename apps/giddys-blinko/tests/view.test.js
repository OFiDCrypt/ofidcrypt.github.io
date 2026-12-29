'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
require('../src/core/view.js');

const fit = (w, h) => { GB.View.fit(w, h); return GB.View.extra; };

test('a screen the shape of the playfield needs no extra height; a taller one gets exactly what fills it', () => {
  assert.equal(fit(360, 640), 0);
  assert.equal(fit(720, 1280), 0, 'same shape at any pixel density');
  assert.equal(fit(393, 852), 140, 'iPhone 16 shape (19.5:9): 360 x 780 game units');
  assert.equal(fit(412, 915), Math.round(360 * 915 / 412 - 640), 'a Samsung-shaped screen');
  assert.equal(GB.View.height, GB.CONFIG.height + GB.View.extra);
});

test('extra height is capped so nothing is ever stretched; a wide screen gets none (bars at the sides)', () => {
  assert.equal(fit(300, 1000), GB.CONFIG.view.maxExtra, 'a very tall screen is capped');
  assert.equal(fit(1024, 768), 0, 'a tablet or desktop window: the playfield is fitted, never stretched');
  assert.equal(fit(0, 0), 0, 'nothing measured yet: the normal size');
});

test('the playfield stays anchored to the bottom and taps map to the right world height', () => {
  fit(393, 852);
  const e = GB.View.extra;
  assert.equal(GB.View.centerY(), GB.CONFIG.height - GB.View.height / 2);
  assert.equal(GB.View.centerY() - GB.View.height / 2, -e, 'the top of the picture is world y = -extra');
  assert.equal(GB.View.centerY() + GB.View.height / 2, GB.CONFIG.height, 'the bottom of the picture is the bottom of the playfield');
  assert.equal(GB.View.toWorldY(0, 2), -e, 'the top of the screen');
  assert.equal(GB.View.toWorldY((GB.CONFIG.height + e) * 2, 2), GB.CONFIG.height, 'the bottom of the screen');
  fit(360, 640);
});

test('fit says whether the size changed, so the game only resizes when it must', () => {
  fit(360, 640);
  assert.equal(GB.View.fit(393, 852), true);
  assert.equal(GB.View.fit(393, 852), false);
  assert.equal(GB.View.fit(360, 640), true);
});

test('the score bar starts below the notch, and the notch is measured in game units', () => {
  GB.View.fit(393, 852); GB.View.setInset(0, 393);
  assert.equal(GB.View.top(), -GB.View.extra);
  assert.equal(GB.View.setInset(59, 393), true);
  assert.equal(GB.View.inset, 54);          // 59 px on a 393 px wide phone = 54 game units (360 wide)
  assert.equal(GB.View.top(), -GB.View.extra + 54);
  assert.equal(GB.View.setInset(59, 393), false);
  GB.View.setInset(0, 393); GB.View.fit(360, 640);
});

test('the card showcase lists each different collected card once, with a count, in card order', () => {
  require('../src/view/cardShowcase.js');
  const e = GB.CardShowcase.entries(['laine', 'bahbreh', 'bahbreh']);
  assert.deepEqual(e.map(x => [x.kind.id, x.count]), [['bahbreh', 2], ['laine', 1]]);
  assert.deepEqual(e.map(x => x.isNew), [true, true], 'with no collection yet, every card is new');
  const again = GB.CardShowcase.entries(['laine', 'bahbreh'], { bahbreh: 3 });
  assert.deepEqual(again.map(x => [x.kind.id, x.isNew]), [['bahbreh', false], ['laine', true]], 'a card already owned is not new');
  assert.deepEqual(GB.CardShowcase.entries([]), []);
});

test('end-of-round reveal: least rare first and the rarest last (an Original after everything), each card held for its rarity', () => {
  const S = GB.CardShowcase;
  const e = S.entries(['hero-tokin-junior', 'laine', 'bahbreh', 'hero-buster', 'golden-giddy', 'hero-giddy']);
  assert.deepEqual(e.map(x => x.kind.id), ['bahbreh', 'laine', 'hero-giddy', 'hero-buster', 'hero-tokin-junior', 'golden-giddy'], 'collected list keeps the card list order');
  const order = S.revealOrder(e).map(x => x.kind.id);
  assert.deepEqual(order, ['bahbreh', 'hero-tokin-junior', 'hero-buster', 'laine', 'hero-giddy', 'golden-giddy']);
  const R = GB.CONFIG.card.rarity;
  assert.equal(S.holdFor({ kind: { rarity: 'rare' } }), R.rare.hold);
  assert.ok(S.holdFor({ kind: { rarity: 'rare' } }) > S.holdFor({ kind: { rarity: 'common' } }), 'a rare stays the star longer than a common');
  assert.ok(S.holdFor({ kind: { rarity: 'nonsense' } }) >= 900);
});
