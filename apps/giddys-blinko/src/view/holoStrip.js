/**
 * The holographic panel on a card's face (the silver strip between the shield and the POWER / DEFENSE box), given its own light pass (like the card back's, but tinted to the panel's pink, blue and green):
 * a very faint pink, blue and green band travels from the top left corner down towards the bottom right, the flecks under it flare softly, and a few tiny stars twinkle on its front; it rests for a fifth of each 4.4 s cycle.
 * Used on the small cards of the collection, where each strip runs on its own beat so the whole page does not flash at once.
 * It draws only the light (an additive picture laid over the card), so the card itself is never replaced. Needs a canvas; without one it does nothing.
 */
(function (GB) {
  'use strict';

  /** The panel on the 750 x 1050 face art (inside its silver outline). */
  const ART = { w: 750, h: 1050 }, RECT = { x: 152, y: 924, w: 276, h: 65 };   // y is the default; each card kind says where its own panel is (kind.holoY)
  const CYCLE_MS = 4400, REST = 0.2, W = 144, H = 32;
  let serial = 0;

  GB.HoloStrip = {
    rect: RECT,

    /**
     * Where a card kind's holo panel is on the 750 x 1050 face art: { x, y, w, h, square }. Hero, Challenger and Originals cards use RECT at
     * their holoY. A kind with its own `holo` (the Series 1 emote and boost cards, config.js) gives its panel instead: theirs runs from the
     * badge right up to the Material / Emotion box and past its rounded left corners, and `square` keeps the light's right end square so it
     * follows the box's own curve (Madden, Dec 29: the reflective part stopped short of the box in a hard rectangle; only the box's border
     * should be the hard colour). The light is added over the face, so over the box's dark it adds nothing and stops at the box's edge.
     */
    panel(kind) {
      const y = (kind && Number(kind.holoY)) || RECT.y;
      return { x: RECT.x, y, w: RECT.w, h: RECT.h, square: false, ...((kind && kind.holo) || {}) };
    },

    /**
     * Light the strip of `tile` (a card image) with its own light pass. `parent` is the container the tile is in (or null: then the light sits on top of the
     * tile at depth `depth`). `phase` (0..1) delays the first pass by that share of a cycle so a page of cards does not flash together; every pass starts at
     * the strip's left. `faceKey` is the card face's picture: the light shows only while the tile is showing it (a card that is face down, or turning,
     * has no light). `y` is where the panel sits on the art. Returns { image, release, restart }; release() stops it and throws the picture away,
     * restart() makes a pass begin at once (the viewer calls it as the card turns face up).
     */
    attach(scene, tile, parent, { phase = 0, y = RECT.y, panel = null, faceKey = null, depth = 0 } = {}) {
      const P = panel || { x: RECT.x, y, w: RECT.w, h: RECT.h, square: false };   // the panel to light (GB.HoloStrip.panel(kind)), else RECT at y
      const none = { image: null, release() {} };
      if (!scene || !scene.textures || !scene.textures.createCanvas || typeof document === 'undefined' || !GB.CardBack || !GB.CardBack.sweep) return none;
      const key = faceKey || (tile.texture && tile.texture.key);
      if (!key || !scene.textures.exists(key) || !GB.Motion.on(scene)) return none;
      const src = scene.textures.get(key).getSourceImage();
      if (!src || !src.width) return none;
      const name = `holostrip/${serial++}`;
      const tex = scene.textures.createCanvas(name, W, H), ctx = tex.getContext();
      const k = src.width / ART.w;
      const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
      const t2 = tmp.getContext('2d');
      const { clamp01 } = GB;
      // The light travels from the top left corner down towards the bottom right (a gentle slant along the strip).
      const ang = 60 * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang), cx = W / 2, cy = H / 2;
      const proj = [[0, 0], [W, 0], [0, H], [W, H]].map(q => (q[0] - cx) * dx + (q[1] - cy) * dy), lo = Math.min(...proj), hi = Math.max(...proj);
      const sweep = c => c.createLinearGradient(cx + dx * lo, cy + dy * lo, cx + dx * hi, cy + dy * hi);   // 0 at the top left corner, 1 at the bottom right
      // The panel is blue, green and pink, so the pass is too: a very faint prism band, a few tiny stars riding its front.
      const TRI = ['255,130,205', '120,200,255', '140,255,195'];
      const stars = Array.from({ length: 7 }, (_, i) => ({ at: 0.14 + (i / 6) * 0.72 + (Math.random() - 0.5) * 0.05, y: (0.16 + Math.random() * 0.68) * H, size: 1.6 + Math.random() * 1.6, col: TRI[i % 3] }));
      const star = (x, y, r, col, a) => {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(${col},${a})`; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r * 0.9); ctx.lineTo(x, y + r * 0.9); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`; ctx.beginPath(); ctx.arc(x, y, r * 0.22, 0, 6.283); ctx.fill(); ctx.restore();
      };
      const draw = f => {
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.clearRect(0, 0, W, H);
        if (f !== null) {
          const a = d => clamp01(f + d);
          // The flecks of the strip itself, lit only under the band (so they flare softly as it passes).
          t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, W, H);
          t2.drawImage(src, P.x * k, P.y * k, P.w * k, P.h * k, 0, 0, W, H);
          t2.globalCompositeOperation = 'destination-in';
          const gh = sweep(t2);
          gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(a(-0.12), 'rgba(0,0,0,0)'); gh.addColorStop(a(0), 'rgba(0,0,0,0.22)'); gh.addColorStop(a(0.12), 'rgba(0,0,0,0)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
          t2.fillStyle = gh; t2.fillRect(0, 0, W, H);
          ctx.drawImage(tmp, 0, 0);
          // A very faint prism band: pink, then blue, then green as it passes.
          const g = sweep(ctx);
          g.addColorStop(0, `rgba(${TRI[0]},0)`); g.addColorStop(a(-0.14), `rgba(${TRI[0]},0)`); g.addColorStop(a(-0.07), `rgba(${TRI[0]},0.05)`);
          g.addColorStop(a(0), `rgba(${TRI[1]},0.09)`); g.addColorStop(a(0.07), `rgba(${TRI[2]},0.05)`); g.addColorStop(a(0.14), `rgba(${TRI[2]},0)`); g.addColorStop(1, `rgba(${TRI[2]},0)`);
          ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
          // Tiny stars light up on the band's front as it reaches them, and fade just behind it.
          const pos = lo + (f) * (hi - lo);   // where the band's middle is, along its direction of travel
          stars.forEach(st => {
            const sp = lo + st.at * (hi - lo), x = cx + (sp - (st.y - cy) * dy) / dx;   // the star sits on the band's path at its own height
            const near = 1 - Math.min(1, Math.abs(pos - sp) / ((hi - lo) * 0.16));
            if (near > 0 && x > 2 && x < W - 2) star(x, st.y, st.size * (0.6 + 0.6 * near), st.col, 0.5 * near);
          });
          // Nothing outside the strip's rounded ends (a square panel keeps its right end square: the box beside it sets the curve).
          ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = '#000';
          ctx.beginPath(); const r = H * 0.22, rr = P.square ? 0 : r;
          ctx.moveTo(r, 0); ctx.arcTo(W, 0, W, H, rr); ctx.arcTo(W, H, 0, H, rr); ctx.arcTo(0, H, 0, 0, r); ctx.arcTo(0, 0, W, 0, r); ctx.closePath(); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        tex.refresh();
      };
      draw(null);
      const image = scene.add.image(0, 0, name).setBlendMode('ADD').setDepth(depth);
      if (parent && parent.add) parent.add(image);
      const place = () => {   // follows the tile (it dips, dims and slams back)
        const dw = tile.displayWidth, dh = tile.displayHeight;
        image.setPosition(tile.x + ((P.x + P.w / 2) / ART.w - 0.5) * dw, tile.y + ((P.y + P.h / 2) / ART.h - 0.5) * dh)
          .setDisplaySize(P.w / ART.w * dw, P.h / ART.h * dh).setAlpha(tile.alpha).setVisible(tile.visible && tile.texture && tile.texture.key === key && !tile.angle);
        return image.visible;
      };
      place();
      let released = false, rest = true, last = 0, wasShown = false;
      let startAt = Date.now() + phase * CYCLE_MS;   // when cycle 0 begins: a pass starts REST of the way into every cycle, at the strip's left
      const clock = { t: 0 };
      const tween = scene.tweens.add({ targets: clock, t: 1, duration: 1000, repeat: -1, ease: 'Linear', onUpdate: () => {
        if (released) return;
        if (!tile.scene || !image.scene) { api.release(); return; }
        const shown = place();
        if (shown && !wasShown && api.autoStart) startAt = Date.now() - REST * CYCLE_MS;   // it just turned face up: the pass starts at once
        wasShown = shown;
        if (!shown) return;
        const now = Date.now(), t = now < startAt ? 0 : (((now - startAt) % CYCLE_MS) / CYCLE_MS);
        if (t < REST) { if (!rest) { draw(null); rest = true; } return; }
        const pace = GB.LiteMode ? GB.LiteMode.pace(scene, 40) : 40;   // Lite mode: CALM redraws less often, OFF leaves the strip at rest
        if (pace === Infinity) { if (!rest) { draw(null); rest = true; } return; }
        rest = false;
        if (now - last < pace) return; last = now;
        const e = (t - REST) / (1 - REST);
        draw(-0.08 + 1.38 * e * (2 - e));
      } });
      const api = {
        image, autoStart: !!faceKey,
        restart() { startAt = Date.now() - REST * CYCLE_MS; },
        release() {
          if (released) return; released = true;
          if (tween && tween.stop) tween.stop(); scene.tweens.killTweensOf(clock);
          if (image.scene) image.destroy();
          if (scene.textures.exists(name)) scene.textures.remove(name);
        },
      };
      return api;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
