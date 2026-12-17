/** The character at the bottom. Slides left and right on its own and collects whatever reaches it. */
(function (GB) {
  'use strict';

  class Hero {
    constructor() {
      this.cfg = GB.CONFIG.hero;
      this.y = this.cfg.y;
      this.reset();
    }

    reset() {
      this.x = GB.CONFIG.width / 2;
      this.dir = 1;
    }

    update(dt) {
      const { speed, edgeMargin } = this.cfg;
      const max = GB.CONFIG.width - edgeMargin;
      this.x += this.dir * speed * dt;
      if (this.x < edgeMargin) { this.x = edgeMargin; this.dir = 1; }
      else if (this.x > max) { this.x = max; this.dir = -1; }
    }

    /** A ball still falling that has reached the hero's height. */
    catchesFalling(ball) {
      return ball.y > this.y - this.cfg.catchTopOffset && ball.vy > 0 && Math.abs(ball.x - this.x) < this.cfg.catchRange;
    }

    /** A ball already lying on the ground. */
    catchesResting(ball) {
      return Math.abs(ball.x - this.x) < this.cfg.catchRange;
    }

    catchesCoin(coin) {
      return coin.y > this.y - this.cfg.coinTopOffset && Math.abs(coin.x - this.x) < this.cfg.catchRange;
    }
  }

  GB.Hero = Hero;
})(globalThis.GBlinko = globalThis.GBlinko || {});
