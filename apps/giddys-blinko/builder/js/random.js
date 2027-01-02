/**
 * RANDOM LEVEL (Tokin, Jan 2 2027: "add a random in the world builder following the rules"): a level made on this device, free, no server.
 * It lays out shelves and crates, then adds spinners and spikes one at a time, keeping each only while every placement rule (js/rules.js)
 * still passes, so a random level is always one the builder itself would pass.
 *
 *   BlinkoBuilderRandom.make(cfg, rules, { random }) -> { platforms, chests, bars, spikes } or null (no passing try within TRIES)
 *
 * What it aims for: 2 to 4 shelves (each touching a side wall or clear of it by the wall gap), sometimes a nub (a short shelf on a side
 * wall), 1 to 3 crates on the shelves long enough for one, 2 to 4 spinners (some standing still) and 0 to 2 spikes. Pure: no browser, so
 * tests/builder.test.js runs it in Node.
 */
(function (root) {
  'use strict';

  const TRIES = 60;          // tries at a passing set of shelves and crates
  const PIECE_TRIES = 40;    // tries at each spinner or spike before it is left out
  const SHELF_LENGTHS = [80, 90, 110, 130, 150];
  const NUB_LENGTHS = [40, 50];
  const SPINS = [-1.8, -1.5, -1.2, 0, 1.2, 1.5, 1.8];
  const SNAP = 4;
  const SHELF_H = 14;

  const snap = v => Math.round(v / SNAP) * SNAP;

  /** Random helpers on one random source, so a seeded source gives the same level every time (the tests use that). */
  function dice(rnd) {
    return {
      pick: list => list[Math.floor(rnd() * list.length)],
      between: (a, b) => snap(a + rnd() * (b - a)),
      count: (min, max) => min + Math.floor(rnd() * (max - min + 1)),
      index: length => Math.floor(rnd() * length),
      chance: p => rnd() < p,
    };
  }

  /** A shelf that touches a side wall or stays clear of it by the wall gap, so a ball never wedges beside it. */
  function shelf(cfg, n, dc, w) {
    const wallGap = n.d + n.m;
    let x = dc.between(w / 2, cfg.width - w / 2);
    if (x - w / 2 < wallGap) x = w / 2;
    if (x + w / 2 > cfg.width - wallGap) x = cfg.width - w / 2;
    return { x, y: dc.between(n.sky + n.d + SHELF_H, n.lowest - SHELF_H / 2), w, h: SHELF_H };
  }

  /** A nub: a short shelf on the left or right wall. */
  function nub(cfg, n, dc) {
    const w = dc.pick(NUB_LENGTHS), onLeft = dc.chance(0.5);
    const p = shelf(cfg, n, dc, w);
    p.x = onLeft ? w / 2 : cfg.width - w / 2;
    return p;
  }

  /** Crates on random shelves long enough for one, each somewhere along its shelf. */
  function crates(cfg, level, dc) {
    const long = level.platforms.map((p, i) => i).filter(i => level.platforms[i].w >= 80);
    const count = Math.min(long.length, dc.count(1, 3));
    for (let i = 0; i < count; i++) {
      const k = long.splice(dc.index(long.length), 1)[0];
      const room = level.platforms[k].w / 2 - cfg.chest.width / 2;
      level.chests.push({ platform: k, offsetX: dc.between(-room * 0.6, room * 0.6) });
    }
  }

  const spinner = (cfg, n, dc) => {
    const edge = n.R + n.d + n.m;
    return { x: dc.between(edge, cfg.width - edge), y: dc.between(n.sky + n.d + n.R, n.lowest - n.R), spin: dc.pick(SPINS) };
  };

  const spike = (cfg, n, dc) => ({
    x: dc.between(n.laneMin, n.laneMax),
    y: dc.between(n.sky + n.spikeHalf, n.lowest - n.spikeHalf),
    speed: dc.count(8, 18) * 5 * (dc.chance(0.5) ? -1 : 1),
    randomStart: true,
  });

  /** Adds one piece made by makePiece to level[kind], keeping it only if the level still passes. */
  function addPassing(level, kind, makePiece, cfg, rules) {
    for (let i = 0; i < PIECE_TRIES; i++) {
      level[kind].push(makePiece());
      if (!rules.check(level, cfg).length) return true;
      level[kind].pop();
    }
    return false;
  }

  /**
   * Shelves and crates first (retried whole until they pass), then spinners and spikes one at a time, each kept only if the level still
   * passes. Building up piece by piece gives fuller levels than throwing everything down at once, where only sparse tries pass.
   */
  function make(cfg, rules, { random = Math.random } = {}) {
    const n = rules.numbers(cfg), dc = dice(random);
    for (let t = 0; t < TRIES; t++) {
      const level = { platforms: [], chests: [], bars: [], spikes: [] };
      const shelves = dc.count(2, 4);
      for (let i = 0; i < shelves; i++) level.platforms.push(shelf(cfg, n, dc, dc.pick(SHELF_LENGTHS)));
      if (dc.chance(0.5)) level.platforms.push(nub(cfg, n, dc));
      crates(cfg, level, dc);
      if (rules.check(level, cfg).length) continue;

      const spinners = dc.count(2, 4), spikes = dc.count(0, 2);
      for (let i = 0; i < spinners; i++) addPassing(level, 'bars', () => spinner(cfg, n, dc), cfg, rules);
      for (let i = 0; i < spikes; i++) addPassing(level, 'spikes', () => spike(cfg, n, dc), cfg, rules);
      return level;
    }
    return null;
  }

  const api = { make, TRIES };
  root.BlinkoBuilderRandom = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
