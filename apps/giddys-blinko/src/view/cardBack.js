/**
 * The back of a card, in three layers drawn from the supplied art: a dark card with a gold edge (back_base.webp), the holographic hexagon field
 * (back_holo.webp) and the Giddy's logo (back_logo.webp). At rest the three sit on top of each other and look like cards/back.webp.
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

  const PATHS = { base: 'assets/cards/back_base.webp', holo: 'assets/cards/back_holo.webp', logo: 'assets/cards/back_logo.webp' };
  const KEYS = { base: 'cardback/base', holo: 'cardback/holo', logo: 'cardback/logo' };
  let serial = 0;

  const { clamp01, easeInOut: ease } = GB;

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

  // The rainbow that follows a finger on the glistening back (glisten().follow). Change these to change the feel.
  const FOLLOW = { strength: 0.8, glow: 0.42, inMs: 140, outMs: 480, lagMs: 85, turnX: 0.55, turnY: 0.3 };   // turnX / turnY: how far round the colours go from the card's middle to its edge (1 = all the way)

  /**
   * The colours the rainbow may use for the chosen card back, read once from its hexagon layer. The original's hexagons hold every colour, so the light goes
   * all the way round; a theme with one main colour only swings a little to each side of it (Royal violet stays violet) and is only as strong as the theme itself.
   */
  const palettes = {};
  const paletteFor = (key, img) => {
    if (palettes[key]) return palettes[key];
    let x = 0, y = 0, sum = 0, satSum = 0, area = 0;
    try {
      const c = document.createElement('canvas'); c.width = 30; c.height = 42;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 30, 42);
      const d = g.getImageData(0, 0, 30, 42).data;
      for (let i = 0; i < d.length; i += 4) {
        const [R, G, B] = [d[i], d[i + 1], d[i + 2]], a = d[i + 3] / 255, hi = Math.max(R, G, B), lo = Math.min(R, G, B), ch = hi - lo, w = a * hi / 255;
        area += w;
        if (ch < 4) continue;
        const h = (hi === R ? ((G - B) / ch + 6) % 6 : hi === G ? (B - R) / ch + 2 : (R - G) / ch + 4) * Math.PI / 3, sat = ch / hi;
        x += Math.cos(h) * w * sat; y += Math.sin(h) * w * sat; sum += w * sat; satSum += w * sat;
      }
    } catch (e) { sum = 0; }   // the picture cannot be read: use every colour
    const one = sum ? Math.hypot(x, y) / sum : 0, strength = area ? satSum / area : 0.35;   // one: 1 = a single colour, 0 = all of them
    return (palettes[key] = { hue: Math.atan2(y, x) * 180 / Math.PI, swing: one > 0.5 ? 34 + 60 * (1 - one) : 0, sat: Math.round(Math.min(78, 10 + strength * 130)) });
  };
  /** The colour `at` turns along the rainbow. */
  const rainbow = (p, at) => `hsl(${(p.swing ? p.hue + p.swing * Math.sin(at * 2 * Math.PI) : at * 360).toFixed(1)},${p.sat}%,66%)`;

  GB.CardBack = {
    follow: FOLLOW, palette: paletteFor,
    /** How far along the sheen's slant a point of the card is (-0.5 .. 0.5; u, v = 0 .. 1 across and down), the way sweepGradient measures it. */
    along(u, v) { const a = LINE_DEG * Math.PI / 180, nx = Math.sin(a) * 428, ny = -Math.cos(a) * 600; return ((u - 0.5) * nx + (v - 0.5) * ny) / (Math.abs(nx) + Math.abs(ny)); },
    paths: PATHS,
    sweep: sweepGradient,   // the slanted corner-to-corner gradient the light passes use (also used by view/holoStrip.js)
    fullPath: 'assets/cards/back_full.webp',   // the finished back at 750 x 1050, sharp enough to fill a phone screen
    fullKey: 'cardback/full',
    keys: KEYS,

    /** Queue the three layers for loading (called from the scene's preload), and the chosen colour theme's own art when it is not Blinko Original. */
    preload(scene, themeId) {
      Object.keys(PATHS).forEach(k => scene.load.image(KEYS[k], PATHS[k])); scene.load.image(GB.CardBack.fullKey, GB.CardBack.fullPath);
      GB.CardBack.queueTheme(scene, themeId);
    },

    // ---- colour themes (the theme store) ----------------------------------------------------------------------------------------
    // A theme id looks like 'classic/royal-violet'. Each one has its own three layers (428 x 600 WebP, the same art recoloured), its finished 750 x 1050 back
    // and a 214 x 300 picture (the theme store's tile, already loaded). Choosing a theme points every card back at those pictures: the falling cards, the
    // collection, the viewer, the end screen. Only the chosen theme is kept in memory.
    themeId: 'classic/original',
    smallKey: null,   // the 214 x 300 back of the chosen theme (null: the theme's own back.png)

    themeKeys(id) {
      const [coll, slug] = String(id).split('/');
      return {
        base: `cb/${id}/base`,
        holo: `cb/${id}/holo`,
        logo: `cb/${id}/logo`,
        full: `cb/${id}/full`,
        small: `store/${coll}/${slug}`,
        files: {
          base: `assets/cards/collections/layers/${coll}-${slug}-base.webp`,
          holo: `assets/cards/collections/layers/${coll}-${slug}-holo.webp`,
          logo: `assets/cards/collections/layers/${coll}-${slug}-logo.webp`,
          full: `assets/cards/collections/${coll}/${coll}-${slug}.png`,
        },
      };
    },

    isOriginal(id) { return !id || id === 'classic/original'; },

    queueTheme(scene, id) {
      if (GB.CardBack.isOriginal(id)) return false;
      const k = GB.CardBack.themeKeys(id);
      ['base', 'holo', 'logo', 'full'].forEach(n => { if (!scene.textures.exists(k[n])) scene.load.image(k[n], k.files[n]); });
      return true;
    },

    hasTheme(scene, id) { if (GB.CardBack.isOriginal(id)) return true; const k = GB.CardBack.themeKeys(id); return ['base', 'holo', 'logo', 'full', 'small'].every(n => scene.textures.exists(k[n])); },

    /** Point every card back at the theme's pictures (they must be loaded). Drops the previous theme's pictures. */
    apply(scene, id) {
      const old = GB.CardBack.themeId;
      if (!GB.CardBack.hasTheme(scene, id)) return false;
      if (GB.CardBack.isOriginal(id)) {
        Object.assign(KEYS, { base: 'cardback/base', holo: 'cardback/holo', logo: 'cardback/logo' });
        GB.CardBack.fullKey = 'cardback/full'; GB.CardBack.smallKey = null; GB.CardBack.themeId = 'classic/original';
      } else {
        const k = GB.CardBack.themeKeys(id);
        Object.assign(KEYS, { base: k.base, holo: k.holo, logo: k.logo });
        GB.CardBack.fullKey = k.full; GB.CardBack.smallKey = k.small; GB.CardBack.themeId = id;
      }
      if (old !== GB.CardBack.themeId && !GB.CardBack.isOriginal(old)) {
        const o = GB.CardBack.themeKeys(old);
        ['base', 'holo', 'logo', 'full'].forEach(n => {
          if (scene.textures.remove && scene.textures.exists(o[n])) scene.textures.remove(o[n]);
        });
      }
      return true;
    },

    /** The player chose another theme: load its pictures if they are not here yet, then switch. done(ok) runs after. */
    change(scene, id, done) {
      if (id === GB.CardBack.themeId) { if (done) done(true); return; }
      if (GB.CardBack.hasTheme(scene, id)) { if (done) done(GB.CardBack.apply(scene, id)); return; }
      if (!GB.CardBack.queueTheme(scene, id) || !scene.load || !scene.load.once) { if (done) done(false); return; }
      scene.load.once('complete', () => { const ok = GB.CardBack.apply(scene, id); if (done) done(ok); });
      scene.load.start();
    },

    canAnimate(scene) {
      return !!(scene && scene.textures && scene.textures.createCanvas && Object.values(KEYS).every(k => scene.textures.exists(k)));
    },

    /**
     * The glisten: Trip Sheet's profile-tile sheen on the finished back, so a card back on show never looks dead. A soft gold band (the same slanted
     * gradient, rgb 255,240,190) glides corner to corner over 4.4 s, resting a third of each cycle, flaring the hexagons under it, with a few small
     * sparkles. Draws on a canvas texture that replaces the card's picture; call release() to throw it away. Returns { release, active, follow }.
     * follow(x, y): a finger is on the card there (-1 .. 1 from its middle to its edges): a rainbow slides over the hexagons with it and the ones under it
     * light up. follow(null): the finger has gone, and the colours drift back. Untouched, nothing extra is drawn and the glisten looks as it always did.
     */
    glisten(scene, image, { w = 540, h = 756 } = {}) {
      const ok = scene && scene.textures && scene.textures.createCanvas && scene.textures.exists(GB.CardBack.fullKey) && scene.textures.exists(KEYS.holo);
      if (!ok || typeof document === 'undefined') return { active: false, release() {}, follow() {} };
      const name = `cardback/glisten${serial++}`;
      const tex = scene.textures.createCanvas(name, w, h), ctx = tex.getContext();
      const full = scene.textures.get(GB.CardBack.fullKey).getSourceImage(), holo = scene.textures.get(KEYS.holo).getSourceImage();
      const logoImg = scene.textures.get(KEYS.logo).getSourceImage();
      const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
      const t2 = tmp.getContext('2d');
      let released = false, rest = false, last = 0;
      const light = { on: false, amt: 0, x: 0, y: 0, tx: 0, ty: 0, at: 0, cost: 0, c: null };   // the finger's rainbow: amt is how much of it shows (0 .. 1)
      const drawLight = () => {
        if (!light.c) { light.c = document.createElement('canvas'); light.c.width = w; light.c.height = h; }
        const l = light.c.getContext('2d'), p = paletteFor(KEYS.holo, holo), from = light.x * FOLLOW.turnX + light.y * FOLLOW.turnY;
        l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, w, h); l.drawImage(holo, 0, 0, w, h);
        const g = sweepGradient(l, w, h);
        for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, rainbow(p, i / 12 - from));
        l.globalCompositeOperation = 'color'; l.fillStyle = g; l.fillRect(0, 0, w, h);                  // new colours, the hexagons' own light and dark
        const cx = (light.x + 1) * w / 2, cy = (light.y + 1) * h / 2, spot = l.createRadialGradient(cx, cy, 0, cx, cy, w * 0.62);
        spot.addColorStop(0, `rgba(255,255,255,${FOLLOW.glow})`); spot.addColorStop(1, 'rgba(255,255,255,0)');
        l.globalCompositeOperation = 'overlay'; l.fillStyle = spot; l.fillRect(0, 0, w, h);             // brighter under the finger
        l.globalCompositeOperation = 'destination-in'; l.drawImage(holo, 0, 0, w, h);                   // hexagons only
        ctx.globalAlpha = light.amt * FOLLOW.strength; ctx.drawImage(light.c, 0, 0);
        ctx.globalAlpha = light.amt; ctx.drawImage(logoImg, 0, 0, w, h);                                // the logo stays on top
        ctx.globalAlpha = 1;
      };
      /** Move the rainbow towards the finger (or back to rest). True while any of it shows. */
      const stepLight = now => {
        const dt = Math.min(60, now - (light.at || now)); light.at = now;
        if (!light.on && !light.amt) return false;
        const k = 1 - Math.exp(-dt / (light.on ? FOLLOW.lagMs : FOLLOW.outMs / 2));
        light.x += (light.tx - light.x) * k; light.y += (light.ty - light.y) * k;
        light.amt = clamp01(light.amt + (light.on ? dt / FOLLOW.inMs : -dt / FOLLOW.outMs));
        return true;
      };
      const draw = f => {
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(full, 0, 0, w, h);
        if (light.amt > 0) drawLight();
        if (f !== null) {
          const a = k => clamp01(f + k);
          t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, w, h);
          t2.drawImage(holo, 0, 0, w, h);
          t2.globalCompositeOperation = 'destination-in';
          const gh = sweepGradient(t2, w, h);
          gh.addColorStop(0, 'rgba(0,0,0,0)');
          gh.addColorStop(a(-0.14), 'rgba(0,0,0,0)');
          gh.addColorStop(a(0), 'rgba(0,0,0,0.8)');
          gh.addColorStop(a(0.14), 'rgba(0,0,0,0)');
          gh.addColorStop(1, 'rgba(0,0,0,0)');
          t2.fillStyle = gh; t2.fillRect(0, 0, w, h);
          ctx.globalAlpha = 1 - 0.75 * light.amt;                                // gentler under a finger: the two lights together would turn white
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
        const t = clock.t, now = Date.now(), touched = light.on || light.amt > 0;
        // Under a finger it is redrawn on every screen refresh, as long as the phone draws it quickly enough; otherwise at the usual pace.
        if (touched && now - last < (light.cost < 7 ? 14 : 30)) return;
        if (touched) {
          stepLight(now);
          if (t < 0.2) { last = now; draw(null); rest = light.amt === 0; sparked = [false, false]; light.cost += (Date.now() - now - light.cost) * 0.2; return; }
        }
        const pace = GB.LiteMode ? GB.LiteMode.pace(scene, 30) : 30;   // Lite mode: CALM redraws less often, OFF leaves the back at rest (a finger still lights it)
        if (t < 0.2 || (pace === Infinity && !touched)) { if (!rest) { draw(null); rest = true; } sparked = [false, false]; return; }
        rest = false;
        if (now - last < (touched ? 0 : pace)) return; last = now;
        const e = (t - 0.2) / 0.8, k = e * (2 - e);   // eases out: the band is in view almost at once and settles at the far corner
        draw(-0.08 + 1.38 * k);
        if (touched) light.cost += (Date.now() - now - light.cost) * 0.2;
        [0.55, 0.72].forEach((at, i) => {
          if (!sparked[i] && t >= at && image.scene && GB.Effects) {
            sparked[i] = true;
            GB.Effects.sparkle(
              scene,
              image.x + (Math.random() - 0.5) * image.displayWidth * 0.7,
              image.y + (Math.random() - 0.5) * image.displayHeight * 0.7,
              { count: 5, radius: 16, duration: 560, color: 0xfff0be, depth: (image.depth || 0) + 1 }
            );
          }
        });
      } });
      return {
        active: true,
        follow(x, y) {
          if (x === null || x === undefined) { light.on = false; light.tx = light.ty = 0; return; }
          light.tx = Math.max(-1, Math.min(1, x)); light.ty = Math.max(-1, Math.min(1, y));
          if (!light.on && !light.amt) { light.x = light.tx; light.y = light.ty; light.at = Date.now(); }   // it starts where the finger lands
          light.on = true;
        },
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
      // The card keeps the size it was given: a coloured theme's small picture is 214 x 300 but this canvas is 428 x 600, so swapping the texture alone made the card twice as big.
      const begin = mode => {
        started = true;
        draw(mode === 'build' ? dark : lit);
        const dw = image.displayWidth,
          dh = image.displayHeight;
        image.setTexture(name);
        if (dw > 0 && dh > 0) image.setDisplaySize(dw, dh);
      };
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
