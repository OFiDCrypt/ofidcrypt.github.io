/** A bar that pivots around its centre. Bounces balls and flings them with its spin. */
(function (GB) {
  'use strict';

  class SpinningBar {
    constructor(def) {
      this.x = def.x; this.y = def.y;
      this.spin = def.spin;
      this.speedScale = 1;   // difficulty speeds the bar up
      this.reset(0.5);
    }

    /** Start angle comes from the round's seeded random number (0..1). */
    reset(unit) {
      this.rotation = (unit * 2 - 1) * GB.PI;
      this.updateDirection();
    }

    updateDirection() {
      this.dx = GB.detCos(this.rotation);
      this.dy = GB.detSin(this.rotation);
    }

    update(dt) {
      this.rotation = GB.wrapAngle(this.rotation + this.spin * this.speedScale * dt);
      this.updateDirection();
    }

    collide(ball) {
      const cfg = GB.CONFIG.bar;
      const reach = cfg.thickness / 2 + ball.radius;

      // Closest point on the bar's centre line to the ball.
      const t = GB.clamp((ball.x - this.x) * this.dx + (ball.y - this.y) * this.dy, -cfg.halfReach, cfg.halfReach);
      const px = this.x + this.dx * t, py = this.y + this.dy * t;

      let nx = ball.x - px, ny = ball.y - py;
      const d = GB.len(nx, ny);
      if (d >= reach || d <= 0.001) return;

      nx /= d; ny /= d;
      ball.x = px + nx * reach;
      ball.y = py + ny * reach;

      // Work in the bar's frame so the spinning surface adds to the bounce.
      const spin = this.spin * this.speedScale;
      const surfaceVx = -spin * (py - this.y);
      const surfaceVy = spin * (px - this.x);
      let rx = ball.vx - surfaceVx, ry = ball.vy - surfaceVy;
      const vn = rx * nx + ry * ny;
      if (vn < 0) { rx -= cfg.restitution * vn * nx; ry -= cfg.restitution * vn * ny; }

      ball.addSpin(rx * -ny + ry * nx, GB.CONFIG.physics.contactSpinBlend);
      ball.vx = rx + surfaceVx;
      ball.vy = ry + surfaceVy;
    }
  }

  GB.SpinningBar = SpinningBar;
})(globalThis.GBlinko = globalThis.GBlinko || {});
