const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
const { recordEvents, emptyLevel } = require('./helpers.js');

const level = () => emptyLevel({ platforms: [{ x: 180, y: 300, w: 140, h: 14 }], chests: [{ platform: 0, offsetX: 0 }] });
const dt = GB.CONFIG.step;

function withSheep(kindIndex = 0, seed = 4) {
  const { world, events } = recordEvents(level());
  world.reset(seed);
  const chest = world.chests[0];
  const sheep = new GB.Sheep(99, world.platforms[0], chest.x, GB.CONFIG.sheep.kinds[kindIndex], world.rng);
  world.sheep.push(sheep);
  return { world, events, sheep };
}

test('a sheep walks its platform, never leaves it, jumps, spins in the air and lands upright', () => {
  const { world, sheep } = withSheep();
  const left = 180 - 70, right = 180 + 70;
  let jumped = false, maxSpin = 0, minX = 1e9, maxX = -1e9, landed = 0, wasAir = false;
  for (let i = 0; i < 120 * 20; i++) {
    world.hero.x = 20;   // irrelevant here, keeps things simple
    sheep.update(dt, world.rng);
    minX = Math.min(minX, sheep.x); maxX = Math.max(maxX, sheep.x);
    if (sheep.airborne) { jumped = true; maxSpin = Math.max(maxSpin, Math.abs(sheep.angle)); }
    if (wasAir && !sheep.airborne) landed++;
    wasAir = sheep.airborne;
    assert.ok(sheep.y <= sheep.groundY() + 1e-9, 'never below the shelf');
  }
  assert.ok(jumped && landed >= 3, 'jumps repeatedly');
  assert.ok(maxSpin > 1, 'spins while airborne');
  assert.ok(minX >= left + sheep.radius - 1e-9 && maxX <= right - sheep.radius + 1e-9, 'stays on the platform');
  assert.ok(maxX - minX > 30, 'walks around');
});

test('balls bounce off a sheep instead of passing through it', () => {
  const { world, sheep } = withSheep();
  sheep.timer = 999;   // keep it still
  const ball = world.spawnBall(sheep.x, sheep.y - 40, 0, 0, 'test');
  let bounced = false;
  for (let i = 0; i < 120 * 2; i++) {
    sheep.update(dt, world.rng);
    ball.update(dt);
    if (sheep.collide(ball)) bounced = true;
    assert.ok(GB.len(ball.x - sheep.x, ball.y - sheep.y) >= sheep.radius + GB.CONFIG.ball.radius - 1e-6, 'never inside the sheep');
  }
  assert.ok(bounced);
});

test('a chest can release a sheep; at most CONFIG.sheep.max live, and they leave after their time', () => {
  const { world, events } = recordEvents(level());
  world.reset(2);
  const chest = world.chests[0];
  for (let i = 0; i < GB.CONFIG.sheep.max + 2; i++) GB.rewards.sheep.apply(world, chest);
  assert.equal(world.sheep.length, GB.CONFIG.sheep.max);
  assert.equal(events.filter(e => e.type === 'sheep_left').length, 2);
  assert.ok(events.some(e => e.type === 'sheep_spawned' && ['sheep', 'iron'].includes(e.data.kind)));
  for (let i = 0; i < Math.ceil((GB.CONFIG.sheep.lifeSeconds + 1) / dt); i++) world.stepSheep(dt);
  assert.equal(world.sheep.length, 0);
});

test('Bahbreh and Armoured Bahbreh: the armoured one is slower, and it pops balls instead of bouncing them', () => {
  const [plain, iron] = GB.CONFIG.sheep.kinds;
  assert.deepEqual([plain.name, iron.name], ['Bahbreh', 'Armoured Bahbreh']);
  assert.ok(iron.radius > plain.radius && iron.walk < plain.walk);
  assert.ok(iron.pops && !plain.pops);

  const keepChance = GB.CONFIG.sheep.saveChance;
  GB.CONFIG.sheep.saveChance = 0;   // this test is about the pop itself; the save chance has its own test
  const { world, events } = recordEvents(level());
  world.reset(4);
  const big = new GB.Sheep(50, world.platforms[0], 180, iron, world.rng);
  big.timer = 999;
  world.sheep.push(big);
  world.spawnBall(big.x, big.y - 30, 0, 0, 'test');
  for (let i = 0; i < 120; i++) world.step(dt);
  const popped = events.find(e => e.type === 'ball_popped');
  assert.ok(popped && popped.data.by === 'iron', 'the ball is lost');
  assert.equal(world.lost, 1);
  GB.CONFIG.sheep.saveChance = keepChance;

  // the plain sheep only bounces
  const { world: w2 } = recordEvents(level());
  w2.reset(4);
  const small = new GB.Sheep(51, w2.platforms[0], 180, plain, w2.rng);
  small.timer = 999;
  w2.sheep.push(small);
  w2.spawnBall(small.x, small.y - 30, 0, 0, 'test');
  for (let i = 0; i < 120; i++) w2.step(dt);
  assert.equal(w2.lost, 0);
});

test('rounds with sheep still replay exactly', () => {
  const lv = GB.levels.level1;
  const { world } = recordEvents(lv);
  world.reset(21);
  for (let i = 0; i < 120 * 60 && world.status === 'playing'; i++) {
    if (i % 50 === 0) world.drop(40 + (i % 9) * 35, 40);
    world.step(dt);
  }
  const s = world.summary();
  assert.ok(GB.Replay.verify(lv, s.replay, s).ok);
});

test('the view blends between steps: halfway sits between the old and new position', () => {
  const stepper = new GB.FixedStepper();
  stepper.advance(dt * 1.5, () => true);
  assert.ok(Math.abs(stepper.alpha() - 0.5) < 1e-9);
});
