/** A coin released by a chest. Falls, bounces on the ground, collected by the hero. */
(function (GB) {
  'use strict';

  class Coin {
    constructor(id, x, y, vx, vy, kind, cfg) {
      this.cfg = cfg || GB.CONFIG.coin;
      this.id = id;
      this.kind = kind;
      this.x = x; this.y = y; this.vx = vx; this.vy = vy;
      this.angle = 0;
      this.spin = this.cfg.rolls ? vx / this.cfg.radius * 0.6 : 0;   // radians per second
      this.view = null;
    }

    update(dt) {
      const { width, height, layout, physics } = GB.CONFIG;
      const coin = this.cfg;
      const r = coin.radius;

      this.vy += physics.gravity * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.angle += this.spin * dt;

      if (this.x < r) { this.x = r; this.vx = Math.abs(this.vx); }
      else if (this.x > width - r) { this.x = width - r; this.vx = -Math.abs(this.vx); }

      const restY = height - layout.groundHeight - r;
      if (this.y > restY) {
        this.y = restY;
        if (this.vy > coin.bounce.minSpeed) { this.vy *= -coin.bounce.damping; this.vx *= coin.bounce.friction; }
        else {
          this.vy = 0;
          if (coin.rolls) {
            // Rolling on the ground: keeps going, turns at the rate it travels, then settles.
            this.vx *= coin.rollFriction;
            if (Math.abs(this.vx) < coin.rollStop) this.vx = 0;
          } else this.vx *= coin.restingFriction;
        }
        if (coin.rolls) this.spin = this.vx / r;
      }
    }
  }

  GB.Coin = Coin;
})(globalThis.GBlinko = globalThis.GBlinko || {});
