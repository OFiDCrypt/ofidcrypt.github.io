/**
 * The Originals card back (Madden, Dec 25): NFT cards (the Originals collection) have their own back, a deeper metallic gold with a small
 * ORIGINALS mark, never offered as an unlockable back. While it shows, a hard bright sheen sweeps across it again and again (sharper and
 * faster than the normal back's glisten), and a finger on the card pulls the sheen towards it. The picture loads the first time an
 * Originals card opens, so players without one never fetch it. Same shape as GB.CardBack's show and glisten, so the viewer swaps them in.
 */
(function (GB) {
  'use strict';

  const KEY = 'originals-back', PATH = 'assets/cards/originals/originals-back.webp';
  const CYCLE_MS = 2300, SWEEP = 0.62;   // a sweep takes 62% of each 2.3 s cycle, then a short rest
  const INNER = { inset: 29 / 750, r: 30 / 750 };   // the back's thin inner border line on the 750 x 1050 art: the sheen stays inside it, like the other backs (Madden, Dec 25)
  let serial = 0;
  const none = { active: false, play(o) { if (o && o.onDone) o.onDone(); }, turn() {}, release() {}, follow() {} };

  /** The back a card shows face down: the Originals back for an Original (once its picture is there), else the world's card back. */
  GB.cardBackKey = (scene, kind) => (GB.OriginalsBack && GB.OriginalsBack.wears(kind) && GB.OriginalsBack.ready(scene) ? KEY : GB.texKey(scene.theme, 'cardBack'));
  /** CardBack.attach's light show for a face-down card, or for one on the Originals back its own sheen (same play / turn / release). */
  GB.backShow = (scene, image) => {
    if (!(image && image.texture && image.texture.key === KEY)) return GB.CardBack.attach(scene, image);
    let glow = null;
    return { active: true,
      play({ ms = 0, onDone } = {}) {
        if (!glow) glow = GB.OriginalsBack.glisten(scene, image);
        if (onDone) { if (ms && scene.time && scene.time.delayedCall) scene.time.delayedCall(ms, onDone); else onDone(); }
      },
      turn() {}, follow() {},
      release() { if (glow) { glow.release(); glow = null; } } };
  };

  /**
   * The small ? beside an Original (Madden, Dec 25: "a help button small question mark ... test NFT, Enable testnet in your wallet to view.
   * Learn more"). A tap asks the host to explain it (engineHost.js 'original-help': a short note and LEARN MORE, which opens the Golden Giddy
   * page with this copy's status). Uses the shared GB.ui.infoButton. Returns that button, or null for a card that isn't an Original or with no host.
   */
  GB.originalHelp = (scene, kind, x, y, { size = 24, onTap = null } = {}) => {
    if (!(GB.OriginalsBack && GB.OriginalsBack.wears(kind)) || !scene.bridge || !GB.ui || !GB.ui.infoButton) return null;
    return GB.ui.infoButton(scene, x, y, { size, onClick: () => {
      if (onTap) onTap();
      const prof = scene.bridge.profile, copy = (prof && Array.isArray(prof.awardCards) ? prof.awardCards : []).filter(a => a.card === kind.id).sort((a, b) => a.edition - b.edition)[0] || null;
      scene.bridge.action('original-help', { card: kind.id, name: kind.name, mint: copy ? copy.mint : null, edition: copy ? copy.edition : null, of: copy ? copy.of : null });
    } }).paint({ line: '#f5c542', ink: '#ffe9a8' });
  };

  GB.OriginalsBack = {
    KEY, PATH,
    /** True for a card that wears the Originals back. */
    wears(kind) { return !!(kind && kind.collection === 'originals'); },
    ready(scene) { return !!(scene && scene.textures && scene.textures.exists(KEY)); },
    /** Loads the picture once; done() runs when it is there (at once if it already is). */
    load(scene, done) {
      if (GB.OriginalsBack.ready(scene)) { if (done) done(); return; }
      if (!scene || !scene.load || !scene.load.image) return;
      scene.load.image(KEY, PATH);
      if (done) scene.load.once('complete', done);
      scene.load.start();
    },
    /** In place of CardBack.attach's light show: the Originals back needs no build, it goes straight to its sheen. */
    show() { return none; },
    /** The moving sheen, drawn on a canvas that stands in for the card's picture. Returns { active, release, follow }. */
    glisten(scene, image, { w = 540, h = 756 } = {}) {
      if (!GB.OriginalsBack.ready(scene) || !scene.textures.createCanvas || typeof document === 'undefined') return none;
      const name = `${KEY}/sheen${serial++}`, tex = scene.textures.createCanvas(name, w, h);
      if (!tex) return none;
      const ctx = tex.getContext(), src = scene.textures.get(KEY).getSourceImage(), t0 = scene.time ? scene.time.now : Date.now();
      let released = false, pull = 0, pullTo = 0, fx = 0, fy = 0;
      const band = (pos, width, alpha) => {   // a slanted band of light at pos (0..1 along the card's diagonal), kept on the card's own pixels
        const ang = -0.62, nx = Math.cos(ang), ny = Math.sin(ang) * -1, len = w * Math.abs(nx) + h * Math.abs(ny);
        const cx = w / 2 + nx * (pos - 0.5) * len, cy = h / 2 - ny * (pos - 0.5) * len;
        const g = ctx.createLinearGradient(cx - nx * width, cy + ny * width, cx + nx * width, cy - ny * width);
        g.addColorStop(0, 'rgba(255,240,190,0)'); g.addColorStop(0.42, `rgba(255,236,170,${alpha * 0.55})`);
        g.addColorStop(0.5, `rgba(255,255,245,${alpha})`); g.addColorStop(0.58, `rgba(255,236,170,${alpha * 0.55})`); g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      };
      const inner = () => {   // the rounded rectangle inside the inner border line
        const x0 = INNER.inset * w, y0 = INNER.inset * w, x1 = w - x0, y1 = h - y0, r = INNER.r * w;
        ctx.beginPath(); ctx.moveTo(x0 + r, y0);
        ctx.arcTo(x1, y0, x1, y1, r); ctx.arcTo(x1, y1, x0, y1, r); ctx.arcTo(x0, y1, x0, y0, r); ctx.arcTo(x0, y0, x1, y0, r); ctx.closePath();
      };
      const draw = () => {
        if (released) return;
        const now = scene.time ? scene.time.now : Date.now(), c = ((now - t0) % CYCLE_MS) / CYCLE_MS;
        pull += (pullTo - pull) * 0.15;
        ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
        ctx.save(); inner(); ctx.clip();   // light only inside the inner border: the outer rim and the rounded corners stay as they are
        ctx.globalCompositeOperation = 'source-atop';
        if (c < SWEEP) { const k = c / SWEEP, e = k * k * (3 - 2 * k); band(-0.15 + 1.3 * e, w * 0.16, 0.85); band(-0.3 + 1.3 * e, w * 0.05, 0.6); }
        if (pull > 0.02) band(0.5 + (fx * 0.35 + fy * 0.25), w * 0.22, 0.5 * pull);   // the finger's own glint
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
        tex.refresh();
      };
      draw();
      image.setTexture(name);
      if (scene.events && scene.events.on) scene.events.on('update', draw);
      return {
        active: true,
        follow(x, y) { if (x === null || x === undefined) { pullTo = 0; return; } fx = x; fy = y; pullTo = 1; },
        release() {
          if (released) return; released = true;
          if (scene.events && scene.events.off) scene.events.off('update', draw);
          if (image && image.scene && image.texture && image.texture.key === name) image.setTexture(KEY);
          if (scene.textures.exists(name)) scene.textures.remove(name);
        },
      };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
