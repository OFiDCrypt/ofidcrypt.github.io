'use strict';

const GB = require('../src/sim/node.js');

const dt = GB.CONFIG.step;

/** A level with nothing in it; tests add only what they need. */
const emptyLevel = (extra = {}) => ({ id: 'test', version: 1, platforms: [], chests: [], bars: [], spikes: [], ...extra });

/** Step a world for a number of seconds (stops if the round ends). */
function run(world, seconds) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n && world.status === 'playing'; i++) world.step(dt);
}

/** Collect every event a world emits. */
function recordEvents(level) {
  const events = [];
  const world = new GB.World(level, e => events.push(e));
  return { world, events };
}

/** A simple bot: drops a ball at a random spot every few ticks until the round ends. */
function botRound(level, seed, { dropEvery = 80, maxSeconds = 120 } = {}) {
  const world = new GB.World(level);
  world.reset(seed);
  const rng = new GB.Rng((seed ^ 0x9e3779b9) >>> 0);
  const maxTicks = Math.floor(maxSeconds / dt);
  while (world.status === 'playing' && world.tick < maxTicks) {
    if (world.tick % dropEvery === 0) world.drop(20 + rng.next() * 320, 20 + rng.next() * 120);
    world.step(dt);
  }
  return world;
}

/** Fingerprint of the full simulation state, to compare two runs exactly. */
function fingerprint(world) {
  return JSON.stringify({
    tick: world.tick, status: world.status, caught: world.caught, lost: world.lost, coins: world.coinCount,
    balls: world.balls.map(b => [b.x, b.y, b.vx, b.vy, b.spin, b.resting]),
    coinsList: world.coins.map(c => [c.x, c.y, c.vx, c.vy, c.angle, c.kind.symbol]),
    sheepList: world.sheep.map(s => [s.x, s.y, s.angle, s.airborne]),
    cardsList: world.cards.map(c => [c.x, c.y]),
    bars: world.bars.map(b => b.rotation),
    spikes: world.spikes.map(s => s.x),
    hero: world.hero.x,
  });
}

module.exports = { GB, dt, emptyLevel, run, recordEvents, botRound, fingerprint };
