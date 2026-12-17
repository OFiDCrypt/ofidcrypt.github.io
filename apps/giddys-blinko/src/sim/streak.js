/**
 * STREAK: balls caught close together. Pure counting (no Phaser), shared by the rules and the display: the World counts it (so a streak can
 * pay a bonus and a replay agrees), and the HUD reads the count from the ball_caught event and draws the banner.
 *   hit(seconds)    -> the run length including this catch. The run restarts when more than gapSeconds passed since the last catch.
 *   multiplier(n)   -> what a ball caught at run length n is worth, as a multiple (1 before the streak starts, the highest of CONFIG.streak.tiers reached: 2x from 8, 3x from 12 ...).
 *   scale(n)        -> how big the banner is for run length n (grows with every ball, capped).
 */
(function (GB) {
  'use strict';

  class StreakTracker {
    constructor(config) { this.config = config || GB.CONFIG.streak; this.reset(); }

    reset() { this.count = 0; this.last = -Infinity; }

    hit(seconds) {
      this.count = seconds - this.last <= this.config.gapSeconds ? this.count + 1 : 1;
      this.last = seconds;
      return this.count;
    }

    multiplier(n) {
      let x = 1;
      this.config.tiers.forEach(t => { if (n >= t.from) x = t.x; });
      return x;
    }

    /** True from the run length the banner starts at. */
    shows(n) { return n >= this.config.min; }

    scale(n) {
      const c = this.config;
      return Math.min(c.maxScale, c.baseScale + Math.max(0, n - c.min) * c.growPerBall);
    }
  }

  GB.StreakTracker = StreakTracker;
})(globalThis.GBlinko = globalThis.GBlinko || {});
