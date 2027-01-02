/**
 * CARD TILT: a card on screen leans in 3D under a finger, with a shine on its face that moves as it leans. Used by the card viewer, on both sides.
 *
 * Nothing is swapped: the card stays the same picture object, and only the way it is drawn changes. While it leans it is drawn as a fine grid of
 * little pieces placed in perspective; when it is flat it is drawn by Phaser exactly as always. So the turn, the spin, the zoom and the exits, which move
 * and size that picture, are not affected. The lean eases by itself, frame by frame, as the card is drawn.
 * On the back, rainbow() slides the colours of the hexagons under the finger. All of this is drawn by the graphics chip: no picture is redrawn or sent to it
 * while the finger moves, so it keeps up with the screen however fast that is.
 * turnOver() is the card turning over in 3D: used in the three places a card is turned (the corner reveal in play, the first card of the end-of-game showcase and
 * the card viewer), so it turns the same way everywhere. Each place keeps its own length and everything it does before, at and after the half-way point.
 * Without WebGL (or with Motion effects off) attach() returns null and the card simply stays flat.
 */
(function (GB) {
  'use strict';

  // Change these to change the feel.
  const TILT = { degX: 13, degY: 17, depth: 3.1, followMs: 80, restMs: 130, hurryMs: 45,   // degX: lean up and down, degY: left and right; depth: smaller = stronger perspective
    shine: 0.3, strip: 0.42, cols: 12, rows: 16, shadow: 0.4 };   // shadow: how much darker a turning card gets edge-on
  const ART = { w: 750, h: 1050, x: 152, w2: 276, h2: 65 };   // where the holographic panel sits on the face art (see holoStrip.js)
  const mix = (a, b, t) => a + (b - a) * t;

  /** Gives the hexagon picture new colours (from the corners of each piece) while keeping its own light and dark, and lights it up around the finger. */
  const FOIL = 'GBFoil', FOIL_SHADER = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uMainSampler;
    uniform vec4 uSpot;
    varying vec2 outTexCoord;
    varying float outTintEffect;
    varying vec4 outTint;
    float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
    void main() {
      vec4 t = texture2D(uMainSampler, outTexCoord);
      if (t.a < 0.004) { gl_FragColor = vec4(0.0); return; }
      vec3 own = t.rgb / t.a, c = outTint.bgr + (lum(own) - lum(outTint.bgr));
      float l = lum(c), lo = min(min(c.r, c.g), c.b), hi = max(max(c.r, c.g), c.b);
      if (lo < 0.0) c = l + (c - l) * l / (l - lo);
      if (hi > 1.0) c = l + (c - l) * (1.0 - l) / (hi - l);
      vec2 d = (outTexCoord - uSpot.xy) * vec2(1.0, 1.4);
      c = mix(c, min(c * 2.0, 1.0), uSpot.w * max(0.0, 1.0 - length(d) / uSpot.z));
      gl_FragColor = vec4(c, 1.0) * t.a * outTint.a;
    }`;
  const foilPipeline = (P, renderer) => {
    const all = renderer.pipelines;
    if (!all.has(FOIL)) all.add(FOIL, new P.Renderer.WebGL.Pipelines.SinglePipeline({ game: renderer.game, name: FOIL, fragShader: FOIL_SHADER }));
    return all.get(FOIL);
  };

  GB.CardTilt = {
    settings: TILT,

    /** `card` = the picture. Returns { follow, rest, wrap, shine, release, state } or null. */
    attach(scene, card) {
      const P = globalThis.Phaser, U = P && P.Renderer && P.Renderer.WebGL && P.Renderer.WebGL.Utils, r = scene && scene.renderer;
      if (!U || !r || !r.pipelines || !card || typeof card.renderWebGL !== 'function' || !GB.Motion.on(scene)) return null;
      const st = { x: 0, y: 0, tx: 0, ty: 0, amt: 0, on: false, ms: TILT.restMs, at: 0, turn: 0 };   // turn: how far round the card is while it turns over, in radians (0 = facing you)

      /** Move towards the finger, or back to flat. Called as the card is drawn. */
      const step = () => {
        const now = Date.now(), dt = Math.min(50, now - st.at); st.at = now;
        if (dt <= 0) return;
        const k = 1 - Math.exp(-dt / (st.on ? TILT.followMs : st.ms));
        st.x += (st.tx - st.x) * k; st.y += (st.ty - st.y) * k; st.amt += ((st.on ? 1 : 0) - st.amt) * k;
        if (!st.on && Math.abs(st.x) + Math.abs(st.y) + st.amt < 0.004) st.x = st.y = st.amt = 0;
      };
      const flat = () => !st.x && !st.y && !st.turn;

      // Where a world point lying on the card shows while it leans, in screen pixels (px, py). The touched side goes down, like pressing a floating card.
      let cy = 1, sy = 0, cx = 1, sx = 0, D = 1, ox = 0, oy = 0, m = null, px = 0, py = 0;
      const aim = camera => {
        const ay = st.x * TILT.degY * Math.PI / 180 + st.turn, ax = st.y * TILT.degX * Math.PI / 180;
        cy = Math.cos(ay); sy = Math.sin(ay); cx = Math.cos(ax); sx = Math.sin(ax);
        D = TILT.depth * Math.max(1, card.displayHeight / 1.4); ox = camera.scrollX * card.scrollFactorX; oy = camera.scrollY * card.scrollFactorY; m = camera.matrix;
      };
      const place = (wx, wy) => {
        const x = wx - card.x, y = wy - card.y, z = x * sy, s = D / (D + y * sx + z * cx), X = card.x + x * cy * s - ox, Y = card.y + (y * cx - z * sx) * s - oy;
        px = m.getX(X, Y); py = m.getY(X, Y);
      };

      const WHOLE = { u0: 0, v0: 0, u1: 1, v1: 1 }, MAX = (TILT.cols + 3) * (TILT.rows + 1);
      const X = new Float32Array(MAX), Y = new Float32Array(MAX), T = new Uint32Array(MAX);   // one set of numbers used again for every picture: nothing to clean up afterwards
      /**
       * Draw `o` (a picture lying on the card) leaning, in a grid of small pieces. `color(u, v)` returns the colour at a point of it and leaves its strength in
       * `ink`; `fill` paints plain colour in the picture's shape; `part` = only this piece of it (0 .. 1); `pipeline` = another shader.
       */
      let ink = 1;
      const drawGrid = (renderer, o, camera, color = null, fill = 0, part = WHOLE, cols = TILT.cols, rows = TILT.rows, pipeline = null) => {
        const frame = o.frame,
          tex = frame.glTexture,
          rot = o.rotation || 0,
          c = Math.cos(rot),
          s = Math.sin(rot),
          w = o.displayWidth,
          h = o.displayHeight,
          alpha = camera.alpha * o.alpha,
          n = cols + 1;
        aim(camera);
        const g = Math.round(255 * (1 - TILT.shadow * Math.sin(st.turn) ** 2)), shade = (g << 16) | (g << 8) | g;   // turned away from you it is a little darker
        for (let j = 0, q = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, q++) {
          const u = mix(part.u0, part.u1, i / cols), v = mix(part.v0, part.v1, j / rows), lx = (u - o.originX) * w, ly = (v - o.originY) * h;
          place(o.x + lx * c - ly * s, o.y + lx * s + ly * c);
          X[q] = px; Y[q] = py; ink = 1;
          const k = color ? color(u, v) : st.turn && o.tintTopLeft === 0xffffff ? shade : o.tintTopLeft;
          T[q] = U.getTintAppendFloatAlpha(k, Math.max(0, Math.min(1, ink * alpha)));
        }
        const pipe = renderer.pipelines.set(pipeline || o.pipeline, o), fu = frame.u1 - frame.u0, fv = frame.v1 - frame.v0;
        let unit = pipe.setGameObject(o, frame);
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          if (pipe.shouldFlush(6)) { pipe.flush(); unit = pipe.setGameObject(o, frame); }
          const a = j * n + i, b = a + 1, d = a + n, e = d + 1;
          pipe.batchQuad(
            o,
            X[a],
            Y[a],
            X[d],
            Y[d],
            X[e],
            Y[e],
            X[b],
            Y[b],
            frame.u0 + fu * mix(part.u0, part.u1, i / cols),
            frame.v0 + fv * mix(part.v0, part.v1, j / rows),
            frame.u0 + fu * mix(part.u0, part.u1, (i + 1) / cols),
            frame.v0 + fv * mix(part.v0, part.v1, (j + 1) / rows),
            T[a],
            T[b],
            T[d],
            T[e],
            fill,
            tex,
            unit
          );
        }
      };

      /** From now on `o` (the card, or a picture lying on it) leans with the card. Flat, it is drawn by Phaser's own code. */
      const wrap = (o, first = false) => {
        const normal = o.renderWebGL;
        o.renderWebGL = function (renderer, src, camera, parent) {
          if (first) step();
          if (flat()) { normal.call(this, renderer, src, camera, parent); return; }
          camera.addToRenderList(src);
          drawGrid(renderer, src, camera);
        };
        return o;
      };
      wrap(card, true);

      /**
       * Turn the card over in one smooth movement of `ms`. `half` runs when it is edge-on (change the picture there, keeping its size), `done` when it faces you again.
       * `dir` 1 = the near edge comes round from the right, -1 = from the left. `settle` = the share of the time, at the end, in which it swings a touch too far and comes back.
       */
      const turnOver = ({ ms, half, done, dir = 1, settle = 0 }) => {
        const run = { t: 0 }, over = settle ? 5 : 0, sine = t => 0.5 - 0.5 * Math.cos(Math.PI * t);
        let turned = false;
        const pose = t => {
          const main = 1 - settle, deg = t < main ? (180 + over) * sine(t / main) : 180 + over * (1 - sine((t - main) / settle || 1));
          if (deg >= 90 && !turned) { turned = true; if (half) half(); }
          st.turn = -dir * (turned ? deg - 180 : deg) * Math.PI / 180;   // past half way the face is what comes round, so it is never mirrored
        };
        scene.tweens.add({ targets: run, t: 1, duration: ms, ease: 'Linear',
          onUpdate: () => { if (card.scene) pose(run.t); },
          onComplete: () => { if (!card.scene) return; if (!turned) pose(1); st.turn = 0; if (done) done(); } });
      };

      let gloss = null, foil = null;
      // Lie exactly on the card. Never quite zero wide (the card is, for a moment, as it turns): Phaser stops drawing a picture whose size is 0 and would not start again.
      const cover = o => o.setPosition(card.x, card.y).setDisplaySize(Math.max(0.01, card.displayWidth), Math.max(0.01, card.displayHeight)).setRotation(card.rotation);
      const H = new Float32Array(3);
      /** A colour from the rainbow: `t` turns round it. */
      const hsl = (h, sat, l) => {
        const a = sat * Math.min(l, 1 - l),
          f = n => {
            const k = (n + h * 12) % 12;
            return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
          };
        H[0] = f(0);
        H[1] = f(8);
        H[2] = f(4);
        return (Math.round(H[0] * 255) << 16) | (Math.round(H[1] * 255) << 8) | Math.round(H[2] * 255);
      };
      const turn = t => ((t % 1) + 1) % 1;
      const api = {
        state: st, wrap, turnOver,
        /** A finger is at x, y (-1 .. 1 from the card's middle to its edges). */
        follow(x, y) { st.on = true; st.tx = Math.max(-1, Math.min(1, x)); st.ty = Math.max(-1, Math.min(1, y)); },
        /** The finger has gone: settle flat. `hurry`: the card is about to move, so be quick. */
        rest(hurry = false) { st.on = false; st.tx = st.ty = 0; st.ms = hurry ? TILT.hurryMs : TILT.restMs; },
        /** The shine on the face (shown only while the card shows `faceKey`): a soft band of light across the card, and rainbow colours on its holographic panel (`panel`, GB.HoloStrip.panel) on the art. Returns its picture. */
        shine(faceKey, panel) {
          gloss = scene.add.image(card.x, card.y, faceKey).setBlendMode('ADD').setDepth(card.depth + 0.6);
          // panel: GB.HoloStrip.panel(kind) ({ x, y, w, h }), or just its top (the older callers) on the standard panel
          const P = typeof panel === 'object' && panel ? panel : { x: ART.x, y: Number(panel) || 924, w: ART.w2, h: ART.h2 };
          const band = { u0: P.x / ART.w, u1: (P.x + P.w) / ART.w, v0: P.y / ART.h, v1: (P.y + P.h) / ART.h };
          const light = (u, v) => { const d = (u * 0.72 + v * 0.28 - 0.5 + st.x * 0.42 + st.y * 0.28) / 0.2; ink = TILT.shine * st.amt * Math.exp(-d * d); return 0xfff4e0; };   // slides the other way from the finger, like light on a real card
          const prism = (u, v) => { ink = TILT.strip * st.amt; return hsl(turn((u - band.u0) / (band.u1 - band.u0) * 0.9 + (v - band.v0) * 2 - st.x * 0.6 - st.y * 0.35), 0.95, 0.6); };
          // A panel with the Material / Emotion box inside it (emote and boost cards) is drawn in pieces round the box (GB.HoloStrip.pieces);
          // in the curved pieces a point gets the prism only where GB.HoloStrip.lit says, so the light follows the box's corners and never touches the box.
          const HS = GB.HoloStrip, curved = (u, v) => { const k = prism(u, v); if (!HS.lit(P, u * ART.w, v * ART.h)) ink = 0; return k; };
          const parts = (HS && HS.pieces ? HS.pieces(P) : [{ x: P.x, y: P.y, w: P.w, h: P.h, cols: 14, rows: 1 }])
            .map(q => ({ u0: q.x / ART.w, u1: (q.x + q.w) / ART.w, v0: q.y / ART.h, v1: (q.y + q.h) / ART.h, cols: q.cols, rows: q.rows, color: q.curve ? curved : prism }));
          gloss.renderWebGL = (renderer, src, camera) => {
            if (st.amt < 0.004 || !card.scene || !card.visible || card.texture.key !== faceKey) return;
            cover(src); camera.addToRenderList(src);
            drawGrid(renderer, src, camera, light, 1);
            parts.forEach(q => drawGrid(renderer, src, camera, q.color, 0, q, q.cols, q.rows));   // the panel round the box, never the box
          };
          return gloss;
        },
        /** The rainbow on the back's hexagons (shown while the card shows anything but `faceKey`). Its colours and feel come from GB.CardBack (follow settings, the chosen theme's palette). Returns its two pictures, or [] when the art is missing. */
        rainbow(faceKey) {
          const CB = GB.CardBack, keys = CB && CB.keys;
          if (!CB || !CB.palette || !scene.textures.exists(keys.holo) || !scene.textures.exists(keys.logo)) return [];
          let pipe = null;
          try { pipe = foilPipeline(P, r); } catch (e) { return []; }
          const F = CB.follow, pal = CB.palette(keys.holo, scene.textures.get(keys.holo).getSourceImage());
          const shown = () => st.amt >= 0.004 && card.scene && card.visible && card.texture.key !== faceKey;
          foil = scene.add.image(card.x, card.y, keys.holo).setDepth(card.depth + 0.55);
          const logo = scene.add.image(card.x, card.y, keys.logo).setDepth(card.depth + 0.56);
          const colour = (u, v) => {
            ink = st.amt * F.strength;
            const at = 0.5 + CB.along(u, v) - st.x * F.turnX - st.y * F.turnY;
            return hsl(turn(pal.swing ? (pal.hue + pal.swing * Math.sin(at * 2 * Math.PI)) / 360 : at), pal.sat / 100, 0.66);
          };
          foil.renderWebGL = (renderer, src, camera) => {
            if (!shown()) return;
            cover(src); camera.addToRenderList(src);
            renderer.pipelines.set(pipe, src);
            pipe.set4f('uSpot', (st.x + 1) / 2, (st.y + 1) / 2, 0.62, F.glow);
            drawGrid(renderer, src, camera, colour, 0, WHOLE, TILT.cols, TILT.rows, pipe);
          };
          logo.renderWebGL = (renderer, src, camera) => { if (!shown()) return; cover(src); camera.addToRenderList(src); drawGrid(renderer, src, camera, plain); };   // the logo stays on top
          const plain = () => { ink = st.amt; return 0xffffff; };
          return [foil, logo];
        },
        get hasRainbow() { return !!foil; },
        release() { st.on = false; st.x = st.y = st.tx = st.ty = st.amt = 0; },   // (its pictures are in the viewer's list and are thrown away with it)
      };
      return api;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
