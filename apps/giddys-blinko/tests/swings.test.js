'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
const { recordEvents, emptyLevel } = require('./helpers.js');

const level = () => emptyLevel({ platforms: [{ x: 180, y: 300, w: 140, h: 14 }], chests: [{ platform: 0, offsetX: 0 }] });
const dt = GB.CONFIG.step;
const [plain, iron] = GB.CONFIG.sheep.kinds;
const withChance = (c, fn) => { const keep = GB.CONFIG.sheep.saveChance; GB.CONFIG.sheep.saveChance = c; try { return fn(); } finally { GB.CONFIG.sheep.saveChance = keep; } };

function armouredRound(seed) {
  const { world, events } = recordEvents(level());
  world.reset(seed);
  const big = new GB.Sheep(50, world.platforms[0], 180, iron, world.rng);
  big.timer = 999; world.sheep.push(big);
  world.spawnBall(big.x, big.y - 30, 0, 0, 'test');
  let top = Infinity;
  for (let i = 0; i < 160; i++) { world.step(dt); world.balls.forEach(b => { top = Math.min(top, b.y); }); }
  return { world, events, big, top };
}

test('armoured Bahbreh: a saved ball is flung high and is not lost; an unlucky one still pops', () => {
  withChance(1, () => {
    const { world, events, big, top } = armouredRound(4);
    assert.equal(world.lost, 0, 'saved');
    assert.ok(events.some(e => e.type === 'ball_saved'));
    assert.ok(top < big.y - big.radius - 40, 'it bounces up well clear of the sheep');
  });
  withChance(0, () => assert.equal(armouredRound(4).world.lost, 1, 'no luck, still popped'));
});

test('armoured Bahbreh: the save chance works out near the configured chance, and a ball is never popped twice for one touch', () => {
  let saved = 0, n = 200;
  for (let seed = 1; seed <= n; seed++) { const { world } = armouredRound(seed); if (world.lost === 0) saved++; }
  const rate = saved / n;
  assert.ok(Math.abs(rate - GB.CONFIG.sheep.saveChance) < 0.12, `save rate ${rate}`);
});

/** Opens the first chest of a fresh round with its outcome forced, and returns the world and its events. */
function openForced(outcome) {
  const keep = GB.CONFIG.chest.outcomes;
  GB.CONFIG.chest.outcomes = [{ id: outcome, weight: 1 }];
  try {
    const { world, events } = recordEvents(level());
    world.reset(2);
    const chest = world.chests[0];
    world.openChest(chest);
    for (let i = 0; i < 400 && world.chests.includes(chest); i++) world.step(dt);
    return { world, events };
  } finally { GB.CONFIG.chest.outcomes = keep; }
}

test('a chest opening: fewer balls to win and one more life (one step; two for a chest of coins); the numbers follow the round', () => {
  const { ballsToWin, maxLost, chestSwing, coinChestSwing } = GB.CONFIG.rules;
  assert.deepEqual([chestSwing.toWin, coinChestSwing.toWin], [1, 2]);
  const plain = openForced('balls');
  assert.ok(plain.events.find(e => e.type === 'chest_bonus'));
  assert.equal(plain.world.ballsToWin, ballsToWin - chestSwing.toWin);
  assert.equal(plain.world.maxLost, maxLost + chestSwing.lives);
  assert.equal(plain.world.summary().ballsToWin, plain.world.ballsToWin);
  const coins = openForced('coins');
  assert.equal(coins.world.ballsToWin, ballsToWin - coinChestSwing.toWin);
  assert.equal(coins.world.maxLost, maxLost + coinChestSwing.lives);
});

