/** A spiked block that slides side to side. Any ball that touches it is popped. */
(function (GB) {
  'use strict';

  class SpikeHazard {
    constructor(def) {
      this.startX = def.x;
      this.y = def.y;
      this.startDir = def.speed >= 0 ? 1 : -1;
      this.speed = Math.abs(def.speed);
      this.reset();
    }

    reset() {
      this.x = this.startX;
      this.dir = this.startDir;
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
})(globalThis.GB = globalThis.GB || {});
