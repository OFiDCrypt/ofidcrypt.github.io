/**
 * Server-side round checking. run() plays a round back from its seed and drop
 * log; verify() also checks the log is sane and matches the result the client
 * claimed. Works in Node: require('./src/sim/node.js').Replay
 */
(function (GB) {
  'use strict';

  function check(replay) {
    const errors = [];
    const { maxDrops, maxSeconds } = GB.CONFIG.replay;
    const maxTicks = Math.floor(maxSeconds / GB.CONFIG.step);

    if (!replay || typeof replay !== 'object') return ['replay is missing'];
    if (!Number.isInteger(replay.seed) || replay.seed < 0 || replay.seed > 4294967295) errors.push('seed must be an unsigned 32-bit integer');
    if (!Array.isArray(replay.drops)) return errors.concat('drops must be an array');
    if (replay.drops.length > maxDrops) errors.push(`too many drops (max ${maxDrops})`);

    let previous = 0;
    replay.drops.forEach((d, i) => {
      if (!d || !Number.isInteger(d.tick) || d.tick < previous || d.tick > maxTicks) errors.push(`drops[${i}].tick is out of order or out of range`);
      else previous = d.tick;
      if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.y)) errors.push(`drops[${i}] x and y must be numbers`);
    });
    return errors;
  }

  /** Plays the round back. Returns the world's summary. */
  function run(level, replay) {
    const world = new GB.World(level);
    world.reset(replay.seed);

    const dt = GB.CONFIG.step;
    const maxTicks = Math.floor(GB.CONFIG.replay.maxSeconds / dt);
    let next = 0;

    while (world.status === 'playing' && world.tick < maxTicks) {
      while (next < replay.drops.length && replay.drops[next].tick <= world.tick) {
        world.drop(replay.drops[next].x, replay.drops[next].y);
        next++;
      }
      world.step(dt);
    }
    return world.summary();
  }

  /** claimed = { status, caught, lost, coins, ticks, points }. Returns { ok, errors, result }. */
  function verify(level, replay, claimed) {
    const errors = check(replay);
    if (errors.length) return { ok: false, errors, result: null };

    if (replay.levelId !== undefined && replay.levelId !== level.id) errors.push('replay is for a different level');
    if (replay.levelVersion !== undefined && replay.levelVersion !== level.version) errors.push('replay is for a different level version');
    if (replay.gameVersion !== undefined && replay.gameVersion !== GB.VERSION) errors.push('replay is from a different game version');
    if (errors.length) return { ok: false, errors, result: null };

    const result = run(level, replay);
    ['status', 'caught', 'lost', 'coins', 'ticks', 'points'].forEach(key => {
      if (claimed && claimed[key] !== result[key]) errors.push(`${key}: claimed ${claimed && claimed[key]}, replay gives ${result[key]}`);
    });
    if (!claimed) errors.push('no claimed result to compare');
    return { ok: errors.length === 0, errors, result };
  }

  GB.Replay = { check, run, verify };
})(globalThis.GBlinko = globalThis.GBlinko || {});
