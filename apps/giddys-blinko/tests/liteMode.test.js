'use strict';
// Lite mode (src/core/liteMode.js): one switch that only takes features away, with advanced rows under it; a plug-in the game works without.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { GB } = require('./helpers');
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/core/liteMode.js'), 'utf8'), { filename: 'src/core/liteMode.js' });
const L = GB.LiteMode;

test('off, Lite mode changes nothing: normal frame rate, full sharpness, full shimmer and sparkles, every character', () => {
  const s = { liteMode: false, liteFps: 30, liteSharp: 1, liteShimmer: 0, liteSparkles: 0.5, litePreload: 0 };   // tuning kept from before does not count while it is off
  assert.deepEqual(['liteFps', 'liteSharp', 'liteShimmer', 'liteSparkles', 'litePreload'].map(k => L.value(s, k)), [60, 0, 2, 1, 2]);
  assert.equal(L.pace({ settings: s }, 40), 40);
  assert.equal(L.count({ settings: s }, 10), 10);
  assert.equal(L.boot(s, 3), 3, 'the screen\'s own density, up to 3x');
  assert.deepEqual(L.rows(s).map(r => r.key), ['liteMode'], 'only the switch shows');
});

test('the switch on: the presets fill in the first time, later tuning is kept, and the advanced rows show under it', () => {
  const s = { liteMode: true };
  L.switched(s);
  assert.deepEqual({ fps: s.liteFps, sharp: s.liteSharp, shimmer: s.liteShimmer, sparkles: s.liteSparkles, preload: s.litePreload }, { fps: 0, sharp: 2, shimmer: 1, sparkles: 0.5, preload: 0 });
  s.liteShimmer = 0; s.liteMode = false; s.liteMode = true; L.switched(s);
  assert.equal(s.liteShimmer, 0, 'the player\'s own choice stays');
  assert.deepEqual(L.rows(s).map(r => r.key), ['liteMode', 'liteFps', 'liteSharp', 'liteShimmer', 'liteSparkles', 'litePreload']);
  assert.ok(L.rows(s).slice(1).every(r => r.choices.every(c => c[0].length <= 5)), 'labels fit the switch');
});

test('each Lite choice only takes away: sharpness cap, calm or resting shimmer, half sparkles, fewer characters preloaded', () => {
  const was = GB.CONFIG.themeAssets.preload;
  try {
    const s = { liteMode: true, liteFps: 0, liteSharp: 2, liteShimmer: 1, liteSparkles: 0.5, litePreload: 0 };
    assert.equal(L.boot(s, 3), 2, 'capped at 2x');
    assert.equal(L.boot(s, 1), 1, 'never more than the screen has');
    assert.equal(GB.CONFIG.themeAssets.preload, 'picked', 'ONE: only the character in play');
    s.litePreload = 1; L.boot(s, 2); assert.equal(GB.CONFIG.themeAssets.preload, 'idle');
    assert.equal(L.pace({ settings: s }, 40), 66, 'calm: about 15 times a second');
    assert.equal(L.pace({ settings: s }, 100), 100, 'never faster than its own pace');
    s.liteShimmer = 0; assert.equal(L.pace({ settings: s }, 40), Infinity, 'off: it rests');
    assert.equal(L.count({ settings: s }, 10), 5);
    assert.equal(L.count({ settings: s }, 1), 1, 'at least one');
  } finally { GB.CONFIG.themeAssets.preload = was; }
});

function fakeLoop() {
  const log = [];
  const loop = { running: true, fpsLimit: 0, hasFpsLimit: false, _limitRate: 0, _target: 16.6, forceSetTimeOut: false,
    step() {}, stepLimitFPS() {}, raf: { stop: () => log.push('stop'), start: fn => log.push(fn.name.includes('stepLimitFPS') ? 'limited' : 'free') } };
  return { loop, log };
}

test('frame rate: 30 caps the loop, AUTO drops to 30 while frames are missed and tries the full rate again later; the world steps are fixed', () => {
  const { loop, log } = fakeLoop(), scene = { game: { loop }, settings: { liteMode: true, liteFps: 30 } };
  L.apply(scene);
  assert.equal(loop.fpsLimit, 30);
  assert.ok(loop._limitRate < 1000 / 30 && loop._limitRate > 1000 / 31 - 2, 'a little under a frame so jitter never skips one');
  assert.deepEqual(log, ['stop', 'limited']);
  scene.settings.liteFps = 0; L.apply(scene);
  assert.equal(loop.fpsLimit, 0, 'AUTO starts at the full rate');
  let now = 0;
  for (let i = 0; i < 150; i++) { now += 30; L.tick(scene, 30, now); }   // frames taking 30 ms
  assert.equal(loop.fpsLimit, 30, 'missed frames: down to 30');
  const dropped = scene.liteAuto.since;   // when it went down to 30
  for (let i = 0; i < 500 && loop.fpsLimit === 30; i++) { now += 33; L.tick(scene, 33, now); }   // at 30 every frame is 33 ms
  assert.equal(loop.fpsLimit, 0, 'later it tries the full rate again');
  assert.ok(now - dropped >= 12000, 'after 12 s');
  for (let i = 0; i < 300; i++) { now += 16; L.tick(scene, 16, now); }
  assert.equal(loop.fpsLimit, 0, 'and stays there while frames keep up');
  scene.settings.liteMode = false; L.apply(scene);
  assert.equal(scene.liteAuto, null, 'Lite mode off: no watching, no cap');
  assert.equal(loop.fpsLimit, 0);
  assert.ok(fs.readFileSync(path.join(__dirname, '..', 'src/scenes/gameScene.js'), 'utf8').includes('this.stepper.advance(delta / 1000'), 'the round runs in fixed steps, so scores and replays do not change');
});

test('one suggestion, once ever: a phone that keeps missing frames in a round with Lite mode off', () => {
  let asked = 0;
  const scene = { state: 'play', settings: { liteMode: false }, onLiteSuggest: () => asked++ };
  let now = 0;
  for (let i = 0; i < 400; i++) { now += 40; L.tick(scene, 40, now); }
  assert.equal(asked, 1);
  assert.equal(scene.settings.liteHint, true, 'remembered, never asked again');
  const fine = { state: 'play', settings: { liteMode: false }, onLiteSuggest: () => asked++ };
  for (let i = 0; i < 600; i++) { now += 16; L.tick(fine, 16, now); }
  assert.equal(asked, 1, 'a phone that keeps up is not asked');
  const lite = { state: 'play', settings: { liteMode: true }, onLiteSuggest: () => asked++ };
  for (let i = 0; i < 400; i++) { now += 40; L.tick(lite, 40, now); }
  assert.equal(asked, 1, 'not with Lite mode on');
});

test('a plug-in: every place asks only if it is there, Settings shows its rows only then, and the page loads it after the motion switch', () => {
  const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ['src/view/effects.js', 'src/view/holoStrip.js', 'src/view/cardBack.js', 'src/host.js', 'src/scenes/gameScene.js'].forEach(f => assert.ok(/GB\.LiteMode \?|if \(GB\.LiteMode\)/.test(src(f)), f));
  assert.ok(src('src/view/settingsScreen.js').includes('GB.LiteMode ? GB.LiteMode.rows(settings) : []'));
  const html = src('index.html');
  assert.ok(html.indexOf('src/core/liteMode.js') > html.indexOf('src/core/motion.js'));
});
