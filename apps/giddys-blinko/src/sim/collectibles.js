/** Rules for the loose things on the ground (coins and cards). */
(function (GB) {
  'use strict';

  /**
   * Keeps coins and cards from stacking on top of each other: overlapping pairs are pushed
   * apart and bounce off each other a little. Runs in a fixed order, so it is deterministic.
   */
  function separateCollectibles(items) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i], b = items[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        const min = a.cfg.radius + b.cfg.radius;
        if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
        let dist = GB.len(dx, dy);
        if (dist >= min) continue;
        if (dist < 1e-6) { dx = (a.id < b.id ? -1 : 1); dy = 0; dist = 1; }   // exactly on top: split along x
        const nx = dx / dist, ny = dy / dist, push = (min - dist) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {   // moving towards each other: exchange some momentum
          const j2 = -(1 + 0.3) * vn / 2;
          a.vx -= j2 * nx; a.vy -= j2 * ny;
          b.vx += j2 * nx; b.vy += j2 * ny;
        }
      }
    }
  }

  GB.separateCollectibles = separateCollectibles;
})(globalThis.GBlinko = globalThis.GBlinko || {});
