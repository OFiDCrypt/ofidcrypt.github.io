'use strict';
// The shared Liquidity loading module (src/liquidity/loading.js): app-agnostic loader types on one base, a registry, the mirrored crossover.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('../src/liquidity/loading.js');
const L = globalThis.LiquidityLoading;

function fakeScene() {
  const tweens = [];
  const obj = () => { const o = { alpha: 1, angle: 0, visible: true, x: 0, y: 0, scene: true };
    Object.assign(o, { setAlpha(a) { o.alpha = a; return o; }, setVisible(v) { o.visible = v; return o; }, setAngle(a) { o.angle = a; return o; }, setPosition(x, y) { o.x = x; o.y = y; return o; },
      setOrigin() { return o; }, setDisplaySize() { return o; }, setBlendMode() { return o; }, setX(x) { o.x = x; return o; }, destroy() { o.scene = null; } }); return o; };
  return { log: tweens, add: { graphics: obj, image: obj }, textures: { exists: () => true, createCanvas: () => null },
    tweens: { add: c => { const t = { c, stopped: false, stop() { t.stopped = true; } }; tweens.push(t); if (c.onUpdate && c.targets && 't' in c.targets) { c.targets.t = 1; c.onUpdate(); } if (c.onComplete && !c.repeat) c.onComplete(); return t; } } };
}

test('the crossover is mirrored: the old look fades out by half way, the change happens there, the new one fades in', () => {
  assert.deepEqual(L.mix(0), { out: 1, in: 0, swapped: false });
  assert.equal(L.mix(0.25).swapped, false);
  assert.equal(L.mix(0.5).swapped, true);
  assert.deepEqual(L.mix(1), { out: 0, in: 1, swapped: true });
  assert.ok(Math.abs(L.mix(0.25).out - L.mix(0.75).in) < 1e-9, 'out at a quarter = in at three quarters');
});

test('one base, a variant per type named by its look (never an app), a registry so a new type is one class; CSS class names to match', () => {
  assert.deepEqual(L.phaser.types(), ['spinner', 'holo-pass']);
  const scene = fakeScene();
  const sp = L.phaser.create('spinner', scene, { draws: [() => {}] });
  assert.ok(sp instanceof L.phaser.Loader);
  assert.equal(sp.cssClass, 'lq-loader lq-loader--spinner');
  class Dots extends L.phaser.Loader {}
  L.phaser.register('dots', Dots);
  assert.equal(L.phaser.create('dots', scene).cssClass, 'lq-loader lq-loader--dots');
  assert.throws(() => L.phaser.create('nope', scene));
  const src = fs.readFileSync(path.join(__dirname, '../src/liquidity/loading.js'), 'utf8');
  assert.ok(!/blinko|giddy|trip sheet|card book/i.test(src.replace(/the card holo strip|card light passes|a card\)/gi, '')), 'no app words in the shared module');
});

test('a spinner turns while shown and the value changes half way through its fade; with motion off it swaps at once and never turns', () => {
  const scene = fakeScene(); let swapped = 0;
  const sp = L.phaser.create('spinner', scene, { draws: [() => {}, () => {}], motion: () => true });
  sp.show(true, () => swapped++);
  assert.equal(swapped, 1);
  assert.ok(scene.log.some(t => t.c.repeat === -1 && t.c.duration === L.TIMING.turnMs), 'turning');
  assert.ok(sp.parts.every(g => g.visible && g.alpha === 1));
  sp.show(false, () => swapped++);
  assert.equal(swapped, 2);
  assert.ok(sp.parts.every(g => !g.visible), 'hidden and still after fading out');
  const still = fakeScene(), sp2 = L.phaser.create('spinner', still, { draws: [() => {}], motion: () => false });
  sp2.show(true);
  assert.equal(still.log.length, 0, 'no turning, no fade');
});

test('a holo pass loops over its area, and rests (no movement) when the app says still: motion off or shimmer off', () => {
  const scene = fakeScene();
  const hp = L.phaser.create('holo-pass', scene, { x: 0, y: 0, w: 300, h: 200, motion: () => true, pace: () => 40 });
  assert.ok(scene.log.some(t => t.c.repeat === -1 && t.c.duration === L.TIMING.passMs));
  hp.destroy();
  assert.ok(scene.log[0].stopped);
  const calm = fakeScene(); L.phaser.create('holo-pass', calm, { x: 0, y: 0, w: 300, h: 200, motion: () => true, pace: () => 66 });
  assert.equal(calm.log[0].c.duration, L.TIMING.passMs * 1.5, 'calmer pace: slower');
  const off = fakeScene(); L.phaser.create('holo-pass', off, { x: 0, y: 0, w: 300, h: 200, motion: () => true, pace: () => Infinity });
  assert.equal(off.log.length, 0);
  const noMotion = fakeScene(); L.phaser.create('holo-pass', noMotion, { x: 0, y: 0, w: 300, h: 200, motion: () => false });
  assert.equal(noMotion.log.length, 0);
});
