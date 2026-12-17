/**
 * COLOUR HELPERS: blend two "#rrggbb" colours, and read a colour off a ramp of stops. The HUD uses these so its counters drift smoothly
 * from good to average to danger instead of jumping.
 *   GB.Color.mix('#00ff00', '#ff0000', 0.5)              -> '#808000'
 *   GB.Color.ramp([[0, a], [0.4, b], [0.7, c]], 0.55)    -> a colour between b and c (stops in ascending order; clamps at both ends)
 */
(function (GB) {
  'use strict';

  const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const hex2 = n => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

  const Color = {
    mix(a, b, t) {
      const k = Math.max(0, Math.min(1, t)), pa = parse(a), pb = parse(b);
      return '#' + pa.map((v, i) => hex2(v + (pb[i] - v) * k)).join('');
    },
    ramp(stops, t) {
      if (t <= stops[0][0]) return stops[0][1];
      for (let i = 1; i < stops.length; i++) {
        if (t <= stops[i][0]) {
          const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
          return Color.mix(c0, c1, (t - t0) / (t1 - t0));
        }
      }
      return stops[stops.length - 1][1];
    },
  };

  GB.Color = Color;
})(globalThis.GB = globalThis.GB || {});
