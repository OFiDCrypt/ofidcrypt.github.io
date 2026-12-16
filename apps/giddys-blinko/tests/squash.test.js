const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
require('../src/view/effects.js');

/** A sprite and a scene whose tweens jump straight to their goal and never come back (the worst case: every squash is cut off). */
function fake() {
  const sprite = { scaleX: 0.3, scaleY: 0.3, setScale(x, y) { this.scaleX = x; this.scaleY = y === undefined ? x : y; return this; } };
  const scene = { tweens: { killTweensOf() {}, add(cfg) { sprite.scaleX = cfg.scaleX; sprite.scaleY = cfg.scaleY; } } };
  return { sprite, scene };
}

test('squash never compounds: 50 cut-off squashes in a row still aim at the same size', () => {
  const { sprite, scene } = fake();
  for (let i = 0; i < 50; i++) GB.Effects.squash(scene, sprite);
  assert.ok(Math.abs(sprite.scaleX - 0.3 * 1.1) < 1e-9 && Math.abs(sprite.scaleY - 0.3 * 0.92) < 1e-9, `${sprite.scaleX}, ${sprite.scaleY}`);
});

test('a squash that is finished or stopped puts the sprite back to its resting size', () => {
  const sprite = { scaleX: 0.3, scaleY: 0.3, setScale(x, y) { this.scaleX = x; this.scaleY = y === undefined ? x : y; return this; } };
  let cfg;
  const scene = { tweens: { killTweensOf() {}, add(c) { cfg = c; } } };
  GB.Effects.squash(scene, sprite);
  sprite.scaleX = 0.33;   // mid-squash
  cfg.onStop();
  assert.equal(sprite.scaleX, 0.3);
  sprite.scaleX = 0.5; cfg.onComplete();
  assert.equal(sprite.scaleX, 0.3);
});
