/**
 * A BAHTEH: the hopping, floating Bahbreh (category 'hopper'). It hovers a little above its platform and glides left and right along it
 * like a walker (sheep.js). At random moments it stops and VIBRATES (like a chest with a sheep in it), then hops: either in an arc to another
 * platform that is free, or straight up and down, as high as it likes (but never into the sky zone). No wings. Balls bounce off it like a regular
 * Bahbreh and the first touch costs once (see World.hitBahbreh). It reuses the Sheep body (size, collide, touches), so everything that
 * handles sheep handles it; only the movement differs. All randomness is the world's seeded generator and the arc is plain arithmetic,
 * so a replay is exact.
 *
 * States: 'glide' (moving along the platform, timer running) -> 'shake' (vibrating, kind.shakeMs) -> 'hop' (in the air) -> 'glide'.
 * The world picks up `event` ('sheep_shaking', 'sheep_hopped') after each update and emits it.
 */
(function (GB) {
  'use strict';

  class Bahteh extends GB.Sheep {
    constructor(id, platform, x, y, kind, rng) {
      super(id, platform, x, kind, rng);
      this.x = x;
      this.y = y;
      this.state = 'hop';   // it floats out of the chest and settles on the platform
      this.event = null;
      this.hop = { t: 0, d: 0.35, x0: x, y0: y, x1: x, y1: this.restY(platform), h: 10 };
      this.timer = 0;
    }

    nextJumpDelay() { return 0; }   // the Sheep constructor asks; a hopper has its own timers

    /** Resting height: hovering a little above the platform. */
    restY(platform) { return platform.top - this.radius - this.kind.hover; }

    startGlide(rng) {
      this.state = 'glide';
      this.timer = rng.between(...this.kind.glideMs) / 1000;
    }

    /** True if no other sheep is on, or already heading for, the platform. */
    free(platform, world) {
      return !world.sheep.some(s => s !== this && (s.platform === platform));
    }

    /** Pick where to hop: to a free platform (60% of the time, when there is one) or straight up and down. */
    chooseHop(world, rng) {
      const r = this.radius, k = this.kind;
      const others = world.platforms.filter(p => p !== this.platform && this.free(p, world) && (k.hopToChestPlatforms || !world.chests.some(c => c.platform === p)));
      const apexLimit = this.y - (GB.CONFIG.layout.skyHeight + r + 12);   // the highest it may rise without entering the sky zone
      let target = null;
      if (others.length && rng.next() < k.platformHop) {
        const p = others[rng.between(0, others.length - 1)];
        const chests = world.chests.filter(c => c.platform === p);
        const left = p.x - p.w / 2 + r, right = p.x + p.w / 2 - r;
        for (let tries = 0; tries < 6 && !target; tries++) {
          const x = rng.between(Math.ceil(left), Math.floor(right));
          if (!chests.some(c => Math.abs(c.x - x) < GB.CONFIG.chest.width / 2 + r)) target = { p, x };
        }
      }
      const up = Math.max(0, Math.min(apexLimit, rng.between(...k.upDownPx)));
      if (target) {
        const y1 = this.restY(target.p), dist = GB.len(target.x - this.x, y1 - this.y);
        const rise = Math.max(0, this.y - y1);
        this.platform = target.p;
        this.hop = { t: 0, d: Math.max(0.6, dist / k.hopSpeed), x0: this.x, y0: this.y, x1: target.x, y1, h: Math.max(0, Math.min(apexLimit, Math.max(40, rise + 36))) };
      } else {
        this.hop = { t: 0, d: 0.45 + up / k.hopSpeed, x0: this.x, y0: this.y, x1: this.x, y1: this.y, h: up };
      }
      this.clearSky(this.hop, GB.CONFIG.layout.skyHeight + r + 12);
      this.state = 'hop';
      this.event = 'sheep_hopped';
    }

    /** Lowers the arc until its highest point stays under `limit` (checked along the whole path, not just the start). */
    clearSky(h, limit) {
      const top = () => { let min = Infinity; for (let i = 0; i <= 20; i++) { const t = i / 20; min = Math.min(min, h.y0 + (h.y1 - h.y0) * t - h.h * 4 * t * (1 - t)); } return min; };
      while (h.h > 0 && top() < limit) h.h = Math.max(0, h.h - 8);
    }

    update(dt, rng, world) {
      const k = this.kind;
      this.age += dt;
      const px = this.x, py = this.y;

      if (this.state === 'hop') {
        const h = this.hop;
        h.t = Math.min(1, h.t + dt / h.d);
        this.x = h.x0 + (h.x1 - h.x0) * h.t;
        this.y = h.y0 + (h.y1 - h.y0) * h.t - h.h * 4 * h.t * (1 - h.t);   // a parabola: up and over, no trigonometry
        this.dir = h.x1 !== h.x0 ? (h.x1 > h.x0 ? 1 : -1) : this.dir;
        if (h.t >= 1) { this.startGlide(rng); this.hopLanded = true; }
      } else {
        // Glide along the platform at a steady pace, hovering with a gentle bob (a triangle wave, not a sine).
        const phase = (this.age * 0.7) % 1, bob = (phase < 0.5 ? phase : 1 - phase) * 2;
        if (this.state === 'glide') {
          this.x += this.dir * k.walk * dt;
          this.clampToPlatform();
          this.timer -= dt;
          if (this.timer <= 0) { this.state = 'shake'; this.timer = k.shakeMs / 1000; this.event = 'sheep_shaking'; }
        } else {   // 'shake': stands still, vibrating (drawn by the view), then hops
          this.timer -= dt;
          if (this.timer <= 0) this.chooseHop(world, rng);
        }
        this.y = this.restY(this.platform) - bob * k.bob;
      }
      this.vx = (this.x - px) / dt;
      this.vy = (this.y - py) / dt;
      this.angle = 0; this.spin = 0;
    }
  }

  GB.Bahteh = Bahteh;
})(globalThis.GB = globalThis.GB || {});
