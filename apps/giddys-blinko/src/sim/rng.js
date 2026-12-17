/** Seeded random numbers (mulberry32). The same seed always gives the same sequence. */
(function (GB) {
  'use strict';

  class Rng {
    constructor(seed) { this.state = seed >>> 0; }

    /** Float in [0, 1). */
    next() {
      this.state = (this.state + 0x6D2B79F5) >>> 0;
      let t = this.state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    /** Integer in [lo, hi], both included. */
    between(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }

    /** Picks from [{ weight }] in proportion to weight. Always draws exactly one number. */
    weighted(list) {
      let roll = this.next() * list.reduce((sum, item) => sum + item.weight, 0);
      for (const item of list) { if (roll < item.weight) return item; roll -= item.weight; }
      return list[list.length - 1];
    }

  }

  GB.Rng = Rng;
})(globalThis.GBlinko = globalThis.GBlinko || {});
