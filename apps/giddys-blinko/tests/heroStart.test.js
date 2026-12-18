'use strict';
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

function rig(state) {
  const scene = { state, time: { now: 0 } };
  const sprite = { flipX: false, played: [], play(k) { this.played.push(k.split('/').pop()); }, setFlipX(v) { this.flipX = v; return this; } };
  const hero = { x: 180, dir: 1 };
  const a = new GB.HeroAnimator(scene, sprite, hero, GB.themes.rex);
  return { scene, sprite, hero, a, world: { status: 'playing', balls: [] } };
}

test("Rex stands front-on on the home screen, slides off facing front, and turns into his walk at the first rope", () => {
  const r = rig(GB.STATE.MENU);
  r.a.update(r.world);
  assert.equal(r.a.clip, 'idle', 'level and facing front on the home screen');
  r.scene.state = GB.STATE.PLAY; r.scene.time.now = 100;
  r.a.update(r.world);
  assert.equal(r.a.clip, 'idle', 'no half-finished walk or early turn at the start');
  r.hero.x = 320; r.scene.time.now = 2000;
  r.a.update(r.world);
  assert.equal(r.a.clip, 'idle');
  r.hero.dir = -1; r.scene.time.now = 2100;   // reached the rope and turned round
  r.a.update(r.world);
  assert.equal(r.a.clip, 'turnIn', 'turns from front-on into the walk, now heading left');
  r.scene.time.now = 2200; r.a.update(r.world);
  assert.equal(r.sprite.flipX, true);
});

test('characters without a front-facing start keep walking from the first frame', () => {
  const scene = { state: GB.STATE.PLAY, time: { now: 0 } };
  const sprite = { play() {}, setFlipX() { return this; } };
  const a = new GB.HeroAnimator(scene, sprite, { x: 180, dir: 1 }, GB.themes.buster);
  a.update({ status: 'playing', balls: [] });
  assert.equal(a.clip, 'move');
});
