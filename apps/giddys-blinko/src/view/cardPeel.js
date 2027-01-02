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
  const RING = 46.5, TOP = 886, BOTTOM = 956, FOLD = 0.55, STICK = { x0: 60, x1: 690, y0: 870, y1: 970 };   // the sticker's outline: the ball's ring, then the strip; the flap looks this much shorter than what came off

  /** Top and bottom of the sticker at x (card units), or null outside it: the round end, then the strip. */
  function edge(x) {
    let t = Infinity, b = -Infinity;
    const dx = x - BALL.x;
    if (Math.abs(dx) <= RING) { const h = Math.sqrt(RING * RING - dx * dx); t = BALL.y - h; b = BALL.y + h; }
    if (x >= BALL.x) { t = Math.min(t, TOP); b = Math.max(b, BOTTOM); }
    return t === Infinity ? null : [t, b];
  }

  GB.CardPeel = {
    /** The sticker's shape and the fold, for other views that draw the same peel (src/giftReveal.js's peel hint). Read only. */
    GEOMETRY: Object.freeze({ ART, BALL, STRIP, RING, TOP, BOTTOM, FOLD, edge }),
    /** The release's springs, copied by the gift reveal's hint: off in `off` ms (Quad.easeOut), back in `back` ms (Back.easeOut). */
    RELEASE: Object.freeze({ off: 220, back: 260 }),
    /** Starts the peel for `card` (the viewer's face image) if `kind` has an under picture. Returns null otherwise, or { grab, drag, release, objects, destroy }. */
    attach(scene, card, kind, { depth = 16, onLoaded, faceKey = null, onPeeled = null, fullScreen = () => false, edition = null } = {}) {
      if (!kind || !kind.underImage || !scene || !scene.add) return null;
      // a numbered test copy prints its own number in the right box in place of "#1 of 1" (Madden, Dec 25: "1 of 10 etc")
      const ed = edition && edition.of > 1 && edition.edition > 0 ? { n: edition.edition | 0, of: edition.of | 0 } : null;
      const baseKey = `peel-under/${kind.id}`, key = ed ? `${baseKey}/${ed.n}-of-${ed.of}` : baseKey;
      function stamp() {
        if (!ed || scene.textures.exists(key) || !scene.textures.exists(baseKey) || !scene.textures.createCanvas) return;
        const src = scene.textures.get(baseKey).getSourceImage(), sx = src.width / ART;
        const tex = scene.textures.createCanvas(key, src.width, src.height); if (!tex) return;
        const ctx = tex.getContext();
        ctx.drawImage(src, 0, 0);
        ctx.fillStyle = 'rgb(96,66,20)'; ctx.fillRect(510 * sx, 921 * sx, 160 * sx, 23 * sx);   // the box's own colour over the old number
        ctx.fillStyle = 'rgb(236,222,186)'; ctx.font = `${16 * sx}px "Courier New", Courier, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`#${ed.n} of ${ed.of}`, 589 * sx, 932.5 * sx);
        tex.refresh();
      }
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
        if (done) {
          // the strip lets go and drifts off to the right, as if the wind took it (Madden); the card is already the printed picture underneath
          [under, flap, shadow].forEach(o => o && o.setVisible(false)); reveal = 0;
          if (onPeeled) onPeeled(key);
          if (motion()) blow(1);
          return;
        }
        paint();
      }
      const motion = () => !(GB.Motion && GB.Motion.on && !GB.Motion.on(scene));

      /** The sticker by itself (ball, holo strip and box) cut from the face, as a picture centred on its own middle. */
      function stickerImage() {
        const sk = `peel-sticker/${kind.id}`;
        if (!scene.textures.exists(sk)) {
          const src = scene.textures.get(faceKey).getSourceImage(), k = src.width / ART;
          const w = Math.round((STICK.x1 - STICK.x0) * k), h = Math.round((STICK.y1 - STICK.y0) * k);
          const tex = scene.textures.createCanvas(sk, w, h), ctx = tex.getContext();
          ctx.save(); ctx.beginPath();   // only the sticker's own outline: the round end and the strip
          ctx.arc((BALL.x - STICK.x0) * k, (BALL.y - STICK.y0) * k, RING * k, 0, Math.PI * 2);
          ctx.rect((BALL.x - STICK.x0) * k, (TOP - STICK.y0) * k, (STICK.x1 - BALL.x) * k, (BOTTOM - TOP) * k);
          ctx.clip(); ctx.drawImage(src, STICK.x0 * k, STICK.y0 * k, w, h, 0, 0, w, h); ctx.restore(); tex.refresh();
        }
        const c = toWorld((STICK.x0 + STICK.x1) / 2, (STICK.y0 + STICK.y1) / 2);
        return scene.add.image(c.x, c.y, sk).setDisplaySize((STICK.x1 - STICK.x0) / ART * card.displayWidth, (STICK.y1 - STICK.y0) / ART * card.displayWidth).setDepth(depth + 0.2);
      }
      /** dir 1: blown off to the right. dir -1: blown back in from the right and pressed down into place, then done(). */
      function blow(dir, done) {
        if (!scene.textures || !scene.textures.createCanvas || !faceKey || !scene.textures.exists(faceKey) || !scene.tweens) { if (done) done(); return; }
        const img = stickerImage(), home = { x: img.x, y: img.y }, away = { x: home.x + (scene.scale ? scene.scale.width : 800) * 0.9, y: home.y - card.displayHeight * 0.18 };
        api.objects.push(img);
        const o = { t: dir > 0 ? 0 : 1 };
        const place = t => {
          const e = t * t;
          img
            .setPosition(home.x + (away.x - home.x) * e, home.y + (away.y - home.y) * e + Math.sin(t * Math.PI * 2.2) * 10 * t)
            .setAngle(14 * e + 5 * Math.sin(t * 7))
            .setAlpha(1 - 0.85 * t);
        };
        place(o.t);
        scene.tweens.add({ targets: o, t: dir > 0 ? 1 : 0, duration: dir > 0 ? 720 : 560, ease: dir > 0 ? 'Sine.easeIn' : 'Cubic.easeOut', onUpdate: () => place(o.t),
          onComplete: () => { if (img.scene) img.destroy(); if (done) done(); } });
      }

      /**
       * Full screen only, after the peel (Madden's "zoom light show"): two quick cut-aways, each a slow push in with a soft light running across:
       * the start of the owner's wallet, then "#1 of 1", the card number, held a little longer as the finale; then the card settles back.
       * Off when the phone asks for less motion.
       */
      // each shot: where to look, and the part of the printed panel its light runs across (kept inside the panel: Madden)
      const SHOTS = [{ x: 235, y: 905, z: 3.1, sweep: [164, 492] }, { x: 596, y: 934, z: 3.6, sweep: [510, 668] }];
      const PANEL_Y = 921.5, PANEL_H = 59;   // the printed panel's middle and inside height (892 to 950), the light reaching both edges (Madden)
      const SHOT_MS = 650, LAST_MS = 1000, BACK_MS = 450;
      function showcase(done) {
        done = done || (() => {});
        if (!motion() || !fullScreen() || !scene.tweens || !card.scene) { done(); return; }
        const base = { x: card.x, y: card.y, w: card.displayWidth, h: card.displayHeight }, H = ART * base.h / base.w;
        const shots = SHOTS;
        const frame = (fx, fy, z) => { const w = base.w * z, h = base.h * z; card.setDisplaySize(w, h).setPosition(base.x - (fx / ART - 0.5) * w, base.y - (fy / H - 0.5) * h); };
        const sk = 'peel-sweep';
        if (!scene.textures.exists(sk) && scene.textures.createCanvas) {
          const tx = scene.textures.createCanvas(sk, 64, 4), ctx = tx.getContext(), g = ctx.createLinearGradient(0, 0, 64, 0);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,250,235,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 4); tx.refresh();
        }
        const glow = scene.textures.exists(sk) ? scene.add.image(0, 0, sk).setBlendMode('ADD').setDepth(depth + 0.3).setAlpha(0) : null;
        if (glow) api.objects.push(glow);
        const finish = () => {
          if (glow && glow.scene) glow.destroy();
          if (!card.scene) { done(); return; }
          const from = { x: card.x, y: card.y, w: card.displayWidth, h: card.displayHeight }, o = { t: 0 };
          scene.tweens.add({
            targets: o,
            t: 1,
            duration: BACK_MS,
            ease: 'Cubic.easeInOut',
            onUpdate: () => {
              if (card.scene)
                card
                  .setDisplaySize(from.w + (base.w - from.w) * o.t, from.h + (base.h - from.h) * o.t)
                  .setPosition(from.x + (base.x - from.x) * o.t, from.y + (base.y - from.y) * o.t);
            },
            onComplete: () => {
              if (card.scene) card.setDisplaySize(base.w, base.h).setPosition(base.x, base.y);
              done();
            },
          });
        };
        const shot = n => {
          if (n >= shots.length || !card.scene) { finish(); return; }
          const sh = shots[n], o = { t: 0 }, last = n === shots.length - 1;
          scene.tweens.add({ targets: o, t: 1, duration: last ? LAST_MS : SHOT_MS, ease: 'Sine.easeOut',
            onUpdate: () => {
              if (!card.scene) return;
              frame(sh.x + 14 * o.t, sh.y, sh.z * (1 + 0.07 * o.t));   // a hard cut in, then a slow push and drift
              if (glow) {   // the whole height of the panel, starting and ending inside it
                const gw = 44, [x0, x1] = sh.sweep, p = toWorld(x0 + gw / 2 + (x1 - x0 - gw) * o.t, PANEL_Y);
                glow.setPosition(p.x, p.y).setDisplaySize(gw / ART * card.displayWidth, PANEL_H / ART * card.displayWidth).setAlpha((last ? 0.7 : 0.5) * Math.sin(Math.PI * o.t));
              }
            },
            onComplete: () => shot(n + 1) });
        };
        shot(0);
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
          if (scene.tweens)
            scene.tweens.add({
              targets: o,
              r: to,
              duration: to ? GB.CardPeel.RELEASE.off : GB.CardPeel.RELEASE.back,
              ease: to ? 'Quad.easeOut' : 'Back.easeOut',
              onUpdate: () => {
                reveal = o.r;
                paint();
              },
              onComplete: () => finish(to),
            });
          else finish(to);
        },
        /** The card goes back to the collection: the strip blows back in from the right and presses down, then done(). */
        reattach(done) {
          done = done || (() => {});
          if (!motion()) { done(); return; }
          blow(-1, done);
        },
        /** The close-up of the owner's wallet and "#1 of 1" after the peel (full screen only). */
        showcase,
        /** Back to the unpeeled card (after reattach). */
        reset() { done = false; reveal = 0; },
        /** Keeps the printed panel on the card while the viewer moves or resizes it. */
        follow() { paint(); },
        destroy() { gone = true; if (scene.events && scene.events.off) scene.events.off('update', tick); api.objects.forEach(o => { if (o && o.scene) o.destroy(); }); api.objects.length = 0; },
      };
      if (scene.textures.exists(key)) build();   // loaded on first use, so players without the card never fetch it
      else if (scene.textures.exists(baseKey)) { stamp(); build(); }
      else if (scene.load && scene.load.image) { scene.load.image(baseKey, kind.underImage); scene.load.once('complete', () => { stamp(); build(); }); scene.load.start(); }
      return api;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
