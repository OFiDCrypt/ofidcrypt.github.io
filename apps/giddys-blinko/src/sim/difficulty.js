/**
 * How hard the round is right now. A pure function of how many balls have been caught, so the server gets the same
 * answer when it replays a round. Values come from CONFIG.difficulty: [at the start, at the end].
 */
(function (GB) {
  'use strict';

  GB.Difficulty = {
    /** 0 at the start of the round, 1 when the next catch would win. */
    progress(world) { return GB.clamp(world.caught / GB.CONFIG.rules.ballsToWin, 0, 1); },

    /** { barSpeed, sheepWeight } for this round so far. */
    at(world) {
      const p = GB.Difficulty.progress(world), cfg = GB.CONFIG.difficulty;
      const lerp = ([from, to]) => from + (to - from) * p;
      return { barSpeed: lerp(cfg.barSpeed), sheepWeight: lerp(cfg.sheepWeight) };
    },
  };
})(globalThis.GB = globalThis.GB || {});
