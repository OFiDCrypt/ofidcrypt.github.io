/** Ball-to-ball collisions: separate overlapping balls, bounce them apart and trade spin. */
(function (GB) {
  'use strict';

  GB.resolveBallPairs = function resolveBallPairs(balls) {
    const cfg = GB.CONFIG.ball;
    const diameter = cfg.radius * 2;

    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        let nx = b.x - a.x, ny = b.y - a.y;
        const d = GB.len(nx, ny);
        if (d >= diameter || d < 0.001) continue;

        nx /= d; ny /= d;
        const overlap = diameter - d;

        if (a.resting && b.resting) {   // two settled balls just push apart sideways
          a.x -= nx * overlap / 2;
          b.x += nx * overlap / 2;
          continue;
        }

        // A resting ball does not move; the other one takes the whole correction.
        const wa = a.resting ? 0 : b.resting ? 1 : 0.5;
        const wb = b.resting ? 0 : a.resting ? 1 : 0.5;
        a.x -= nx * overlap * wa; a.y -= ny * overlap * wa;
        b.x += nx * overlap * wb; b.y += ny * overlap * wb;

        const slide = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
        a.addSpin(slide, cfg.pairSpinBlend);
        b.addSpin(slide, cfg.pairSpinBlend);

        const approach = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (approach < 0) {
          const k = -cfg.pairRestitution * approach;
          a.vx -= k * nx * wa; a.vy -= k * ny * wa;
          b.vx += k * nx * wb; b.vy += k * ny * wb;
        }
      }
    }
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
