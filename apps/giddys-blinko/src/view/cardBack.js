/**
 * The back of a card, in three layers drawn from the supplied art: a dark card with a gold edge (back_base.png), the holographic hexagon field
 * (back_holo.png) and the Giddy's logo (back_logo.png). At rest the three sit on top of each other and look like cards/back.png.
 *
 * Just before a card turns over, GB.CardBack plays a light show on its back:
 *   'build'  (a card appearing out of nothing, in the corner): the card starts dark, a bright prism-coloured sheen sweeps corner to corner and
 *            lights the hexagons as it goes, the logo fades in on the trail of it with its own glint, and sparkles fly off the sheen.
 *   'glint'  (a back that is already on show, like a card growing out of the results): a sheen sweeps across the finished art, flaring the
 *            hexagons and the logo, with sparkles.
 * It draws onto a small canvas texture that belongs to the one card and is thrown away when the card turns over (release()).
 * Without canvas support (the test mock) or without the art loaded, it quietly does nothing and the card just shows the plain back.
 */
(function (GB) {
  'use strict';

  const PATHS = { base: 'assets/cards/back_base.png', holo: 'assets/cards/back_holo.png', logo: 'assets/cards/back_logo.png' };
  const KEYS = { base: 'cardback/base', holo: 'cardback/holo', logo: 'cardback/logo' };
  let serial = 0;

  const clamp01 = v => Math.min(1, Math.max(0, v));
  const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);   // quad in-out

  // The art's strips run from the bottom right up to the top left, so the sheen's lines do too: the corner-to-corner diagonal (35.5 degrees below the
  // horizontal) turned clockwise by 18 degrees. The sheen travels from the bottom (left) up to the top (right).
  const LINE_DEG = Math.atan2(428, 600) * 180 / Math.PI + 18;
  const sweepGradient = (c, w, h) => {
    const r = LINE_DEG * Math.PI / 180, nx = Math.sin(r), ny = -Math.cos(r), cx = w / 2, cy = h / 2;   // the direction of travel: up and to the right
    const ps = [[0, 0], [w, 0], [0, h], [w, h]].map(p => (p[0] - cx) * nx + (p[1] - cy) * ny), lo = Math.min(...ps), hi = Math.max(...ps);
    return c.createLinearGradient(cx + nx * lo, cy + ny * lo, cx + nx * hi, cy + ny * hi);   // 0 at the bottom left corner, 1 at the top right
  };
  /** The inside of the thin edge (the gold rim sits 19 px in on the 428 x 600 art): the sheen stays in here and never touches the rim or the dark lip outside it. */
  const innerPath = (c, w, h, begin = true) => {
    const x0 = w * 22 / 428, x1 = w - x0, y0 = h * 22 / 600, y1 = h - y0, r = w * 16 / 428;
    if (begin) c.beginPath();
    c.moveTo(x0 + r, y0); c.arcTo(x1, y0, x1, y1, r); c.arcTo(x1, y1, x0, y1, r); c.arcTo(x0, y1, x0, y0, r); c.arcTo(x0, y0, x1, y0, r); c.closePath();
  };
  /** Put the plain edge of the card back over everything drawn on it . */
  const keepLip = (ctx, base, w, h) => {
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.rect(0, 0, w, h); innerPath(ctx, w, h, false); ctx.clip('evenodd');   // everything outside the inner area
    ctx.clearRect(0, 0, w, h); ctx.drawImage(base, 0, 0, w, h);                                 // gets the card's own plain edge back
    ctx.restore();
  };

  GB.CardBack = {
    paths: PATHS,
    sweep: sweepGradient,   // the slanted corner-to-corner gradient the light passes use (also used by view/holoStrip.js)
    fullPath: 'assets/cards/back_full.png',   // the finished back at 750 x 1050, sharp enough to fill a phone screen
    fullKey: 'cardback/full',
    keys: KEYS,

    /** Queue the three layers for loading (called from the scene's preload). */
    preload(scene) { Object.keys(PATHS).forEach(k => scene.load.image(KEYS[k], PATHS[k])); scene.load.image(GB.CardBack.fullKey, GB.CardBack.fullPath); },

    canAnimate(scene) {
      return !!(scene && scene.textures && scene.textures.createCanvas && Object.values(KEYS).every(k => scene.textures.exists(k)));
    },

    /**
     * The glisten: Trip Sheet's profile-tile sheen on the finished back, so a card back on show never looks dead. A soft gold band (the same slanted
     * gradient, rgb 255,240,190) glides corner to corner over 4.4 s, resting a third of each cycle, flaring the hexagons under it, with a few small
     * sparkles. Draws on a canvas texture that replaces the card's picture; call release() to throw it away. Returns { release, active }.
     */
    glisten(scene, image, { w = 540, h = 756 } = {}) {
      const ok = scene && scene.textures && scene.textures.createCanvas && scene.textures.exists(GB.CardBack.fullKey) && scene.textures.exists(KEYS.holo);
      if (!ok || typeof document === 'undefined') return { active: false, release() {} };
      const name = `cardback/glisten${serial++}`;
      const tex = scene.textures.createCanvas(name, w, h), ctx = tex.getContext();
      const full = scene.textures.get(GB.CardBack.fullKey).getSourceImage(), holo = scene.textures.get(KEYS.holo).getSourceImage();
      const logoImg = scene.textures.get(KEYS.logo).getSourceImage();
      const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
      const t2 = tmp.getContext('2d');
      let released = false, rest = false, last = 0;
      const draw = f => {
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(full, 0, 0, w, h);
        if (f !== null) {
          const a = k => clamp01(f + k);
          t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, w, h);
          t2.drawImage(holo, 0, 0, w, h);
          t2.globalCompositeOperation = 'destination-in';
          const gh = sweepGradient(t2, w, h);
          gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(a(-0.14), 'rgba(0,0,0,0)'); gh.addColorStop(a(0), 'rgba(0,0,0,0.8)'); gh.addColorStop(a(0.14), 'rgba(0,0,0,0)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
          t2.fillStyle = gh; t2.fillRect(0, 0, w, h);
          ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tmp, 0, 0);   // the hexagons brighten as the band passes
          const g = sweepGradient(ctx, w, h);
          g.addColorStop(0, 'rgba(255,240,190,0)'); g.addColorStop(a(-0.16), 'rgba(255,240,190,0)'); g.addColorStop(a(-0.08), 'rgba(255,240,190,0.1)');
          g.addColorStop(a(0), 'rgba(255,240,190,0.55)'); g.addColorStop(a(0.08), 'rgba(255,240,190,0.1)'); g.addColorStop(a(0.16), 'rgba(255,240,190,0)'); g.addColorStop(1, 'rgba(255,240,190,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
          // The band used to wash the letters out to near white as it crossed them; the logo is laid back over it so it only gleams a little.
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.8; ctx.drawImage(logoImg, 0, 0, w, h); ctx.globalAlpha = 1;
          keepLip(ctx, full, w, h);
          ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(full, 0, 0, w, h);   // nothing outside the rounded corners
          ctx.globalCompositeOperation = 'source-over';
        }
        tex.refresh();
      };
      draw(null);
      image.setTexture(name);
      const clock = { t: 0.2 };   // starts straight into the sweep: no waiting for the first one
      let sparked = [false, false];
      scene.tweens.add({ targets: clock, t: 1, duration: 4400, repeat: -1, ease: 'Linear', onUpdate: () => {
        if (released) return;
        const t = clock.t;
        if (t < 0.2) { if (!rest) { draw(null); rest = true; } sparked = [false, false]; return; }
        rest = false;
        const now = Date.now(); if (now - last < 30) return; last = now;
        const e = (t - 0.2) / 0.8, k = e * (2 - e);   // eases out: the band is in view almost at once and settles at the far corner
        draw(-0.08 + 1.38 * k);
        [0.55, 0.72].forEach((at, i) => { if (!sparked[i] && t >= at && image.scene && GB.Effects) { sparked[i] = true; GB.Effects.sparkle(scene, image.x + (Math.random() - 0.5) * image.displayWidth * 0.7, image.y + (Math.random() - 0.5) * image.displayHeight * 0.7, { count: 5, radius: 16, duration: 560, color: 0xfff0be, depth: (image.depth || 0) + 1 }); } });
      } });
      return {
        active: true,
        release() { if (released) return; released = true; scene.tweens.killTweensOf(clock); if (scene.textures.exists(name)) scene.textures.remove(name); },
      };
    },

    /**
     * Put the light show on `image` (a card back already on screen). Returns { play(opts), release() }.
     * opts: mode 'build' | 'glint', ms (length), onDone. `play` can be called once.
     */
    attach(scene, image) {
      if (!GB.CardBack.canAnimate(scene)) return { play: (opts = {}) => { if (opts.onDone) opts.onDone(); }, release() {}, turn() {}, active: false };
      const W = 428, H = 600;
      const name = `cardback/anim${serial++}`;
      const tex = scene.textures.createCanvas(name, W, H);
      const ctx = tex.getContext();
      const src = k => scene.textures.get(KEYS[k]).getSourceImage();
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
      const t2 = tmp.getContext('2d');
      let released = false;

      /** A linear gradient from corner to corner (0 = bottom left, 1 = top right). */
      const diag = c => sweepGradient(c, W, H);

      /**
       * One picture of the back. s.reveal: how far the sheen has lit the hexagons (0 none, 1 half-way, >1.2 all); s.flash: where the bright line
       * is (same scale, below 0 or above 1.2 means none); s.logo: logo opacity.
       */
      const draw = s => {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(src('base'), 0, 0, W, H);

        // The hexagon field: faint outlines at first, fully lit behind the sheen.
        ctx.globalAlpha = s.restHolo;
        ctx.drawImage(src('holo'), 0, 0, W, H);
        if (s.reveal > -0.2) {
          const f = s.reveal;
          t2.globalCompositeOperation = 'source-over'; t2.globalAlpha = 1; t2.clearRect(0, 0, W, H);
          t2.drawImage(src('holo'), 0, 0, W, H);
          t2.globalCompositeOperation = 'destination-in';
          const g = diag(t2);
          g.addColorStop(0, 'rgba(0,0,0,1)');
          g.addColorStop(clamp01(f - 0.03), 'rgba(0,0,0,1)');
          g.addColorStop(clamp01(f + 0.05), 'rgba(0,0,0,0)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          t2.fillStyle = g; t2.fillRect(0, 0, W, H);
          ctx.globalAlpha = 1 - s.restHolo;
          ctx.drawImage(tmp, 0, 0);
        }

        // The sheen itself: a soft prism-coloured line with a hot white core, and the hexagons under it flare.
        if (s.flash > -0.2 && s.flash < 1.25) {
          const f = s.flash;
          ctx.globalCompositeOperation = 'lighter';
          const gb = diag(ctx), a = k => clamp01(f + k);
          gb.addColorStop(0, 'rgba(0,0,0,0)');
          gb.addColorStop(a(-0.2), 'rgba(0,0,0,0)');
          gb.addColorStop(a(-0.1), 'rgba(120,200,255,0.20)');
          gb.addColorStop(a(-0.04), 'rgba(255,120,220,0.30)');
          gb.addColorStop(a(0), 'rgba(255,250,235,0.70)');
          gb.addColorStop(a(0.04), 'rgba(255,225,120,0.30)');
          gb.addColorStop(a(0.12), 'rgba(0,0,0,0)');
          gb.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = gb; ctx.fillRect(0, 0, W, H);
        }

        // The logo: fades in, rising a little from slightly larger (no glint across the letters: a left to right swipe looked odd).
        if (s.logo > 0.001) {
          const grow = 1 + (1 - s.logo) * 0.06;
          ctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.translate(W / 2, H / 2); ctx.scale(grow, grow); ctx.translate(-W / 2, -H / 2);
          ctx.globalAlpha = s.logo;
          ctx.drawImage(src('logo'), 0, 0, W, H);
          ctx.restore();
        }
        keepLip(ctx, src('base'), W, H);
        ctx.globalCompositeOperation = 'destination-in'; ctx.globalAlpha = 1;   // nothing may glow outside the card's rounded corners
        ctx.drawImage(src('base'), 0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
        tex.refresh();
      };

      /** A little shower of sparkles at a point on the card (positions are fractions of the card's size, from its middle). */
      const spark = (fx, fy, count, color, radius) => {
        if (released || !image.scene) return;
        GB.Effects.sparkle(scene, image.x + fx * image.displayWidth, image.y + fy * image.displayHeight,
          { count, radius: radius || image.displayWidth * 0.18, duration: 520, color, depth: (image.depth || 0) + 1 });
      };

      // Start the canvas on the first picture and let the card show it.
      const lit = { restHolo: 1, reveal: 2, flash: -1, logo: 1 };
      const dark = { restHolo: 0.14, reveal: -0.3, flash: -1, logo: 0 };
      let started = false;
      const begin = mode => { started = true; draw(mode === 'build' ? dark : lit); image.setTexture(name); };
      if (image.texture && image.texture.key !== name) begin('glint');   // until play() says otherwise, the card shows the finished back

      return {
        active: true,
        play({ mode = 'build', ms = 1100, onDone } = {}) {
          if (!started) begin(mode);
          const build = mode === 'build';
          if (build) draw(dark);
          const clock = { t: 0 };
          const bursts = [0.12, 0.22, 0.32, 0.42, 0.52, 0.62].map((at, i) => ({ at, done: false, i }));
          let logoBurst = false;
          scene.tweens.add({
            targets: clock, t: 1, duration: ms, ease: 'Linear',
            onUpdate: () => {
              if (released) return;
              const t = clock.t;
              const sweep = ease(clamp01(t / 0.62));                     // the sheen takes the first ~60% of the time
              const front = -0.2 + sweep * 1.55;
              const s = build
                ? { restHolo: 0.14, reveal: front, flash: front, logo: ease(clamp01((t - 0.42) / 0.36)) }
                : { restHolo: 1, reveal: 2, flash: front, logo: 1 };
              draw(s);
              // Sparkles ride the sheen: each burst appears where the bright line is at that moment.
              bursts.forEach(b => {
                if (b.done || t < b.at) return;
                b.done = true;
                const along = clamp01(front) - 0.5, side = (b.i % 2 ? 1 : -1) * (0.1 + 0.1 * (b.i % 3));
                spark(along * 0.8 + side * 0.4, along * 0.8 - side * 0.4, 5, null, image.displayWidth * 0.16);
              });
              if (build && !logoBurst && t >= 0.66) { logoBurst = true; spark(0, 0, 16, 0xfff1b0, image.displayWidth * 0.46); }
            },
            onComplete: () => { if (!released) { draw(lit); } if (onDone) onDone(); },
          });
        },
        /** Gold sparkles from the card's edge as it turns (called when it is edge-on). */
        turn() { spark(0, 0, 14, 0xffe27a, image.displayHeight * 0.5); },
        release() {
          if (released) return; released = true;
          if (scene.textures.exists(name)) scene.textures.remove(name);
        },
      };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
