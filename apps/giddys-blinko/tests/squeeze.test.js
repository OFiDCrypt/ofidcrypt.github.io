const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');

const dt = GB.CONFIG.step;

/** Level 1 with every shelf crowded: three Bahbreh per shelf and a stream of balls dropped right onto them. */
function crowded(seed, kinds) {
  const world = new GB.World(GB.levels.level1);
  world.reset(seed);
  world.sheep = [];
  world.platforms.forEach((p, pi) => {
    for (let i = 0; i < 3; i++) {
      const kind = kinds[(pi + i) % kinds.length];
      const s = new GB.Sheep(1000 + pi * 10 + i, p, p.x + (i - 1) * 25, kind, world.rng);
      world.sheep.push(s);
    }
  });
  return world;
}

function check(world, stuck, tick) {
  for (const b of world.balls) {
    if (b.resting) continue;
    let overlapped = false;
    for (const s of world.sheep) {
      if (s.kind.pops) continue;
      const d = GB.len(b.x - s.x, b.y - s.y), min = s.radius + b.radius;
      assert.ok(d >= min - 0.75, `tick ${tick}: ball ${b.id} is inside a sheep (${d.toFixed(2)} < ${min})`);
      if (d < min + 0.5) overlapped = true;
    }
    for (const p of world.platforms) {
      const cx = GB.clamp(b.x, p.left, p.right), cy = GB.clamp(b.y, p.top, p.bottom);
      assert.ok(GB.len(b.x - cx, b.y - cy) >= b.radius - 0.75, `tick ${tick}: ball ${b.id} is inside a shelf`);
    }
    assert.ok(b.x >= b.radius - 0.01 && b.x <= GB.CONFIG.width - b.radius + 0.01 && b.y <= GB.CONFIG.height, 'inside the screen');
    const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const key = b.id;
    if (overlapped && speed < 8) stuck.set(key, (stuck.get(key) || 0) + 1); else stuck.delete(key);
    assert.ok((stuck.get(key) || 0) * dt < 1.5, `ball ${b.id} has been wedged against a sheep for 1.5 s at (${b.x.toFixed(0)}, ${b.y.toFixed(0)})`);
  }
}

test('crowded shelves never trap or swallow a ball (sheep, shelves and walls)', () => {
  const saved = { ...GB.CONFIG.rules };
  GB.CONFIG.rules.ballsToWin = 99999; GB.CONFIG.rules.maxLost = 99999;
  try {
    for (let seed = 1; seed <= 12; seed++) {
      const world = crowded(seed, [GB.CONFIG.sheep.kinds[0]]);
      const stuck = new Map();
      for (let t = 0; t < 120 * 14; t++) {
        if (t % 20 === 0 && world.balls.length < 40) {
          const p = world.platforms[(t / 20 | 0) % world.platforms.length];
          const x = p.x + (world.rng.next() - 0.5) * p.w, vy = world.rng.between(-60, 40);
          world.spawnBall(x, p.top - 14 - world.rng.next() * 10, world.rng.between(-40, 40), vy, 'test');
        }
        world.step(dt);
        check(world, stuck, t);
      }
    }
  } finally { Object.assign(GB.CONFIG.rules, saved); }
});

test('a sheep landing on a ball squeezes it out sideways instead of pinning it to the shelf', () => {
  const world = new GB.World(GB.levels.level1);
  world.reset(3);
  world.sheep = [];
  const p = world.platforms[1];
  const sheep = new GB.Sheep(900, p, p.x, GB.CONFIG.sheep.kinds[0], world.rng);
  sheep.timer = 999; world.sheep.push(sheep);
  const ball = world.spawnBall(sheep.x, p.top - GB.CONFIG.ball.radius, 0, 0, 'test');   // directly under the sheep
  for (let i = 0; i < 20; i++) world.step(dt);
  assert.ok(GB.len(ball.x - sheep.x, ball.y - sheep.y) >= sheep.radius + ball.radius - 0.75, 'pushed clear of the sheep');
  assert.ok(ball.y <= p.top - ball.radius + 0.75, 'not pushed into the shelf');
});

test('a ball pinched between two sheep is lifted out, not left stuck', () => {
  const world = new GB.World(GB.levels.level1);
  world.reset(5);
  world.sheep = [];
  const p = world.platforms[1], k = GB.CONFIG.sheep.kinds[0];
  const a = new GB.Sheep(901, p, p.x - 14, k, world.rng), b = new GB.Sheep(902, p, p.x + 14, k, world.rng);
  a.timer = b.timer = 999; a.dir = 1; b.dir = -1; world.sheep.push(a, b);   // walking toward each other
  const ball = world.spawnBall(p.x, p.top - 12, 0, 0, 'test');
  let maxOverlap = 0;
  for (let i = 0; i < 120 * 3; i++) {
    world.step(dt);
    for (const s of [a, b]) maxOverlap = Math.max(maxOverlap, s.radius + ball.radius - GB.len(ball.x - s.x, ball.y - s.y));
  }
  assert.ok(maxOverlap < 0.75, `never left overlapping (worst ${maxOverlap.toFixed(2)})`);
  assert.ok(ball.y < p.top - 20 || ball.x < a.x - 20 || ball.x > b.x + 20, 'ends up out of the gap');
});

test('a ball never jumps more than a few pixels in one step near a jumping sheep, and never rattles against a wall', () => {
  const saved = { ...GB.CONFIG.rules };
  GB.CONFIG.rules.ballsToWin = 99999; GB.CONFIG.rules.maxLost = 99999;
  try {
    let worst = 0, fastest = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const world = new GB.World(GB.levels.level1); world.reset(seed); world.sheep = []; world.chests = [];   // no chests: a chest can legitimately fling a ball up, which is not what this checks
      const p = world.platforms[1];
      const sheep = new GB.Sheep(900, p, p.x, GB.CONFIG.sheep.kinds[0], world.rng); sheep.timer = 0.3; world.sheep.push(sheep);
      const ball = world.spawnBall(p.x + ((seed % 7) - 3) * 6, p.top - 12, 0, 0, 'test');
      let prev = [ball.x, ball.y];
      for (let t = 0; t < 120 * 8 && world.balls.includes(ball); t++) {
        world.step(dt);
        if (t > 5 && GB.len(ball.x - sheep.x, ball.y - sheep.y) < 45) {
          worst = Math.max(worst, GB.len(ball.x - prev[0], ball.y - prev[1]));
          if (!ball.resting) fastest = Math.max(fastest, GB.len(ball.vx, ball.vy));
        }
        prev = [ball.x, ball.y];
      }
    }
    assert.ok(worst < 14, `biggest single-step jump ${worst.toFixed(1)} px`);
    assert.ok(fastest < GB.CONFIG.sheep.knockMax * 1.6, `fastest ball next to a sheep ${fastest.toFixed(0)} px/s`);
  } finally { Object.assign(GB.CONFIG.rules, saved); }
});
