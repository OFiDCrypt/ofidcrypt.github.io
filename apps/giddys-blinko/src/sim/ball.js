/** The dropped ball: position, velocity and spin. No drawing code; the view reads these numbers. */
(function (GB) {
  'use strict';

  class Ball {
    constructor(id, x, y, vx = 0, vy = 0) {
      this.id = id;
      this.radius = GB.CONFIG.ball.radius;
      this.x = x; this.y = y;
      this.vx = vx; this.vy = vy;
      this.angle = 0;     // radians, for drawing only
      this.spin = 0;      // radians per second
      this.resting = false;
      this.view = null;   // set by the renderer
    }

    /** Move the spin toward rolling-contact with a surface moving at tangentSpeed. */
    addSpin(tangentSpeed, blend) {
      this.spin += (tangentSpeed / this.radius - this.spin) * blend;
    }

    /** Reflect off a surface with unit normal (nx, ny). e = 1 stops it, e = 2 is a perfect bounce. */
    bounce(nx, ny, e) {
      const vn = this.vx * nx + this.vy * ny;
      if (vn < 0) { this.vx -= e * vn * nx; this.vy -= e * vn * ny; }
    }

    limitSpeed() {
      const max = GB.CONFIG.physics.maxSpeed;
      const speed = GB.len(this.vx, this.vy);
      if (speed > max) { this.vx *= max / speed; this.vy *= max / speed; }
    }

    update(dt) {
      const { width } = GB.CONFIG;
      const r = this.radius;

      if (this.resting) {
        this.x = GB.clamp(this.x + this.vx * dt, r, width - r);
        this.vx *= GB.CONFIG.ball.restingFriction;
        this.spin = this.vx / r;
        this.angle += this.spin * dt;
        return;
      }

      this.vy += GB.CONFIG.physics.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.angle += this.spin * dt;

      if (this.x < r) { this.x = r; this.vx = Math.abs(this.vx); }
      else if (this.x > width - r) { this.x = width - r; this.vx = -Math.abs(this.vx); }
    }
  }

  GB.Ball = Ball;
})(globalThis.GBlinko = globalThis.GBlinko || {});
