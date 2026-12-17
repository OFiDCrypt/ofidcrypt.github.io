/**
 * How a round turns into points: balls caught, coins, collected cards and the time bonus.
 * Pure functions of the world's state, so the server gets the same answer when it replays a round.
 * All values come from CONFIG.scoring and CONFIG.card (placeholders until the point structure is decided).
 */
(function (GB) {
  'use strict';

  GB.Scoring = {
    /** Every ball caught (from the sky or a crate) is a bouncy ball, EXPB: ballPoints each, times the streak multiplier while a streak runs. */
    ballPoints(world) { return world.ballScore; },

    /** Each coin kind pays its own points (gold CADG 500, silver GIDDY 50). */
    coinPoints(world) {
      return GB.CONFIG.coin.kinds.reduce((sum, k) => sum + (world.coinsByKind[k.symbol] || 0) * k.points, 0);
    },

    cardPoints(world) {
      const byId = {};
      GB.CONFIG.card.kinds.forEach(k => { byId[k.id] = k.points; });
      return world.cardsCollected.reduce((sum, id) => sum + byId[id], 0);
    },

    /** Only a win earns it: faster than par pays pointsPerSecond for every second saved. */
    timeBonus(world) {
      if (world.status !== 'won') return 0;
      const { parSeconds, pointsPerSecond } = GB.CONFIG.scoring.timeBonus;
      return Math.floor(Math.max(0, parSeconds - world.elapsed) * pointsPerSecond);
    },

    total(world) { return GB.Scoring.ballPoints(world) + GB.Scoring.coinPoints(world) + GB.Scoring.cardPoints(world) + GB.Scoring.timeBonus(world); },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
