/**
 * CARD TRAY: the foam tray the caught cards drop into, top right under the timer: four card-shaped cut-outs side by side in one thin-bezelled
 * slab, in the same soft navy foam as the ball and coin trays of the brand art (a rounded body lit from the top left, each cut-out dark with its
 * shadow falling inside it and a thin light rim catching along its lower right edge).
 * Drawn once to a canvas texture (at 3x, so it stays sharp). Without canvas support (the test mock) a flat version is drawn with graphics.
 *   GB.CardTray.GEOM   sizes in game units: w, h (the slab), slotW, slotH, gap, pad
 *   GB.CardTray.ensure(scene)  the texture key
 *   GB.heldEdge.attach(scene, graphics, rect)   the edge of a card kept face down: it glides between gold and the uncommon pearl, the same for an uncommon and a rare
 */
(function (GB) {
  'use strict';

  const MARGIN = 6, SCALE = 3;
  /** The sizes of a tray (game units): `slots` card-shaped cut-outs of slotW x slotH side by side, `gap` between them, `pad` of foam round them. */
  const geom = (slots = 4, slotW = 27, slotH = 36, gap = 5, pad = 6) => ({ slots, slotW, slotH, gap, pad, margin: MARGIN, w: slots * slotW + (slots - 1) * gap + pad * 2, h: slotH + pad * 2 });
  const GEOM = geom();   // the one by the timer
  const keyOf = G => `fx/cardTray/${G.slots}x${G.slotW}x${G.slotH}x${G.gap}x${G.pad}`;

  const rr = (c, x, y, w, h, r, keep) => {
    if (!keep) c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  };

  function paint(canvas, G) {
    const SLOTS = G.slots, SLOT_W = G.slotW, SLOT_H = G.slotH, GAP = G.gap, PAD = G.pad, GEOM = G;
    const u = SCALE, c = canvas.getContext('2d'), m = MARGIN * u, W = GEOM.w * u, H = GEOM.h * u;
    c.clearRect(0, 0, canvas.width, canvas.height);
    // the slab: a soft shadow under it, navy foam lit from the top left
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 9 * u; c.shadowOffsetY = 3 * u;
    const body = c.createLinearGradient(m, m, m + W * 0.4, m + H);
    body.addColorStop(0, '#3a4966'); body.addColorStop(1, '#1e2841');
    rr(c, m, m, W, H, 9 * u); c.fillStyle = body; c.fill();
    c.restore();
    // a fine grain, like foam
    c.save(); rr(c, m, m, W, H, 9 * u); c.clip();
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 700; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'; c.fillRect(m + rnd() * W, m + rnd() * H, u * 0.8, u * 0.8); }
    c.restore();
    // the thin bezel: a light edge along the top and left, a dark one along the bottom and right
    const bez = c.createLinearGradient(m, m, m + W, m + H);
    bez.addColorStop(0, 'rgba(255,255,255,0.5)'); bez.addColorStop(0.45, 'rgba(255,255,255,0.08)'); bez.addColorStop(1, 'rgba(0,0,0,0.45)');
    rr(c, m + 0.75 * u, m + 0.75 * u, W - 1.5 * u, H - 1.5 * u, 8.5 * u); c.lineWidth = 1.5 * u; c.strokeStyle = bez; c.stroke();
    // the cut-outs
    for (let i = 0; i < SLOTS; i++) {
      const x = m + (PAD + i * (SLOT_W + GAP)) * u, y = m + PAD * u, w = SLOT_W * u, h = SLOT_H * u, r = 4.5 * u;
      c.save();
      rr(c, x, y, w, h, r); c.clip();
      const pit = c.createLinearGradient(x, y, x + w * 0.3, y + h);
      pit.addColorStop(0, '#0a101d'); pit.addColorStop(1, '#222d44');
      c.fillStyle = pit; c.fillRect(x, y, w, h);
      // the shadow the foam throws into the pit: a heavy frame outside the cut-out, shifted down and right, blurred
      c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = 6 * u; c.shadowOffsetX = 1.6 * u; c.shadowOffsetY = 2.2 * u;
      c.beginPath(); c.rect(x - 40 * u, y - 40 * u, w + 80 * u, h + 80 * u); rr(c, x, y, w, h, r, true); c.fillStyle = '#000'; c.fill('evenodd');
      c.restore();
      // the thin light rim on the lower right of the cut-out
      c.save();
      const rim = c.createLinearGradient(x, y, x + w, y + h);
      rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(0.55, 'rgba(255,255,255,0.05)'); rim.addColorStop(1, 'rgba(255,255,255,0.55)');
      rr(c, x, y, w, h, r); c.lineWidth = 1.1 * u; c.strokeStyle = rim; c.stroke();
      c.restore();
    }
  }

  GB.CardTray = {
    GEOM,
    geom,
    /** The tray's texture for a geometry (made once per game; the default is the one by the timer). Returns its key. */
    ensure(scene, G = GEOM) {
      const KEY = keyOf(G);
      if (scene.textures.exists(KEY)) return KEY;
      const W = Math.round((G.w + MARGIN * 2) * SCALE), H = Math.round((G.h + MARGIN * 2) * SCALE);
      try {
        if (scene.textures.createCanvas && typeof document !== 'undefined') {
          const tex = scene.textures.createCanvas(KEY, W, H);
          paint(tex.getCanvas ? tex.getCanvas() : tex.canvas, G); tex.refresh();
          return KEY;
        }
      } catch (e) { /* fall through to the flat version */ }
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0x2a3550, 1).fillRoundedRect(0, 0, G.w + MARGIN * 2, G.h + MARGIN * 2, 9);
      g.generateTexture(KEY, G.w + MARGIN * 2, G.h + MARGIN * 2);
      g.destroy();
      return KEY;
    },
    /** Extra room round the slab in the texture, in game units (for its shadow). */
    MARGIN,
    SCALE,
  };

  const GOLD = [0xf5, 0xc5, 0x42];
  const pearl = () => { const c = GB.CONFIG.card.frame.uncommon.color; return [(c >> 16) & 255, (c >> 8) & 255, c & 255]; };   // the uncommon colour: the held edge glides between gold and it
  const mix = t => { const P = pearl(); return GOLD.map((g, i) => Math.round(g + (P[i] - g) * t)); };

  GB.heldEdge = {
    /** The colour at t (0 gold .. 1 pearl), as a number. */
    color(t) { const [r, g, b] = mix(t); return (r << 16) | (g << 8) | b; },
    /**
     * Keep `g` (a Graphics) drawn as a rounded edge round `rect()` ({x, y, w, h}, read again at every frame, so it can follow a moving card),
     * its colour gliding between gold and pearl. Returns { stop() }.
     */
    attach(scene, g, rect, { lw = 2, r = 4, pad = 1, ms = 700 } = {}) {
      const draw = t => {
        if (!g.scene && g.active === false) return;
        const q = rect();
        g.clear(); g.lineStyle(lw, GB.heldEdge.color(t), 1).strokeRoundedRect(q.x - q.w / 2 - pad, q.y - q.h / 2 - pad, q.w + pad * 2, q.h + pad * 2, r);
      };
      draw(0);
      if (!scene.tweens || !GB.Motion.on(scene)) return { stop() {}, draw() {} };
      const clock = { t: 0 };
      const tw = scene.tweens.add({
        targets: clock,
        t: 1,
        duration: ms,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          if (g.active === false) {
            if (tw) tw.stop();
            return;
          }
          draw(clock.t);
        },
      });
      return { stop() { if (tw) tw.stop(); }, draw() { draw(clock.t); } };   // draw(): redraw now (a card that moves every frame calls it so the ring is never a frame behind)
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
