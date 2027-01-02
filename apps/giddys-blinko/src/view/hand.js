/**
 * The finger pointer used for gesture hints: the same hand as Trip Sheet's hints (a white hand with a dark outline), drawn once onto a small canvas
 * texture. GB.Hand.texture(scene) gives its key, or null where canvas drawing is not available (the tests), so callers can fall back to a dot.
 */
(function (GB) {
  'use strict';

  const KEY = 'ui/hand';
  const PATH =
    'M9 11.4V5.3a1.8 1.8 0 0 1 3.6 0v5.2c.5-.4 1.2-.6 1.9-.4.7.2 1.2.6 1.5 1.2.5-.3 1.2-.3 1.8 0 .6.3 1 .8 1.1 1.5.6-.1 1.2.1 1.6.6.3.4.4.9.4 1.4v2.3c0 3.1-2.4 5.5-5.5 5.5h-1.8c-1.7 0-3.1-.7-4.1-2L5.1 15.7c-.5-.7-.4-1.7.3-2.2.7-.5 1.6-.5 2.3.1L9 14.7z';

  GB.Hand = {
    key: KEY,
    texture(scene) {
      if (!scene || !scene.textures) return null;
      if (scene.textures.exists(KEY)) return KEY;
      if (!scene.textures.createCanvas || typeof Path2D === 'undefined') return null;
      const size = 68, tex = scene.textures.createCanvas(KEY, size, size), ctx = tex.getContext();
      ctx.scale(size / 24, size / 24);
      const path = new Path2D(PATH);
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 2; ctx.shadowOffsetY = 1;
      ctx.fillStyle = '#ffffff'; ctx.fill(path);
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.1; ctx.lineJoin = 'round'; ctx.stroke(path);
      tex.refresh();
      return KEY;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
