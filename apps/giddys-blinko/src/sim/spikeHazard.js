/** A spiked block that slides side to side. Any ball that touches it is popped. */
(function (GB) {
  'use strict';

  class SpikeHazard {
    constructor(def) {
      this.startX = def.x;
      this.y = def.y;
      this.startDir = def.speed >= 0 ? 1 : -1;
      this.randomStart = !!def.randomStart;   // true: every round starts somewhere else along its path (see reset)
      this.speed = Math.abs(def.speed);
      this.reset();
    }

    /**
     * Back to the start of a round. With `randomStart`, `where` and `which` (two numbers 0..1 from the round's seeded random numbers, so a replay agrees)
     * put it at a random spot along its path, heading either way. It then follows the same back-and-forth pattern as always, just from somewhere else.
     */
    reset(where, which) {
      const { edgeMargin } = GB.CONFIG.spike;
      if (this.randomStart && where !== undefined) {
        this.x = edgeMargin + where * (GB.CONFIG.width - 2 * edgeMargin);
        this.dir = which < 0.5 ? -1 : 1;
      } else {
        this.x = this.startX;
        this.dir = this.startDir;
      }
      this.rotation = 0;   // for drawing only
    }

    update(dt) {
      const { edgeMargin, rotationSpeed } = GB.CONFIG.spike;
      const max = GB.CONFIG.width - edgeMargin;
      this.x += this.dir * this.speed * dt;
      this.rotation += rotationSpeed * dt;
      if (this.x < edgeMargin) { this.x = edgeMargin; this.dir = 1; }
      else if (this.x > max) { this.x = max; this.dir = -1; }
    }

    hits(ball) {
      return GB.len(ball.x - this.x, ball.y - this.y) < GB.CONFIG.spike.popRadius;
    }
  }

  GB.SpikeHazard = SpikeHazard;
})(globalThis.GBlinko = globalThis.GBlinko || {});