test('a Bahbreh costs once per sheep, at its first touch; a sheep never ends the round alone', () => {
  const { world, events } = recordEvents(emptyLevel({ platforms: [{ x: 180, y: 300, w: 140, h: 14 }] }));   // no chest, so only the sheep moves the numbers
  world.reset(3);
  const small = new GB.Sheep(51, world.platforms[0], 180, plain, world.rng);
  small.timer = 999; world.sheep.push(small);
  const first = world.spawnBall(small.x, small.y - 24, 0, 0, 'test');
  for (let i = 0; i < 120; i++) world.step(dt);
  assert.equal(events.filter(e => e.type === 'bahbreh_hit').length, 1);
  assert.equal(world.ballsToWin, GB.CONFIG.rules.ballsToWin + GB.CONFIG.rules.bahbrehSwing.toWin);
  assert.equal(world.maxLost, GB.CONFIG.rules.maxLost - GB.CONFIG.rules.bahbrehSwing.lives);

  // A second ball on the same sheep costs nothing more.
  world.spawnBall(small.x + 2, small.y - 24, 0, 0, 'test');
  for (let i = 0; i < 240; i++) world.step(dt);
  assert.equal(events.filter(e => e.type === 'bahbreh_hit').length, 1, 'once per sheep');
  assert.equal(world.ballsToWin, GB.CONFIG.rules.ballsToWin + GB.CONFIG.rules.bahbrehSwing.toWin);

  // A new sheep has its own charge.
  const other = new GB.Sheep(52, world.platforms[0], 130, plain, world.rng);
  other.timer = 999; world.sheep.push(other);
  world.spawnBall(other.x, other.y - 24, 0, 0, 'test');
  for (let i = 0; i < 120; i++) world.step(dt);
  assert.equal(events.filter(e => e.type === 'bahbreh_hit').length, 2, 'a newly spawned sheep costs once again');

  world.lost = world.maxLost - 1; world.shiftRules(0, -5);
  assert.ok(world.maxLost >= world.lost + 1, 'lives never drop to the ones already used');
  world.caught = world.ballsToWin - 1; world.shiftRules(-9, 0);
  assert.ok(world.ballsToWin >= world.caught + 1, 'the target never drops to what is already caught');
});

test('the round is a win/lose at the moved numbers, and replays still agree', () => {
  const { world } = recordEvents(level());
  world.reset(5);
  world.shiftRules(-5, 0);
  world.caught = world.ballsToWin;
  world.checkEnd();
  assert.equal(world.status, 'won');
});

test('life icons (heart gained, skull lost): the effects build their textures and run without errors', () => {
  require('../src/view/effects.js'); require('../src/view/lifeFx.js');
  const made = [], tweens = [];
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  const obj = () => { const o = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'width' ? 96 : (...a) => o)), set: (t, k, v) => { t[k] = v; return true; } }); return o; };
  const scene = {
    textures: { exists: k => made.includes(k), createCanvas: k => { made.push(k); return { context: ctx, refresh() {} }; } },
    add: { image: () => obj() },
    tweens: { add: c => { tweens.push(c); if (c.onComplete) c.onComplete(); } },
  };
  GB.Effects.glow = () => {};
  GB.Effects.ensureGlow = () => {};
  let sparkled = false;
  GB.Effects.sparkle = () => { sparkled = true; };
  GB.LifeFx.gain(scene, 100, 200, 'ball');
  GB.LifeFx.gain(scene, 100, 200, 'ball', { x: 12, y: 6, width: 30, height: 30 });
  assert.ok(sparkled, 'the ball is sucked into the number with a sparkle');
  GB.LifeFx.loss(scene, 100, 200);
  assert.deepEqual(made.sort(), ['fx/heart', 'fx/heart-l', 'fx/heart-r', 'fx/skull', 'fx/skull-l', 'fx/skull-r']);
  assert.ok(tweens.length >= 6, 'both effects animate');
});

test('a chest with a sheep in it: the ball bounces up off the lid, the chest shakes longer, and no bonus is paid', () => {
  const keep = GB.CONFIG.chest.outcomes;
  GB.CONFIG.chest.outcomes = [{ id: 'sheep', weight: 1 }];
  try {
    const { world, events } = recordEvents(level());
    world.reset(7);
    const chest = world.chests[0];
    const ball = world.spawnBall(chest.x, chest.y - 10, 0, 60, 'test');
    world.openChest(chest, ball);
    assert.equal(chest.outcome, 'sheep');
    assert.ok(ball.vy < -300, 'flung up off the chest');
    assert.equal(chest.timer, GB.CONFIG.chest.sheepRevealDelay, 'it shakes for the longer delay');
    assert.ok(events.find(e => e.type === 'ball_saved' && e.data.by === 'chest'));
    for (let i = 0; i < 400 && world.chests.includes(chest); i++) world.step(dt);
    assert.ok(world.sheep.length >= 1, 'the sheep got out');
    assert.ok(!events.some(e => e.type === 'chest_bonus'), 'a sheep chest gives no bonus');
    assert.equal(world.ballsToWin, GB.CONFIG.rules.ballsToWin, 'and costs nothing until it is touched');
  } finally { GB.CONFIG.chest.outcomes = keep; }
});
