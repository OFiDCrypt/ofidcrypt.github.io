/**
 * Small maths helpers for the simulation.
 *
 * The simulation must give bit-identical results on every device and on the
 * server, so it avoids Math.sin, Math.cos, Math.hypot and Math.pow (browsers may
 * differ in the last digits) and uses only + - * / and Math.sqrt, which are
 * exact. detSin / detCos are accurate to about 1e-15.
 */
(function (GB) {
  'use strict';

  const PI = 3.141592653589793;
  const TAU = 6.283185307179586;
  const HALF_PI = 1.5707963267948966;

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const len = (x, y) => Math.sqrt(x * x + y * y);

  // Taylor coefficients for sin on [-pi/2, pi/2], built with exact arithmetic.
  const SIN_COEF = [];
  for (let k = 0, f = 1; k < 11; k++) {
    const n = 2 * k + 1;
    if (k > 0) f *= (n - 1) * n;
    SIN_COEF.push((k % 2 ? -1 : 1) / f);
  }

  function sinPoly(x) {
    const x2 = x * x;
    let r = 0;
    for (let k = SIN_COEF.length - 1; k >= 0; k--) r = r * x2 + SIN_COEF[k];
    return r * x;
  }

  function wrapAngle(a) {
    return a > PI || a < -PI ? a - TAU * Math.floor((a + PI) / TAU) : a;
  }

  function detSin(a) {
    a = wrapAngle(a);
    if (a > HALF_PI) a = PI - a;
    else if (a < -HALF_PI) a = -PI - a;
    return sinPoly(a);
  }

  const detCos = a => detSin(a + HALF_PI);

  GB.PI = PI; GB.TAU = TAU;
  GB.clamp = clamp;
  GB.len = len;
  GB.wrapAngle = wrapAngle;
  GB.detSin = detSin;
  GB.detCos = detCos;
})(globalThis.GBlinko = globalThis.GBlinko || {});
