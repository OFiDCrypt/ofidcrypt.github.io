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
   * Draw `src` onto `g` feathered by `blur` canvas pixels: with the canvas blur filter where the browser has one, else with a blur worked
   * out here (Safari before 18 has no canvas filter; the pictures' WebKit drew hard-edged beams without this).
   * Build 128 (Tokin, Dec 29, iPhone Safari: the beams showed stepped banding): the older fallback shrank the shape and stretched it back,
   * which left a grid of flat steps the phone then stretched three times larger. It now blurs at full size (three box passes, as soft
   * as the filter's blur), and on an iPhone or iPad the light gets a fine grain (dither) so its faint fade has no visible steps.
   */
  function feather(g, src, blur) {
    let done = false;
    if ('filter' in g) {
      const want = `blur(${blur}px)`;
      g.filter = want;
      const works = g.filter === want;   // a browser that only pretends to have it keeps 'none'
      if (works) { g.drawImage(src, 0, 0); done = true; }
      g.filter = 'none';
    }
    if (!done) done = softBlur(g, src, blur);
    if (!done) g.drawImage(src, 0, 0);
    if (appleTouch()) dither(g);
  }

  /** True on an iPhone or iPad (iPadOS reports itself as a Mac with touch). Only there does the light get its grain. */
  function appleTouch() {
    const n = globalThis.navigator || {}, ua = String(n.userAgent || '');
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1);
  }

  /** Blur `src` by about `sigma` canvas pixels into `g`, at full size: three box blurs across and down, on premultiplied colour. */
  function softBlur(g, src, sigma) {
    const s = ctx2d(src);
    if (!s || !s.getImageData || !g.putImageData) return false;
    const W = src.width, H = src.height, r = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2));
    let img;
    try { img = s.getImageData(0, 0, W, H); } catch (e) { return false; }
    const d = img.data, ch = [0, 1, 2, 3].map(() => new Float32Array(W * H));
    for (let i = 0, p = 0; p < W * H; p++, i += 4) { const a = d[i + 3] / 255; ch[0][p] = d[i] * a; ch[1][p] = d[i + 1] * a; ch[2][p] = d[i + 2] * a; ch[3][p] = d[i + 3]; }
    const tmp = new Float32Array(Math.max(W, H)), run = (a, start, step, n) => {   // one box pass along a row or a column
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[start + Math.min(n - 1, Math.max(0, k)) * step];
      for (let k = 0; k < n; k++) {
        tmp[k] = sum / (2 * r + 1);
        sum += a[start + Math.min(n - 1, k + r + 1) * step] - a[start + Math.max(0, k - r) * step];
      }
      for (let k = 0; k < n; k++) a[start + k * step] = tmp[k];
    };
    ch.forEach(a => { for (let pass = 0; pass < 3; pass++) { for (let y = 0; y < H; y++) run(a, y * W, 1, W); for (let x = 0; x < W; x++) run(a, x, W, H); } });
    for (let i = 0, p = 0; p < W * H; p++, i += 4) {
      const a = ch[3][p], k = a > 0.5 ? 255 / a : 0;
      d[i] = ch[0][p] * k; d[i + 1] = ch[1][p] * k; d[i + 2] = ch[2][p] * k; d[i + 3] = a;
    }
    g.putImageData(img, 0, 0);
    return true;
  }

  /** A fine grain over the light (about one step of 255 either way, the same every time), so a faint fade shows no steps when stretched. */
  function dither(g) {
    const c = g.canvas;
    if (!c || !g.getImageData || !g.putImageData) return;
    let img;
    try { img = g.getImageData(0, 0, c.width, c.height); } catch (e) { return; }
    const d = img.data;
    let seed = 0x2f6b3a1d;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const n = rnd() + rnd() - 1;   // -1..1, most often near 0
      d[i + 3] = Math.max(0, Math.min(255, Math.round(d[i + 3] + n * 1.2)));
    }
    g.putImageData(img, 0, 0);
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

  GB.GiftRevealLights = { spot, rays, lines, SPOT, DENSITY, appleTouch, softBlur };
})(globalThis.GBlinko = globalThis.GBlinko || {});
