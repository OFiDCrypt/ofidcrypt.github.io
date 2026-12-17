/** A static horizontal plane. Balls bounce off it, and settle and roll along its top. */
(function (GB) {
  'use strict';

  class Platform {
    constructor(def) {
      const { x, y, w, h } = def;
      this.x = x; this.y = y; this.w = w; this.h = h;
      this.left = x - w / 2; this.right = x + w / 2;
      this.top = y - h / 2; this.bottom = y + h / 2;

      // Balls settled on top drift toward the free end. A platform fixed to a side wall
      // only has one free end; a floating platform pushes balls away from its centre.
      this.rollDir = this.left <= 0 ? 1 : this.right >= GB.CONFIG.width ? -1 : 0;
    }

    collide(ball, dt) {
      const cfg = GB.CONFIG.platform;
      const r = ball.radius;
      const cx = GB.clamp(ball.x, this.left, this.right);
      const cy = GB.clamp(ball.y, this.top, this.bottom);
      let nx = ball.x - cx, ny = ball.y - cy;
      const d = GB.len(nx, ny);
      if (d >= r) return;

      if (d < 0.001) {   // centre is inside the platform: lift it out through the top
        ball.y = this.top - r;
        ball.vy = -Math.abs(ball.vy) * 0.5;
        return;
      }

      nx /= d; ny /= d;
      ball.x = cx + nx * r;
      ball.y = cy + ny * r;

      const impact = ball.vx * nx + ball.vy * ny;
      if (impact < 0) {
        const tangent = ball.vx * -ny + ball.vy * nx;
        const e = -impact < cfg.settleSpeed ? cfg.settleRestitution : cfg.fastRestitution;
        ball.bounce(nx, ny, e);
        ball.addSpin(tangent, GB.CONFIG.physics.contactSpinBlend);
      }

      // Resting on top: stop jittering and drift toward a free end so it eventually rolls off.
      if (ny < -0.7 && Math.abs(ball.vy) < cfg.restVy) {
        ball.vy = 0;
        ball.vx += (this.rollDir ? this.rollDir * cfg.edgeAccel : (ball.x - this.x) * cfg.centerAccel) * dt;
      }
    }
  }

  GB.Platform = Platform;
})(globalThis.GBlinko = globalThis.GBlinko || {});
