/**
 * The gifted card reveal's light, painted once into small canvases (src/giftReveal.js uses them).
 *
 * Why canvases (Madden, Dec 29: the reveal broke up into black blocks and smeared frames on his Samsung S25, though the sound played on):
 * the first version drew the spotlights, the gold rays and the speed lines as page elements with CSS blur filters, blend modes and masks,
 * inside a full-screen "camera" that zoomed in up to almost 4 times. A phone browser paints such layers again at the zoom they are shown
 * at, and each filter, blend or mask needs its own full-size picture in the phone's graphics memory, many screens' worth at the close-ups.
 * Android Chrome then drops parts of the picture (the black blocks) or shows old ones stretched (the smears).
 * A canvas is painted once, at a fixed small size, and the phone only stretches it, so a soft light costs a megabyte or two however
 * far the camera zooms, and it looks the same (it is soft light, so stretching it loses nothing).
 *
 *   GB.GiftRevealLights.spot(canvas, side, w, h)   one spotlight ('l' or 'r'): its faint halo, the feathered cone and the haze in it
 *   GB.GiftRevealLights.rays(canvas, size)          the gold rays that burst behind the card at the turn
 *   GB.GiftRevealLights.lines(canvas, w, h)         the faint speed lines during the close-ups
 *   GB.GiftRevealLights.SPOT                        the shapes and colours, the one place to change the look of the lights
 * Each returns true when it painted (false with no 2D canvas, as in the tests, where the reveal simply shows no light).
 */
