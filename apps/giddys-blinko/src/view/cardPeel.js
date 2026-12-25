/**
 * The peelable strip on a wallet card's face (Golden Giddy first, Dec 25; Madden: "Swipe to remove from left to right from the round bit, press hold drag").
 * In the full card viewer, press and hold the round badge, then drag to the right: the strip (badge, holo panel and ticker box) peels off and shows what is
 * printed under it (the owner's wallet, the mint transaction, the ticker and "#1 of 1"). Let go past most of the way and it comes off; before that it
 * sticks back. The printed panel is a second picture of the whole card (kind.underImage), shown over the card only as far as the strip has come off.
 * Plain Phaser, no library. Draft on a side branch.
 */
(function (GB) {
  'use strict';

  const ART = 750, BALL = { x: 110.5, y: 919.5, r: 55 }, STRIP = { x0: 60, x1: 692, y0: 858, y1: 982 }, HOLD_MS = 180, DONE_AT = 0.7;
  const RING = 46.5, TOP = 886, BOTTOM = 956, FOLD = 0.55;   // the sticker's outline: the ball's ring, then the strip; the flap looks this much shorter than what came off

  /** Top and bottom of the sticker at x (card units), or null outside it: the round end, then the strip. */
  function edge(x) {
    let t = Infinity, b = -Infinity;
    const dx = x - BALL.x;
    if (Math.abs(dx) <= RING) { const h = Math.sqrt(RING * RING - dx * dx); t = BALL.y - h; b = BALL.y + h; }
    if (x >= BALL.x) { t = Math.min(t, TOP); b = Math.max(b, BOTTOM); }
    return t === Infinity ? null : [t, b];
  }

  GB.CardPeel = {
    /** Starts the peel for `card` (the viewer's face image) if `kind` has an under picture. Returns null otherwise, or { grab, drag, release, objects, destroy }. */
    attach(scene, card, kind, { depth = 16, onLoaded, faceKey = null, onPeeled = null } = {}) {
      if (!kind || !kind.underImage || !scene || !scene.add) return null;
      const key = `peel-under/${kind.id}`;
      let under = null, flap = null, shadow = null, reveal = 0, held = null, done = false, gone = false;

      function build() {
        if (gone || under || !scene.textures.exists(key)) return;
        under = scene.add.image(card.x, card.y, key).setDepth(depth).setVisible(false);
        shadow = scene.add.graphics().setDepth(depth).setVisible(false);
        flap = scene.add.graphics().setDepth(depth + 0.1).setVisible(false);
        api.objects.push(under, shadow, flap);
        if (onLoaded) onLoaded(under);
      }
      const tick = () => { if (reveal > 0) paint(); };   // the viewer turns, zooms and tilts the card: the printed panel follows every frame
      if (scene.events && scene.events.on) scene.events.on('update', tick);

      /** A point on the screen in the card picture's own 750-wide units. */
      const local = (wx, wy) => {
        const w = card.displayWidth, h = card.displayHeight;
        return { x: (wx - (card.x - w / 2)) / w * ART, y: (wy - (card.y - h / 2)) / h * ART * (h / w) };
      };
      const toWorld = (x, y) => ({ x: card.x - card.displayWidth / 2 + x / ART * card.displayWidth, y: card.y - card.displayHeight / 2 + y / ART * card.displayWidth });

      function paint() {
        if (!under || !card.scene) return;
        if (faceKey && card.texture && card.texture.key !== faceKey) { [under, flap, shadow].forEach(o => o.setVisible(false)); return; }   // the back is showing
        const k = under.texture.getSourceImage().width / ART, s = card.displayWidth / ART;
        under.setPosition(card.x, card.y).setDisplaySize(card.displayWidth, card.displayHeight);
        const xr = STRIP.x0 + (STRIP.x1 - STRIP.x0) * reveal;
        under.setCrop(0, STRIP.y0 * k, Math.max(0, xr) * k, (STRIP.y1 - STRIP.y0) * k).setVisible(reveal > 0);
        // the strip folded back on itself: the part that came off, its round end included, mirrored past the fold (Madden: the real curve)
        const show = reveal > 0 && !done, top = [], bottom = [];
        for (let x = xr; x >= STRIP.x0 - 1; x -= 2) {
          const e = edge(x); if (!e) continue;
          const fx = xr + (xr - x) * FOLD;
          top.push(toWorld(fx, e[0])); bottom.push(toWorld(fx, e[1]));
        }
        const pts = top.concat(bottom.reverse());
        [[shadow, 0x140c02, 0.45, 5 * s, 4 * s], [flap, 0xe6e1d4, 1, 0, 0]].forEach(([g, c, al, ox, oy]) => {
          g.clear(); if (!show || pts.length < 3) { g.setVisible(false); return; }
          g.fillStyle(c, al); g.fillPoints(pts.map(q => ({ x: q.x + ox, y: q.y + oy })), true); g.setVisible(true);
        });
      }

      /** The drag has settled: stuck back, or off. Once off, the card itself becomes the printed picture (Madden: "silently replace with the still"), so its own
       *  shine and tilt run on it, and the peel's layers go away. */
      function finish(to) {
        reveal = to; done = to === 1;
        if (done && onPeeled) { onPeeled(key); [under, flap, shadow].forEach(o => o && o.setVisible(false)); reveal = 0; return; }
        paint();
      }

      const api = {
        objects: [],
        get peeled() { return done; },
        /** A finger went down at (wx, wy): true when it is on the round badge, so the viewer leaves this finger to the peel. */
        grab(wx, wy) {
          if (done || !under) return false;
          const p = local(wx, wy);
          if (Math.hypot(p.x - BALL.x, p.y - BALL.y) > BALL.r) return false;
          held = { t: Date.now(), x0: p.x, on: false };
          return true;
        },
        /** The finger moved: once held for a moment, the strip follows it to the right. */
        drag(wx, wy) {
          if (!held) return;
          if (!held.on) { if (Date.now() - held.t < HOLD_MS) return; held.on = true; held.x0 = local(wx, wy).x; }
          reveal = Math.max(0, Math.min(1, (local(wx, wy).x - held.x0) / (STRIP.x1 - STRIP.x0)));
          paint();
        },
        /** The finger lifted: most of the way and the strip comes off, otherwise it sticks back. */
        release() {
          if (!held) return;
          held = null;
          const to = reveal >= DONE_AT ? 1 : 0, o = { r: reveal };
          if (scene.tweens) scene.tweens.add({ targets: o, r: to, duration: to ? 220 : 260, ease: to ? 'Quad.easeOut' : 'Back.easeOut', onUpdate: () => { reveal = o.r; paint(); }, onComplete: () => finish(to) });
          else finish(to);
        },
        /** Keeps the printed panel on the card while the viewer moves or resizes it. */
        follow() { paint(); },
        destroy() { gone = true; if (scene.events && scene.events.off) scene.events.off('update', tick); api.objects.forEach(o => { if (o && o.scene) o.destroy(); }); api.objects.length = 0; },
      };
      if (scene.textures.exists(key)) build();   // loaded on first use, so players without the card never fetch it
      else if (scene.load && scene.load.image) { scene.load.image(key, kind.underImage); scene.load.once('complete', build); scene.load.start(); }
      return api;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
