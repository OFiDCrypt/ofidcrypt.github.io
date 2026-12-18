/**
 * SMALL MATHS HELPERS shared by the view code (the simulation keeps its own, exact ones in sim/util.js).
 *   GB.clamp01(v)         -> v held between 0 and 1
 *   GB.lerp(a, b, t)      -> a + (b - a) * t
 *   GB.easeInOut(t)       -> quad in-out curve, t and result between 0 and 1
 *   GB.easeOut(t)         -> quad out curve (fast start, soft landing)
 */
(function (GB) {
  'use strict';

  GB.clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  GB.lerp = (a, b, t) => a + (b - a) * t;
  GB.easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  GB.easeOut = t => t * (2 - t);
})(globalThis.GBlinko = globalThis.GBlinko || {});
