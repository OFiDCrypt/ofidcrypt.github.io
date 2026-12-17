/** A collectable card released by a chest. Falls and bounces like a coin (see coin.js), a little bigger. */
(function (GB) {
  'use strict';

  /** A collectable card. Same falling and bouncing as a coin, a little bigger. */
  class Card extends GB.Coin {
    constructor(id, x, y, vx, vy, kind) { super(id, x, y, vx, vy, kind, GB.CONFIG.card); }
  }

  GB.Card = Card;
})(globalThis.GBlinko = globalThis.GBlinko || {});