(function (GB) {
  'use strict';

  // The spotlights, as the first version drew them in CSS (Madden, Dec 26: soft edges, a halo, haze and dust, light spill, breathing).
  // Points are fractions of the spotlight's box (120% of the screen wide, 110% high); the left one is drawn and the right one mirrored.
  const SPOT = Object.freeze({
    cone: [[0.05, 0], [0.15, 0], [0.64, 0.74], [0.36, 0.78]],
    halo: [[0, 0], [0.20, 0], [0.74, 0.80], [0.26, 0.84]],
    coneStops: [[0, 'rgba(255,244,214,.62)'], [0.52, 'rgba(255,226,160,.2)'], [0.84, 'rgba(255,226,160,0)']],
    haloStops: [[0, 'rgba(255,236,200,.16)'], [0.75, 'rgba(255,226,160,0)']],
    angle: 152,   // the gradients run down the beam, as linear-gradient(152deg) did (mirrored for the right one)
    // haze: soft patches inside the cone [x, y, rx, ry, alpha] (fractions of the cone's box, which reached 10% past the spot's on each side)
    haze: [[0.30, 0.30, 0.18, 0.09, 0.10], [0.55, 0.52, 0.22, 0.10, 0.08], [0.42, 0.68, 0.16, 0.08, 0.07]],
    blur: 14,     // the feather, in CSS pixels, as filter: blur(14px) gave it
  });
  // Canvas pixels per CSS pixel. Soft light needs no more: the phone stretches it smoothly.
  const DENSITY = 1;

  const ctx2d = canvas => { try { return canvas && canvas.getContext ? canvas.getContext('2d') : null; } catch (e) { return null; } };
  const size = (canvas, w, h) => { canvas.width = Math.max(1, Math.round(w * DENSITY)); canvas.height = Math.max(1, Math.round(h * DENSITY)); };
  /** A second canvas to draw a hard-edged shape on before it is feathered onto the real one. */
  function scratch(canvas, w, h) {
    const doc = canvas.ownerDocument || globalThis.document;
    const c = doc && doc.createElement ? doc.createElement('canvas') : null;
    if (!c) return null;
    c.width = w; c.height = h;
    return c;
  }
  /** A CSS-style linear gradient across a w x h box at `deg` degrees (0 = upwards, 90 = to the right), as the browser lays it out. */
  function cssGradient(g, deg, w, h, stops) {
    const a = (deg * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    const lg = g.createLinearGradient(w / 2 - dx * half, h / 2 - dy * half, w / 2 + dx * half, h / 2 + dy * half);
    stops.forEach(([at, colour]) => lg.addColorStop(at, colour));
    return lg;
  }
  function polygon(g, pts, w, h, mirror) {
    g.beginPath();
    pts.forEach(([x, y], i) => { const px = (mirror ? 1 - x : x) * w; if (i) g.lineTo(px, y * h); else g.moveTo(px, y * h); });
    g.closePath();
  }
  /**
   * Draw `src` onto `g` feathered by `blur` canvas pixels: with the canvas blur filter where the browser has one, else by shrinking the
   * shape and stretching it back, which softens its edges about as much (Safari before 18 has no canvas filter; the pictures' WebKit drew
   * hard-edged beams without this).
   */
  function feather(g, src, blur) {
    if ('filter' in g) {
      const want = `blur(${blur}px)`;
      g.filter = want;
      const works = g.filter === want;   // a browser that only pretends to have it keeps 'none'
      if (works) { g.drawImage(src, 0, 0); g.filter = 'none'; return; }
      g.filter = 'none';
    }
    const k = Math.max(2, Math.round(blur / 2)), sw = Math.max(1, Math.round(src.width / k)), sh = Math.max(1, Math.round(src.height / k));
    const small = scratch(src, sw, sh), s = ctx2d(small);
    if (!s) { g.drawImage(src, 0, 0); return; }
    s.imageSmoothingEnabled = true; s.drawImage(src, 0, 0, sw, sh);
    g.imageSmoothingEnabled = true; if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, src.width, src.height);
  }

  /** One spotlight into `canvas`, for a box w x h CSS pixels. side 'r' is the mirror image of 'l'. */
  function spot(canvas, side, w, h) {
    const g = ctx2d(canvas);
    if (!g) return false;
    size(canvas, w, h);
    const W = canvas.width, H = canvas.height, mirror = side === 'r', deg = mirror ? -SPOT.angle : SPOT.angle;
    const tmp = scratch(canvas, W, H), t = ctx2d(tmp);
    if (!t) return false;
    // the halo: a wider, very faint cone around the beam
    polygon(t, SPOT.halo, W, H, mirror); t.fillStyle = cssGradient(t, deg, W, H, SPOT.haloStops); t.fill();
    // the cone, and the haze inside it (clipped to the cone, as its overflow hid it)
    t.save();
    polygon(t, SPOT.cone, W, H, mirror); t.clip();
    t.fillStyle = cssGradient(t, deg, W, H, SPOT.coneStops); t.fillRect(0, 0, W, H);
    const bx = -0.1 * W, by = -0.1 * H, bw = 1.2 * W, bh = 1.2 * H;   // the haze's box reached 10% past the cone's on every side
    SPOT.haze.forEach(([x, y, rx, ry, alpha]) => {
      const cx = bx + (mirror ? 1 - x : x) * bw, cy = by + y * bh;
      t.save(); t.translate(cx, cy); t.scale(1, (ry * bh) / (rx * bw));
      const rg = t.createRadialGradient(0, 0, 0, 0, 0, rx * bw);
      rg.addColorStop(0, `rgba(255,255,255,${alpha})`); rg.addColorStop(1, 'rgba(255,255,255,0)');
      t.fillStyle = rg; t.fillRect(-rx * bw, -rx * bw, rx * bw * 2, rx * bw * 2); t.restore();
    });
    t.restore();
    g.clearRect(0, 0, W, H);
    feather(g, tmp, SPOT.blur * DENSITY);
    return true;
  }

  /** The gold rays: thin wedges all round (6 degrees of gold in every 18), fading out from the middle, in a size x size square. */
  function rays(canvas, px) {
    const g = ctx2d(canvas);
    if (!g) return false;
    size(canvas, px, px);
    const S = canvas.width, c = S / 2, R = c * Math.SQRT2;
    g.clearRect(0, 0, S, S);
    g.fillStyle = 'rgba(245,194,66,.32)';
    for (let a = 0; a < 360; a += 18) {
      const a0 = ((a - 90) * Math.PI) / 180, a1 = ((a + 6 - 90) * Math.PI) / 180;   // conic gradients start at the top
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, R, a0, a1); g.closePath(); g.fill();
    }
    // the fade: solid in the middle, gone at 62% of the way to the corners (the CSS mask's radial-gradient(circle, #000 0, transparent 62%))
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(c, c, 0, c, c, R * 0.62);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fade; g.fillRect(0, 0, S, S);
    g.globalCompositeOperation = 'source-over';
    return true;
  }

  /** The speed lines: fine white lines all round (0.6 of a degree in every 7), clear in the middle, strongest at the edges. */
  function lines(canvas, w, h) {
    const g = ctx2d(canvas);
    if (!g) return false;
    size(canvas, w, h);
    const W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2, R = Math.hypot(cx, cy);
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let a = 0; a < 360; a += 7) {
      const a0 = ((a - 90) * Math.PI) / 180, a1 = ((a + 0.6 - 90) * Math.PI) / 180;
      g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a0, a1); g.closePath(); g.fill();
    }
    // the CSS mask: radial-gradient(circle, transparent 0 34%, #000 70%), measured to the corners
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(0.34, 'rgba(0,0,0,0)'); fade.addColorStop(0.7, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = fade; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    return true;
  }

  GB.GiftRevealLights = { spot, rays, lines, SPOT, DENSITY };
})(globalThis.GBlinko = globalThis.GBlinko || {});
