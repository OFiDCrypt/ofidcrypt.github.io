'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GB, dt, emptyLevel, run, recordEvents, botRound, fingerprint } = require('./helpers');

test('a tap outside the sky zone drops nothing', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  assert.equal(world.drop(100, GB.CONFIG.layout.skyHeight + 1), null);
  assert.equal(world.balls.length, 0);
  assert.equal(world.drops.length, 0);
});

test('a tap in the sky zone drops a ball, kept inside the margin', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  const ball = world.drop(0, 0);
  assert.ok(ball);
  const m = GB.CONFIG.layout.dropMargin;
  assert.equal(ball.x, m);
  assert.equal(ball.y, 0, 'the playfield top is a normal place to drop from (the scene keeps it on screen)');
  assert.deepEqual(world.drops, [{ tick: 0, x: 0, y: 0 }]);
});

test('on a tall screen the sky reaches above the playfield: the ball starts higher, down to one fixed limit on every device', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  const m = GB.CONFIG.layout.dropMargin, limit = m - GB.CONFIG.view.maxExtra;
  assert.equal(world.drop(100, -60).y, -60);
  assert.equal(world.drop(100, -5000).y, limit, 'never higher than the same limit for everyone');
  assert.equal(world.drops.length, 2);
});

test('non-numeric taps are ignored', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  assert.equal(world.drop(NaN, 10), null);
  assert.equal(world.drop(10, Infinity), null);
});

test('a dropped ball falls, lands, and is collected by the hero', () => {
  const { world, events } = recordEvents(emptyLevel());
  world.reset(1);
  world.drop(300, 50);
  run(world, 20);
  assert.equal(world.caught, 1);
  assert.equal(world.balls.length, 0);
  assert.ok(events.some(e => e.type === 'ball_caught'));
});

test('a spike pops a ball and counts as a loss', () => {
  const { world, events } = recordEvents(emptyLevel({ spikes: [{ x: 100, y: 100, speed: 0 }] }));
  world.reset(1);
  world.drop(100, 50);
  run(world, 2);
  assert.equal(world.lost, 1);
  assert.equal(world.caught, 0);
  assert.ok(events.some(e => e.type === 'ball_popped'));
});

test('the maximum number of popped balls loses the round, and the round ends once', () => {
  const { world, events } = recordEvents(emptyLevel({ spikes: [{ x: 100, y: 100, speed: 0 }] }));
  world.reset(1);
  for (let i = 0; i < GB.CONFIG.rules.maxLost; i++) { world.drop(100, 50); run(world, 1); }
  assert.equal(world.status, 'lost');
  assert.equal(events.filter(e => e.type === 'round_ended').length, 1);
  const ticks = world.tick;
  world.step(dt);
  assert.equal(world.tick, ticks, 'no stepping after the round ends');
  assert.equal(world.drop(100, 50), null, 'no drops after the round ends');
});

test('the target number of caught balls wins the round', () => {
  const { world, events } = recordEvents(emptyLevel());
  world.reset(1);
  const target = GB.CONFIG.rules.ballsToWin;
  for (let i = 0; i < target; i++) { world.drop(20 + (i % 10) * 32, 50); run(world, 1.5); }
  run(world, 60);
  assert.equal(world.status, 'won');
  assert.equal(world.caught, target);
  const end = events.find(e => e.type === 'round_ended');
  assert.equal(end.data.status, 'won');
  assert.equal(end.data.replay.seed, 1);
  assert.equal(end.data.replay.drops.length, target);
});

test('a ball settles on a floating platform, then drifts off and falls', () => {
  const { world } = recordEvents(emptyLevel({ platforms: [{ x: 180, y: 300, w: 100, h: 14 }] }));
  world.reset(1);
  world.drop(200, 100);
  run(world, 2.5);
  assert.ok(world.balls[0] && world.balls[0].y < 295, 'resting on the platform');
  run(world, 30);
  assert.ok(world.balls.every(b => b.y > 300), 'rolled off the platform');
});

test('a ball on a wall-side platform rolls toward the free end (never stuck against the wall)', () => {
  const { world } = recordEvents(emptyLevel({ platforms: [{ x: 55, y: 300, w: 110, h: 14 }] }));
  world.reset(1);
  world.drop(20, 100);
  run(world, 3);
  assert.ok(world.balls[0].y < 295, 'resting on the platform');
  run(world, 40);
  assert.ok(world.balls.every(b => b.y > 300), 'rolled off the free end');
});

test('a ball touching a chest opens it and the reward arrives after the delay', () => {
  const level = emptyLevel({ platforms: [{ x: 180, y: 300, w: 100, h: 14 }], chests: [{ platform: 0, offsetX: 0 }] });
  const { world, events } = recordEvents(level);
  world.reset(5);
  world.drop(180, 100);
  run(world, 1.2);

  const types = events.map(e => e.type);
  assert.ok(types.includes('chest_opening'));
  assert.ok(types.includes('chest_revealed'));
  assert.ok(types.indexOf('chest_opening') < types.indexOf('chest_revealed'));
  assert.equal(world.chests.length, 0);

  const outcome = events.find(e => e.type === 'chest_revealed').data.outcome;
  assert.ok(GB.CONFIG.chest.outcomes.some(o => o.id === outcome));
  if (outcome === 'balls') assert.equal(events.filter(e => e.type === 'ball_spawned' && e.data.source === 'chest').length, GB.CONFIG.chest.ballCount);
  else assert.ok(world.coins.length > 0 || world.coinCount > 0 || world.cards.length > 0 || world.cardsCollected.length > 0);
});

