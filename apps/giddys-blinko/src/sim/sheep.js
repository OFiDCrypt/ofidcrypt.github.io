/**
 * A sheep released from a chest. It walks back and forth along its platform,
 * jumps at random moments and spins in the air, and balls bounce off it, so it
 * is a moving hurdle. All randomness comes from the world's seeded generator.
 */
(function (GB) {
  'use strict';

  class Sheep {
    constructor(id, platform, x, kind, rng) {
      this.id = id;
      this.platform = platform;
      this.kind = kind;
      this.radius = kind.radius;
      this.x = x;
      this.y = this.groundY();
      this.vx = 0; this.vy = 0;
      this.dir = rng.next() < 0.5 ? -1 : 1;
      this.airborne = false;
      this.angle = 0; this.spin = 0;
      this.age = 0;
      this.timer = this.nextJumpDelay(rng);
      this.view = null;
      this.clampToPlatform();
    }

    groundY() { return this.platform.top - this.radius; }

    nextJumpDelay(rng) {
      const [lo, hi] = this.kind.jumpEveryMs;
      return rng.between(lo, hi) / 1000;
    }

    clampToPlatform() {
      const left = this.platform.x - this.platform.w / 2 + this.radius;
      const right = this.platform.x + this.platform.w / 2 - this.radius;
      if (this.x < left) { this.x = left; this.dir = 1; }
      else if (this.x > right) { this.x = right; this.dir = -1; }
    }

    update(dt, rng) {
      const k = this.kind;
      this.age += dt;
      this.vx = this.dir * k.walk * (this.airborne ? 1.5 : 1);
      this.x += this.vx * dt;
      this.clampToPlatform();

      if (!this.airborne) {
        this.vy = 0;
        this.angle *= 0.92;   // per step: settle upright after landing
        this.timer -= dt;
        if (this.timer <= 0) {
          this.airborne = true;
          this.vy = k.jumpVy;
          // One whole roll per jump, paced to the time in the air, so she is back on her feet exactly as she lands (never on her head part way round).
          const airtime = 2 * Math.abs(k.jumpVy) / GB.CONFIG.physics.gravity;
          this.spin = (rng.next() < 0.5 ? -1 : 1) * (2 * Math.PI * (k.turns || 1)) / airtime;
        }
        return;
      }

      this.vy += GB.CONFIG.physics.gravity * dt;
      this.y += this.vy * dt;
      this.angle += this.spin * dt;
      const ground = this.groundY();
      if (this.y >= ground && this.vy > 0) {
        this.y = ground; this.vy = 0; this.spin = 0;
        this.airborne = false;
        this.angle = GB.wrapAngle(this.angle);
        this.timer = this.nextJumpDelay(rng);
      }
    }

    /** True when a ball overlaps the sheep's body. */
    touches(ball) {
      return GB.len(ball.x - this.x, ball.y - this.y) < this.radius + GB.CONFIG.ball.radius;
    }

    /** Bounce a falling ball off the sheep's body. */
    collide(ball) {
      const dx = ball.x - this.x, dy = ball.y - this.y;
      const dist = GB.len(dx, dy);
      const min = this.radius + GB.CONFIG.ball.radius;
      if (dist >= min || dist === 0) return false;

      let nx = dx / dist, ny = dy / dist;
      if (ny > 0.35) {
        // The ball is under the sheep, where the shelf is: pushing it down would pin it. Slide it out to the side instead.
        nx = dx !== 0 ? Math.sign(dx) : (this.dir || 1); ny = 0;
        ball.x = this.x + nx * Math.sqrt(Math.max(0, min * min - dy * dy)) + nx * 0.01;   // only as far as it takes to clear the sheep, so it slides rather than jumps
      } else {
        ball.x = this.x + nx * min;
        ball.y = this.y + ny * min;
      }
      const vn = (ball.vx - this.vx) * nx + (ball.vy - this.vy) * ny;
      if (vn < 0) {
        const push = (1 + this.kind.bounce) * vn;
        ball.vx -= push * nx;
        ball.vy -= push * ny;
        ball.spin = GB.clamp(ball.spin + this.spin * 0.3 + nx * 2, -30, 30);
        // A bouncy sheep adds a little energy each time; capped, a ball wedged against a wall cannot rattle faster and faster.
        const speed = GB.len(ball.vx, ball.vy), cap = GB.CONFIG.sheep.knockMax;
        if (speed > cap) { ball.vx *= cap / speed; ball.vy *= cap / speed; }
      }
      return true;
    }
  }

  GB.Sheep = Sheep;
})(globalThis.GBlinko = globalThis.GBlinko || {});
