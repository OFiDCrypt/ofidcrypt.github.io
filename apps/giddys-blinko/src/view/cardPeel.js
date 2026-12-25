/**
 * The peelable strip on a wallet card's face (Golden Giddy first, Dec 25; Madden: "Swipe to remove from left to right from the round bit, press hold drag").
 * In the full card viewer, press and hold the round badge, then drag to the right: the strip (badge, holo panel and ticker box) peels off and shows what is
 * printed under it (the owner's wallet, the mint transaction, the ticker and "#1 of 1"). Let go past most of the way and it comes off; before that it
 * sticks back. The printed panel is a second picture of the whole card (kind.underImage), shown over the card only as far as the strip has come off.
 * Plain Phaser, no library. Draft on a side branch.
 */
(function (GB) {
  'use strict';

  const ART = 750, BALL = { x: 107, y: 918, r: 55 }, STRIP = { x0: 40, x1: 692, y0: 858, y1: 982 }, HOLD_MS = 180, DONE_AT = 0.7;

  GB.CardPeel = {
    /** Starts the peel for `card` (the viewer's face image) if `kind` has an under picture. Returns null otherwise, or { grab, drag, release, objects, destroy }. */
    attach(scene, card, kind, { depth = 16, onLoaded, faceKey = null } = {}) {
      if (!kind || !kind.underImage || !scene || !scene.add) return null;
      const key = `peel-under/${kind.id}`;
      let under = null, flap = null, shadow = null, reveal = 0, held = null, done = false, gone = false;

      function build() {
        if (gone || under || !scene.textures.exists(key)) return;
        under = scene.add.image(card.x, card.y, key).setDepth(depth).setVisible(false);
        shadow = scene.add.rectangle(0, 0, 10, 10, 0x140c02, 0.45).setDepth(depth).setVisible(false);
        flap = scene.add.rectangle(0, 0, 10, 10, 0xe6e1d4, 1).setDepth(depth + 0.1).setVisible(false);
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
        // the strip folded back on itself: a pale flap past the fold, shorter than what came off, with its shadow
        const fw = (xr - STRIP.x0) * 0.55, show = reveal > 0 && !done;
        const a = toWorld(xr, 886), b = toWorld(xr + fw, 956);
        flap.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2).setSize(Math.max(1, b.x - a.x), b.y - a.y).setDisplaySize(Math.max(1, b.x - a.x), b.y - a.y).setVisible(show && fw > 1);
        shadow.setPosition((a.x + b.x) / 2 + 5 * s, (a.y + b.y) / 2 + 4 * s).setDisplaySize(Math.max(1, b.x - a.x), b.y - a.y).setVisible(show && fw > 1);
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
          if (scene.tweens) scene.tweens.add({ targets: o, r: to, duration: to ? 220 : 260, ease: to ? 'Quad.easeOut' : 'Back.easeOut', onUpdate: () => { reveal = o.r; paint(); }, onComplete: () => { reveal = to; done = to === 1; paint(); } });
          else { reveal = to; done = to === 1; paint(); }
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