test('every configured chest outcome has a reward', () => {
  GB.CONFIG.chest.outcomes.forEach(({ id: name }) => {
    assert.equal(typeof GB.rewards[name].apply, 'function', name);
    assert.equal(typeof GB.rewards[name].label, 'string', name);
  });
});

test('coins are collected by the hero and counted', () => {
  const { world, events } = recordEvents(emptyLevel());
  world.reset(1);
  for (let i = 0; i < 5; i++) world.spawnCoin(300, 500, 0, 0);
  run(world, 20);
  assert.equal(world.coinCount, 5);
  assert.equal(events.filter(e => e.type === 'coin_collected').length, 5);
});

test('the same seed and drops give an identical simulation, bit for bit', () => {
  const a = botRound(GB.levels.level1, 4242, { maxSeconds: 40 });
  const b = botRound(GB.levels.level1, 4242, { maxSeconds: 40 });
  assert.equal(fingerprint(a), fingerprint(b));
});

test('a different seed changes the round', () => {
  const a = botRound(GB.levels.level1, 1, { maxSeconds: 10 });
  const b = botRound(GB.levels.level1, 2, { maxSeconds: 10 });
  assert.notEqual(fingerprint(a), fingerprint(b));
});

test('no ball ever has an invalid position or speed over many rounds', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const w = new GB.World(GB.levels.level1);
    w.reset(seed);
    const rng = new GB.Rng(seed);
    for (let i = 0; i < 120 * 30 && w.status === 'playing'; i++) {
      if (i % 40 === 0) w.drop(rng.next() * 360, rng.next() * 150);
      w.step(dt);
      for (const b of w.balls) {
        assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy), `seed ${seed}`);
        assert.ok(b.x >= 0 && b.x <= GB.CONFIG.width && b.y <= GB.CONFIG.height, `seed ${seed} out of bounds`);
        assert.ok(Math.hypot(b.vx, b.vy) <= GB.CONFIG.physics.maxSpeed + 1e-6, `seed ${seed} too fast`);
      }
    }
  }
});

test('balls resting on each other do not sink into the floor or leak', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(3);
  // Drop a tight pile far from the hero's reach so it stays put for a while.
  for (let i = 0; i < 6; i++) { world.drop(20, 50); run(world, 0.4); }
  run(world, 1);
  for (const b of world.balls) assert.ok(b.y <= GB.CONFIG.height - GB.CONFIG.layout.groundHeight - b.radius + 1e-6);
});

test('difficulty rises with progress: bars spin faster and sheep are likelier, from CONFIG.difficulty', () => {
  const world = new GB.World(GB.levels.level1);
  world.reset(1);
  const cfg = GB.CONFIG.difficulty;
  assert.deepEqual(GB.Difficulty.at(world), { barSpeed: cfg.barSpeed[0], sheepWeight: cfg.sheepWeight[0] });
  world.caught = GB.CONFIG.rules.ballsToWin;
  assert.deepEqual(GB.Difficulty.at(world), { barSpeed: cfg.barSpeed[1], sheepWeight: cfg.sheepWeight[1] });
  world.caught = GB.CONFIG.rules.ballsToWin / 2;
  assert.ok(Math.abs(GB.Difficulty.at(world).barSpeed - (cfg.barSpeed[0] + cfg.barSpeed[1]) / 2) < 1e-9);
  world.caught = 999;
  assert.equal(GB.Difficulty.progress(world), 1, 'never past the end');
});

test('a bar spins faster late in the round than at the start', () => {
  const spin = caught => {
    const w = new GB.World(GB.levels.level1);
    w.reset(1);
    w.caught = caught;
    const bar = w.bars[0], before = bar.rotation;
    w.step(1 / 120);
    return Math.abs(GB.wrapAngle(bar.rotation - before));
  };
  assert.ok(spin(GB.CONFIG.rules.ballsToWin - 1) > spin(0));
});

test('a crate of balls releases ballCount balls that all count when caught', () => {
  const { world, events } = recordEvents(emptyLevel({ platforms: [{ x: 180, y: 300, w: 100, h: 14 }], chests: [{ platform: 0, x: 180 }] }));
  world.reset(1);
  const chest = world.chests[0];
  GB.rewards.balls.apply(world, chest);
  assert.equal(world.balls.length, GB.CONFIG.chest.ballCount);
  assert.equal(events.filter(e => e.type === 'ball_spawned' && e.data.source === 'chest').length, GB.CONFIG.chest.ballCount);
  world.caught = 3; world.ballScore = 30;   // (set directly: the real count comes from catchBall)
  assert.equal(world.ballPoints(), 3 * GB.CONFIG.scoring.ballPoints, 'every caught ball is a bouncy ball worth ballPoints');
  assert.equal(world.points(), 30);
});

test('a random-start spike begins each round somewhere along its path, the same for the same seed', () => {
  const level = emptyLevel({ spikes: [{ x: 40, y: 200, speed: 70, randomStart: true }, { x: 100, y: 300, speed: 0 }] });
  const starts = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const a = new GB.World(level, () => {}); a.reset(seed);
    const b = new GB.World(level, () => {}); b.reset(seed);
    assert.equal(a.spikes[0].x, b.spikes[0].x, 'same seed, same start');
    assert.ok(a.spikes[0].x >= GB.CONFIG.spike.edgeMargin && a.spikes[0].x <= GB.CONFIG.width - GB.CONFIG.spike.edgeMargin, 'inside its path');
    assert.equal(a.spikes[1].x, 100, 'a spike without randomStart keeps its fixed start');
    starts.add(Math.round(a.spikes[0].x / 10));
  }
  assert.ok(starts.size > 10, 'the start varies from round to round');
});
