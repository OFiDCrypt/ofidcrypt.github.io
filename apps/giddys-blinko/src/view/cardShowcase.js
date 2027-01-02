/**
 * CARD SHOWCASE: what happens on the end-of-game screen when cards were collected.
 *   1. The results hold for a few seconds with the cards shown small under the balls and coins.
 *   2. The panel's edge glows; the headings slide out to the left, the rows
 *      and rules rise with it and merge into that edge, while the first card grows to the middle of the space.
 *   3. The card flips over to show its face and its rarity label.
 *   4. Every different card in turn zooms in toward the camera and slams down onto the pile (a shake, a ring, its own rarity label).
 *      They keep the card list's order (on purpose), and each stays the star for its rarity's hold (CONFIG.card.rarities) before the next
 *      rises (Madden, Dec 29: a combo cut a rare card's moment short, with 0.9 s for every card; "extend the times instead in place").
 *   5. Swipe left or right to browse the cards; tap to go back to the results (balls and coins, with the small cards underneath).
 * The scene starts it from showResult() and passes what to do when it is done. Sizes and timing: CONFIG.showcase.
 */
(function (GB) {
  'use strict';

  class CardShowcase {
    constructor(scene) {
      this.scene = scene;
      this.active = false;
      this.waiting = false;
      this.pile = [];       // the small pile of card backs in the lower right; it outlives the showcase, so it stays while the results come back
      this.reset();
    }

    reset() {
      this.objs = [];       // everything the showcase drew, so cancel() can remove it
      this.timers = [];
      this.cards = [];      // the pile: { image, entry, tilt }
      this.index = 0;       // the card on top
      this.busy = true;     // true while an animation owns the screen (taps and swipes are ignored)
      this.tag = this.info = this.aura = null;
      this.down = null;
      this.trayOut = false; this.trayBase = null; this.strip = null;
    }

    /** What was collected, as [{ kind, count, isNew }] in the order of CONFIG.card.kinds (one entry per different card). `owned` is the collection
     *  { cardId: count } from before the round: a card not in it is new. */
    static entries(ids, owned = {}) {
      return GB.CONFIG.card.kinds
        .concat(GB.CONFIG.card.walletKinds || [])
        .map(kind => ({
          kind,
          count: ids.filter(id => id === kind.id).length,
          isNew: !!(GB.testNewOn && GB.testNewOn()) || !(owned[kind.id] > 0),
        }))
        .filter(e => e.count > 0);
    }

    /** How long a card's moment lasts (its label, glow, sparkles and fanfare) before the next card rises: its rarity's hold, never under 0.9 s. */
    static holdFor(entry) {
      const st = GB.CONFIG.card.rarity && GB.CONFIG.card.rarity[entry.kind.rarity];
      return Math.max(900, (st && st.hold) || 0);
    }

    get cx() { return GB.CONFIG.width / 2; }
    get cy() { return GB.View.centerY() - 14; }

    add(obj) { this.objs.push(obj); return obj; }
    later(ms, fn) { const t = this.scene.time.delayedCall(ms, fn); this.timers.push(t); return t; }
    motion() { return GB.Motion.on(this.scene); }
    tween(config) { return this.scene.tweens.add(config); }

    /** Begin: `entries` from CardShowcase.entries, `done` runs when the player taps to go back to the results. */
    start(entries, done) {
      this.cancel();
      this.entries = entries; this.done = done; this.active = true;
      const banner = this.scene.banner;
      if (!entries.length || !banner.thumbs.length || !this.scene.time || !this.scene.time.delayedCall) { this.active = false; return; }
      this.waiting = true;   // a tap during the hold skips the wait
      this.holdTimer = this.later(GB.CONFIG.showcase.holdMs, () => this.intro());
    }

    /** Stop and remove everything (leaving the end screen early). */
    cancel(keepPile = false) {
      this.timers.forEach(t => t.remove && t.remove(false));
      this.objs.forEach(o => { if (o.scene) { this.scene.tweens.killTweensOf(o); o.destroy(); } });
      if (!keepPile) this.clearPile();
      this.active = false;
      this.reset();
    }

    clearPile() {
      (this.pile || []).forEach(o => { if (o.scene) { this.scene.tweens.killTweensOf(o); o.destroy(); } });
      this.pile = [];
    }

    // ---- 2 and 3: the line, the first card grows, the flip --------------------------------------------------------------------------

    intro() {
      if (!this.waiting) return;
      this.waiting = false;
      const scene = this.scene, banner = scene.banner, cfg = GB.CONFIG.showcase, { width } = GB.CONFIG, first = this.entries[0];
      this.busy = true;
      GB.Effects.ensureGlow(scene);
      const shade = this.add(GB.ui.coverRect(scene, 0x000000, 0).setDepth(11));
      this.tween({ targets: shade, alpha: 0.55, duration: 900 });

      // First the panel's edge lights up with a soft glow (it stays until the panel fades away). The rules inside it do not glow.
      const fr = banner.frame, rules = banner.extra.filter(o => o.type === 'Rectangle' && o.height <= 3 && !banner.cardParts.includes(o));
      const border = this.add(scene.add.graphics().setDepth(4.5).setBlendMode('ADD').setAlpha(0));
      border.lineStyle(10, fr.accent, 0.35).strokeRoundedRect(fr.x, fr.y, fr.w, fr.h, 28);
      border.lineStyle(4, fr.accent, 0.9).strokeRoundedRect(fr.x, fr.y, fr.w, fr.h, 28);
      const glows = [];   // only the panel's edge glows; the thin rules inside it stay plain
      this.tween({ targets: [border, ...glows], alpha: 1, duration: 320, ease: 'Sine.easeOut' });
      this.later(380, () => this.sweep(fr, rules, glows, border, first));
    }

    /** Step 2 proper: headings slide out left, rules and rows rise into the top edge, the first card grows. */
    sweep(fr, rules, glows, border, first) {
      const scene = this.scene, banner = scene.banner, cfg = GB.CONFIG.showcase;

      // The COINS / CARDS headings (and the card points at the right) slide out of the panel, fading.
      banner.headings.forEach(h => this.tween({ targets: h, x: h.x - 110, alpha: 0, duration: 420, ease: 'Quad.easeIn' }));
      banner.cardParts.filter(o => o.type === 'Rectangle' || (o.type === 'Text' && o.originX === 1)).forEach(o => this.tween({ targets: o, alpha: 0, duration: 380 }));

      // Everything above the CARDS line (the title, the rows, the rules) rises and merges into the top edge. Everything below it (the bottom line, the total
      // and the rest) drops and merges into the bottom edge, so the cards are left clear in the middle. The edge flares as they arrive.
      // How fast they go depends on the panel's height: in a short panel the growing card reaches them sooner, so they must be quicker (see pace()).
      const lineY = banner.cardsLineY, bottom = fr.y + fr.h - 2, top = fr.y + 2;
      const thumb = banner.thumbs.find(t => t.kind === first.kind.id) || banner.thumbs[0];
      const loose = banner.extra.filter(o => !banner.cardParts.includes(o) && !banner.headings.includes(o)).concat([banner.text, banner.countdown]);
      const down = loose.filter(o => o.y > lineY), up = loose.filter(o => o.y <= lineY);
      const k = this.pace(fr.h);
      up.forEach(o => this.tween({ targets: o, y: top, duration: 760 * k, delay: 180 * k, ease: 'Quad.easeIn' }));
      down.forEach(o => this.tween({ targets: o, y: bottom, duration: 760 * k, delay: 120 * k, ease: 'Quad.easeIn' }));
      loose.forEach(o => this.tween({ targets: o, alpha: 0, duration: 520 * k, delay: 300 * k, ease: 'Quad.easeIn' }));
      glows.forEach((g, i) => this.tween({ targets: g, alpha: 0, y: rules[i].y > lineY ? bottom : top, duration: 760 * k, delay: 150 * k, ease: 'Quad.easeIn' }));
      this.tween({ targets: border, alpha: 0.55, yoyo: true, duration: 150, delay: 640 });   // the edge flares as the rows arrive; done before the panel fades

      // Suspense: every card, the first too, is drawn up out of its cut-out in the tray and slammed down in its turn (next). The panel fades away behind them,
      // the tray and the cards still in it staying until each has left.
      if (GB.cardSuspense()) {
        const stay = banner.thumbParts;
        banner.thumbs.forEach(t => { if (t.count) this.tween({ targets: t.count, alpha: 0, duration: 260 }); });   // the numbers are on show under the big card, so they leave the tray
        this.later(420, () => {
          scene.tweens.killTweensOf(border);
          this.tween({ targets: [banner.panel, border, ...banner.cardParts.filter(o => !stay.includes(o))], alpha: 0, duration: 400 });
        });
        // The tray, with the cards still in it, rises to the top third of the screen, under the score bar (in front of the dimmed picture), so the cards come out of it and forward.
        if (banner.tray) {
          const dx = this.cx - banner.tray.x, dy = this.trayY() - banner.tray.y;   // under the score bar, about where "Tap the sky to drop a ball" sits
          stay.forEach(o => { o.setDepth(12 + (o === banner.tray ? 0 : 0.1)); this.tween({ targets: o, x: o.x + dx, y: o.y + dy, duration: 560, delay: 120, ease: 'Cubic.easeInOut' }); });
          banner.thumbs.forEach(t => { t.x += dx; t.y += dy; });
        }
        this.later(760, () => this.next(0));
        return;
      }

      // The first card's small picture grows into the middle of the space.
      const faceUp = GB.cardSuspense() && !thumb.held;   // a common card already face up on the results (suspense): it grows face up, with no flip
      const card = this.add(scene.add.image(thumb.x, thumb.y, faceUp ? this.key(first.kind.slot) : GB.cardBackKey(scene, first.kind)).setDepth(14));
      card.setDisplaySize(thumb.w, thumb.h);
      thumb.image.setVisible(false); if (thumb.edge) thumb.edge.setVisible(false);
      const show = this.show = faceUp ? null : GB.backShow(scene, card);   // a sheen sweeps over the back as it grows, with sparkles; it turns over after
      const sx = card.scaleX, sy = card.scaleY, tx = cfg.cardW / card.width, ty = cfg.cardH / card.height;   // after attach: it may have swapped in a taller picture, which changes the scale that gives the same size
      if (show && this.motion()) show.play({ mode: 'glint', ms: 950 });
      const grow = { t: 0 };
      this.tween({ targets: grow, t: 1, duration: 950, ease: 'Quad.easeInOut',
        onUpdate: () => card.setPosition(thumb.x + (this.cx - thumb.x) * grow.t, thumb.y + (this.cy - thumb.y) * grow.t).setScale(sx + (tx - sx) * grow.t, sy + (ty - sy) * grow.t),
        onComplete: () => {
          scene.tweens.killTweensOf(border);
          const stay = GB.cardSuspense() ? [thumb.image, banner.tray, ...banner.thumbs.reduce((l, t) => l.concat(t.image, t.edge || []), [])] : [thumb.image];   // suspense: the foam tray and the cards still in it stay, each is drawn up in its turn
          this.tween({ targets: [banner.panel, border, ...banner.cardParts.filter(o => !stay.includes(o))], alpha: 0, duration: 400 });
          this.later(250, () =>
            this.slamNew(first, () =>
              this.later(first.isNew ? (this.useStrip() ? 120 : 350) : 0, () =>
                faceUp ? this.begin(card, first) : this.flip(card, first, () => this.begin(card, first))
              )
            )
          );
        } });
    }

    /**
     * How fast the rising and dropping lines go (1 = the normal pace, smaller = quicker), from the panel's height. A tall panel (many rows, about 390 high)
     * has plenty of room, so the lines keep the normal pace and stay clear of the growing card. A short one (cards only, about 270) has the card reach the lines
     * sooner, so they go quicker, up to 2.5 times as fast, and are away before the card gets to them.
     */
    pace(frameH) {
      const cfg = GB.CONFIG.showcase;
      return GB.clamp((frameH - cfg.paceShort) / (cfg.paceTall - cfg.paceShort), cfg.paceMin, 1);
    }

    /**
     * Where the tray (its middle) rests while the cards come out of it: exactly halfway between the score bar above it (the points line) and the three dots
     * above the big card, so the space over it and under it is the same.
     */
    trayY() {
      const hud = this.scene.hud, above = hud && hud.points ? hud.points.y + hud.points.height : GB.View.top() + 62;
      const below = this.cy - GB.CONFIG.showcase.cardH / 2 - 14 - 4;   // the top of the dots
      return (above + below) / 2;
    }

    key(slot) { return GB.texKey(this.scene.theme, slot); }

    /**
     * "NEW CARD!" slams in from the camera in the space above the card (before the reveal), with a shake. `done` runs once it has landed.
     * Does nothing for a card the player already had.
     */
    slamNew(entry, done) {
      if (this.newText) { this.scene.tweens.killTweensOf(this.newText); this.newText.destroy(); this.newText = null; }
      if (!entry.isNew) { if (done) done(); return; }
      if (GB.cardSuspense() && !this.trayOut) { this.flipTray(true, () => this.slamNewText(entry, done)); return; }   // the tray turns out of the way first
      this.slamNewText(entry, done);
    }

    useStrip() { return GB.cardSuspense() && !!GB.CONFIG.showcase.newCardStrip && !!GB.NewCardStrip; }

    /** NEW CARD! on letter tiles in a foam strip where the tray was (the tray is turned out): it turns in and the tiles turn over left to right. */
    playStrip(done) {
      if (this.strip) this.strip.destroy();
      this.strip = new GB.NewCardStrip(this.scene, this.cx, this.trayY(), { motion: this.motion() });
      this.add(this.strip.root);
      this.strip.play(done);
    }

    /** The strip's tiles turn back and the strip turns out (then `then`), so the tray can turn back in the same place. */
    leaveStrip(then) {
      const strip = this.strip;
      this.strip = null;
      if (strip) strip.leave(then); else if (then) then();
    }

    slamNewText(entry, done) {
      if (this.useStrip()) { this.playStrip(done); return; }
      const scene = this.scene, y = this.cy - GB.CONFIG.showcase.cardH / 2 - 44;
      const t = (this.newText = this.add(
        GB.ui
          .text(scene, this.cx, y, 'NEW CARD!', {
            fontSize: '34px',
            fontStyle: 'bold',
            color: '#ffe36a',
            stroke: '#7a1d00',
            strokeThickness: 6,
          })
          .setOrigin(0.5)
          .setDepth(31)
      ));
      if (t.setShadow) t.setShadow(0, 0, '#ff9a1f', 12, false, true);
      t.setScale(4).setAlpha(0);
      this.tween({ targets: t, alpha: 1, scale: 1.15, duration: 300, ease: 'Quad.easeIn', onComplete: () => {   // rush in from the camera, then slam down
        if (this.motion()) scene.cameras.main.shake(150, 0.005);
        this.tween({ targets: t, scale: 1, duration: 140, ease: 'Bounce.easeOut', onComplete: () => { if (done) done(); } });
      } });
    }

    /** Turn the card over in 3D (GB.CardTilt.turnOver), with a small overshoot. Without WebGL: edge-on, swap to the face, open again. */
    flip(card, entry, then) {
      const scene = this.scene;
      if (scene.sfx) scene.sfx.flip();
      const half = () => {
        if (this.show) { if (this.motion()) this.show.turn(); this.show.release(); this.show = null; }   // gold sparkles as it turns; the back's canvas is thrown away
        card.setTexture(this.key(entry.kind.slot));
        card.setDisplaySize(GB.CONFIG.showcase.cardW, GB.CONFIG.showcase.cardH);
      };
      const tilt = GB.CardTilt ? GB.CardTilt.attach(scene, card) : null;
      if (tilt) { tilt.turnOver({ ms: 580, half, done: then, settle: 0.2 }); return; }
      this.tween({ targets: card, scaleX: 0, duration: 200, ease: 'Sine.easeIn', onComplete: () => {
        half();
        const to = card.scaleX; card.scaleX = 0;
        this.tween({ targets: card, scaleX: to * 1.06, duration: 260, ease: 'Sine.easeOut', onComplete: () => this.tween({ targets: card, scaleX: to, duration: 120, onComplete: then }) });
      } });
    }

    begin(card, first) {
      this.cards = [{ image: card, entry: first, tilt: 0 }];
      this.index = 0;
      this.reveal(first, { keepNew: true });
      this.later(CardShowcase.holdFor(first), () => this.next(1));
    }

    // ---- 4: each different card zooms in and slams down ----------------------------------------------------------------------

    next(i) {
      if (i >= this.entries.length) { this.ready(); return; }
      this.leaveStrip(() => {
        if (this.trayOut) this.flipTray(false, () => this.nextCard(i));   // the tray turns back in, in exactly the same place, before the next card comes out of it
        else this.nextCard(i);
      });
    }

    /**
     * Turn the foam tray (and the cards still in it) edge-on and out of sight, or back in, about its own middle. It is turned out while "NEW CARD!" is
     * on the screen so the two do not collide, and it comes back in the same place. `then` runs when it has turned.
     */
    flipTray(out, then) {
      const banner = this.scene.banner, tray = banner && banner.tray;
      if (!tray || !tray.scene || !GB.cardSuspense()) { this.trayOut = false; if (then) then(); return; }
      const parts = banner.thumbParts.filter(o => o.scene);
      if (!this.trayBase) this.trayBase = new Map(parts.map(o => [o, { sx: o.scaleX, x: o.x }]));
      const mid = this.trayBase.get(tray).x;
      this.trayOut = out;
      if (!this.motion()) { parts.forEach(o => { const b = this.trayBase.get(o); if (b) o.setScale(out ? 0 : b.sx, o.scaleY).setX(b.x); }); if (then) then(); return; }
      const clock = { p: out ? 1 : 0 };
      this.tween({ targets: clock, p: out ? 0 : 1, duration: 190, ease: 'Sine.easeInOut',
        onUpdate: () => parts.forEach(o => { const b = this.trayBase.get(o); if (b && o.scene) o.setScale(b.sx * clock.p, o.scaleY).setX(mid + (b.x - mid) * clock.p); }),
        onComplete: () => { if (!out) this.trayBase = null; if (then) then(); } });
    }

    nextCard(i) {
      const scene = this.scene,
        cfg = GB.CONFIG.showcase,
        entry = this.entries[i],
        suspense = GB.cardSuspense();
      const tilt = suspense && i === 0 ? 0 : (i % 2 ? 1 : -1) * (cfg.tilt - 1 + i);
      const held = suspense && GB.cardHeld(entry.kind);
      if (this.tag) this.tween({ targets: [this.tag, this.info, this.aura, this.newText].filter(Boolean), alpha: 0, duration: 160 });
      // Suspense: the card is drawn up out of its cut-out in the tray (face down if it was held, face up if it was a common); otherwise it rushes in from the camera.
      const thumb = suspense && scene.banner ? scene.banner.thumbs.find(t => t.kind === entry.kind.id) : null;
      const img = this.add(
        scene.add
          .image(
            thumb ? thumb.x : this.cx,
            thumb ? thumb.y : this.cy - 70,
            suspense && held ? GB.cardBackKey(scene, entry.kind) : this.key(entry.kind.slot)
          )
          .setDepth(14 + i)
          .setAlpha(thumb ? 1 : 0)
      ); // suspense: an uncommon or rare card is turned over before it lands
      img.setDisplaySize(cfg.cardW, cfg.cardH);
      let base = img.scaleX,
        baseY = img.scaleY;
      if (thumb) {
        img.setScale(thumb.w / img.width, thumb.h / img.height).setAngle(0);
        thumb.image.setVisible(false);
        if (thumb.edge) thumb.edge.setVisible(false);
      } else img.setScale(base * 2.5, baseY * 2.5).setAngle(-tilt * 3);
      const slam = () => {
        // the card drops onto the pile, the ring, the label
        this.tween({
          targets: img,
          scaleX: base * 0.94,
          scaleY: baseY * 0.94,
          y: this.cy,
          angle: tilt,
          duration: 260,
          ease: 'Quad.easeIn',
          onComplete: () => {
            this.cards.push({ image: img, entry, tilt });
            this.index = this.cards.length - 1;
            if (this.motion()) scene.cameras.main.shake(170, 0.006);
            this.ring(entry.kind);
            this.tween({
              targets: img,
              scaleX: base * 1.03,
              scaleY: baseY * 1.03,
              duration: 70,
              yoyo: true,
              onComplete: () => img.setScale(base, baseY),
            });
            this.later(260, () =>
              this.slamNew(entry, () => {
                this.reveal(entry, { keepNew: true });
                this.later(CardShowcase.holdFor(entry), () => this.next(i + 1));
              })
            );
          },
        });
      };
      // Rise toward the camera and hover for a beat (a common is already face up; an uncommon or rare hangs there in its gold-and-pearl edge, glowing, trembling, before it turns), then slam down.
      const rise = thumb ? { duration: held ? 760 : 560, ease: 'Cubic.easeOut' } : { duration: 420, ease: 'Quad.easeOut' };
      // Out of the tray at the top: the card hangs a little smaller and lower than a card rushing in from the camera, so the tray above it stays in view.
      const hs = thumb ? 1.5 : 1.7,
        hy = thumb ? this.cy + 34 : this.cy - 20;
      this.hover = { s: hs, y: hy };
      this.tween({
        targets: img,
        alpha: 1,
        x: this.cx,
        scaleX: base * hs,
        scaleY: baseY * hs,
        y: hy,
        angle: -tilt * 1.5,
        ...rise,
        onComplete: () => {
          if (!suspense || !held) {
            slam();
            return;
          }
          this.turnOnPile(img, entry, () => {
            base = cfg.cardW / img.width;
            baseY = cfg.cardH / img.height;
            img.setScale(base * hs, baseY * hs);
            slam();
          });
        },
      });
    }

    /**
     * Suspense: turn a card that is hovering face down. A common turns straight away; an uncommon or rare first hangs there with a pulsing glow and a
     * tremble (UNCOMMON 650 ms, RARE 1100 ms), then turns. `done` runs once the face is showing.
     */
    turnOnPile(img, entry, done, onTurn) {
      const scene = this.scene, rarity = entry.kind.rarity, st = GB.CONFIG.card.rarity[rarity], wait = GB.CONFIG.showcase.suspenseMs[rarity] || 0;
      const turn = () => {
        if (onTurn) onTurn();
        if (scene.sfx) scene.sfx.flip();
        const swap = () => { img.setTexture(this.key(entry.kind.slot)); };
        if (!this.motion()) { swap(); done(); return; }
        const sx = img.scaleX;
        this.tween({ targets: img, scaleX: 0, duration: 150, ease: 'Sine.easeIn', onComplete: () => {
          swap(); img.setDisplaySize(GB.CONFIG.showcase.cardW * this.hover.s, GB.CONFIG.showcase.cardH * this.hover.s);
          const to = img.scaleX; img.scaleX = 0;
          this.tween({ targets: img, scaleX: to, duration: 190, ease: 'Sine.easeOut', onComplete: done });
        } });
      };
      if (!wait) { turn(); return; }
      GB.Effects.ensureGlow(scene);
      const glow = this.add(scene.add.image(this.cx, this.hover.y, 'fx/glow').setDepth(img.depth - 0.5).setBlendMode('ADD').setScale(GB.CONFIG.showcase.cardW * 3 / 128).setAlpha(0));
      glow.setTint(st.aura === 'rainbow' ? 0xffd23a : (st.aura || 0xf5c542));
      this.tween({ targets: glow, alpha: 0.8, duration: wait * 0.45, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
      if (this.motion()) this.tween({ targets: img, x: img.x + 3, duration: 55, yoyo: true, repeat: Math.round(wait / 110), ease: 'Sine.easeInOut', onComplete: () => { img.x = this.cx; } });
      if (scene.sfx && scene.sfx.rattle) scene.sfx.rattle(wait / 1000);
      this.later(wait, () => { this.tween({ targets: glow, alpha: 0, duration: 160, onComplete: () => glow.destroy() }); turn(); });
    }

    ring(kind) {
      const st = GB.CONFIG.card.rarity[kind.rarity], ring = this.add(this.scene.add.circle(this.cx, this.cy, 24).setStrokeStyle(5, GB.ui.hex(st.color), 1).setDepth(13));
      ring.setFillStyle(0x000000, 0);
      this.tween({ targets: ring, scale: 9, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    }

    /** The rarity label and the name under the card (equal gaps), plus that rarity's glow, sparkles and fanfare. */
    reveal(entry, { keepNew = false } = {}) {
      const scene = this.scene, cfg = GB.CONFIG.showcase, kind = entry.kind, st = GB.CONFIG.card.rarity[kind.rarity], gap = cfg.gap;
      [this.tag, this.info, this.aura].forEach(o => { if (o) { scene.tweens.killTweensOf(o); o.destroy(); } });
      if (!keepNew) {   // browsing to a card: its NEW CARD! label is shown without the slam (or removed for a card the player already had)
        if (this.newText) { scene.tweens.killTweensOf(this.newText); this.newText.destroy(); this.newText = null; }
        if (entry.isNew) {
          this.newText = this.add(
            GB.ui
              .text(scene, this.cx, this.cy - cfg.cardH / 2 - 44, 'NEW CARD!', {
                fontSize: '34px',
                fontStyle: 'bold',
                color: '#ffe36a',
                stroke: '#7a1d00',
                strokeThickness: 6,
              })
              .setOrigin(0.5)
              .setDepth(31)
          );
          if (this.newText.setShadow) this.newText.setShadow(0, 0, '#ff9a1f', 12, false, true);
          this.newText.setScale(0.6); this.tween({ targets: this.newText, scale: 1, duration: 240, ease: 'Back.easeOut' });
        }
      }
      const top = this.cy + cfg.cardH / 2 + gap;
      this.tag = this.add(
        GB.ui
          .text(scene, this.cx, top, kind.wallet ? '\u2605 ORIGINAL! \u2605' : st.tag, {
            fontSize: Math.round(st.tagSize * 1.3) + 'px',
            fontStyle: 'bold',
            color: st.color,
            stroke: st.stroke,
            strokeThickness: 4,
          })
          .setOrigin(0.5, 0)
          .setDepth(30)
      );
      this.info = this.add(
        GB.ui
          .text(
            scene,
            this.cx,
            top + this.tag.height + gap,
            `${kind.name}${entry.count > 1 ? `  x${entry.count}` : ''}\n${kind.wallet ? 'An Original' : `+${kind.points}`}`,
            { fontSize: '15px', fontStyle: 'bold', color: '#ffe9a8', align: 'center', stroke: '#000000', strokeThickness: 3 }
          )
          .setOrigin(0.5, 0)
          .setDepth(30)
      );
      this.tag.setScale(0.4); this.tween({ targets: this.tag, scale: 1, duration: 280, ease: 'Back.easeOut' });
      if (this.help) { this.help.parts.forEach(o => o.destroy()); this.help = null; }
      if (kind.wallet && GB.originalHelp) {   // the ? that explains a test Original; its tap isn't also taken as "back to the results"
        this.help = GB.originalHelp(scene, kind, this.cx + this.info.width / 2 + 20, this.info.y + this.info.height * 0.72, { size: 22, onTap: () => { this.skipTap = true; this.down = null; } });
        if (this.help) this.help.parts.forEach(o => { o.setDepth(31); this.add(o); });
      }
      if (st.aura !== null) {
        this.aura = this.add(scene.add.image(this.cx, this.cy, 'fx/glow').setDepth(10.5).setBlendMode('ADD').setScale(cfg.cardW * 2.6 / 128).setAlpha(st.auraAlpha));
        this.aura.setTint(st.aura === 'rainbow' ? GB.Effects.hue(0) : st.aura);
        this.tween({ targets: this.aura, alpha: st.auraAlpha * 0.55, scale: this.aura.scale * 1.15, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        if (st.aura === 'rainbow') {
          const h = { t: 0 };
          this.tween({
            targets: h,
            t: 40,
            duration: 12000,
            onUpdate: () => this.aura && this.aura.scene && this.aura.setTint(GB.Effects.hue(h.t * 0.15)),
          });
        }
      }
      if (this.motion()) {
        if (st.sparkles) GB.Effects.sparkle(scene, this.cx, this.cy, { count: st.sparkles, radius: 190, duration: 700, color: st.sparkleColor });
        if (st.confetti) GB.Effects.confetti(scene, { count: st.confetti, duration: 2000 });
      }
      if (scene.sfx && scene.sfx.cardFlare) scene.sfx.cardFlare(kind.rarity, entry.isNew && keepNew);   // applause for a new card, on its first reveal only (not each time you swipe back to it)
    }

    // ---- 5: swipe to browse, tap to continue -------------------------------------------------------------------------------

    ready() {
      const scene = this.scene, n = this.entries.length;
      this.leaveStrip(() => { if (this.trayOut) this.flipTray(false); });   // the strip turns out, then the (empty) tray turns back in
      this.busy = false;
      const h = GB.View.top() + 0;
      this.hint = this.add(
        GB.ui
          .text(scene, this.cx, GB.CONFIG.height - 26, n > 1 ? 'Swipe to browse  \u00b7  Tap to continue' : 'Tap to continue', {
            fontSize: '14px',
            color: '#e9e2ff',
            stroke: '#000000',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(30)
          .setAlpha(0)
      );
      this.tween({ targets: this.hint, alpha: 1, duration: 400 });
      // Its own countdown: with no tap the cards move on to the results by themselves.
      const secs = GB.CONFIG.showcase.autoContinueSeconds;
      this.leftAt = scene.time.now + secs * 1000;
      this.count = this.add(GB.ui.text(scene, this.cx, GB.CONFIG.height - 8, '', { fontSize: '13px', color: '#cfc4f0', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(30));
      this.hint.setY(GB.CONFIG.height - 38);
      if (n > 1) {
        this.dots = this.entries.map((_, i) => this.add(scene.add.circle(this.cx + (i - (n - 1) / 2) * 14, this.cy - GB.CONFIG.showcase.cardH / 2 - 14, 4, 0xffffff, 0.35).setDepth(30)));
        this.markDot();
        this.dots.forEach(d => d.setAlpha(0));   // they fade in, now that the cards are large on screen (and out again as the cards leave)
        this.tween({ targets: this.dots, alpha: 1, duration: 500, ease: 'Sine.easeOut' });
      }
    }

    /** Called every frame by the scene while the cards are open: counts down to the automatic continue. */
    tick(now) {
      if (!this.count || !this.count.scene || this.leftAt === undefined || this.busy) return;
      const left = Math.ceil((this.leftAt - now) / 1000);
      if (left <= 0) { this.leftAt = undefined; this.finish(); return; }
      this.count.setText(`Continuing in ${left}s`);
    }

    markDot() { if (this.dots) this.dots.forEach((d, i) => d.setFillStyle(i === this.index ? 0xf5c542 : 0xffffff, i === this.index ? 1 : 0.35)); }

    /** Pointer down / up on the end screen while the showcase is open: a swipe browses, a tap goes back to the results. */
    pointerDown(pointer) { if (this.skipTap) { this.skipTap = false; this.down = null; return; } this.down = { x: pointer.x, y: pointer.y }; }

    pointerUp(pointer) {
      if (this.waiting && this.down) { this.down = null; if (this.holdTimer) this.holdTimer.remove(false); this.intro(); return; }
      if (!this.down || this.busy) { this.down = null; return; }
      const dx = (pointer.x - this.down.x) / (this.scene.res || 1); this.down = null;
      if (Math.abs(dx) > 35) this.browse(dx < 0 ? 1 : -1);
      else if (Math.abs(dx) < 15) this.finish();
    }

    /** Slide to the next (dir 1) or previous (dir -1) card: the top one leaves one side, the other arrives from the other. */
    browse(dir) {
      const n = this.cards.length;
      if (n < 2) return;
      const scene = this.scene, cfg = GB.CONFIG.showcase, from = this.cards[this.index], to = this.cards[(this.index + dir + n) % n];
      this.busy = true;
      this.leftAt = this.scene.time.now + GB.CONFIG.showcase.autoContinueSeconds * 1000;   // browsing restarts the countdown
      this.cards.forEach(c => { if (c !== from && c !== to) c.image.setAlpha(0); });
      if (this.tag) this.tween({ targets: [this.tag, this.info, this.aura, this.newText].filter(Boolean), alpha: 0, duration: 120 });
      const out = -dir * 260, rest = to.image.scaleX, restY = to.image.scaleY;
      this.tween({ targets: from.image, x: this.cx + out, angle: -dir * 14, alpha: 0, duration: 260, ease: 'Quad.easeIn' });
      to.image.setPosition(this.cx - out, this.cy).setAngle(dir * 14).setScale(rest, restY).setAlpha(0).setDepth(25);
      this.tween({ targets: to.image, x: this.cx, angle: 0, alpha: 1, duration: 300, delay: 80, ease: 'Quad.easeOut', onComplete: () => {
        this.index = this.cards.indexOf(to);
        this.markDot();
        this.reveal(to.entry);
        this.busy = false;
        from.image.setDepth(14).setAngle(from.tilt);
      } });
    }

    /**
     * Tap (or the countdown): the labels fade, then each card in turn pulses towards the camera in a burst of sparkles and pushes off with
     * acceleration into the distance, shrinking onto a small pile in the lower right (CONFIG.showcase.pile). The results come back with the pile
     * still there; it pushes off to the right when they go back to the menu (pileExit). With motion off the cards just fade onto the pile.
     */
    finish() {
      if (this.busy) return;
      this.busy = true;
      const scene = this.scene, cfg = GB.CONFIG.showcase.pile, flying = this.cards.slice().sort((a, b) => (b === this.cards[this.index]) - (a === this.cards[this.index]));
      const keep = new Set(flying.map(c => c.image));
      this.objs.filter(o => o.scene && !keep.has(o)).forEach(o => this.tween({ targets: o, alpha: 0, duration: 260 }));
      this.leftAt = undefined;
      const end = () => { const done = this.done; this.cancel(true); if (done) done(); };
      if (!flying.length) { end(); return; }
      let landed = 0;
      flying.forEach((c, i) => {
        c.image.setAlpha(1).setDepth(20 - i).setAngle(i === 0 ? 0 : c.tilt);
        const go = () => this.sendToPile(c, () => { landed++; if (landed === flying.length) this.later(this.motion() ? 260 : 0, end); });
        if (i === 0) go(); else this.later(i * cfg.stagger, go);
      });
    }

    /** Where the pile sits: the empty space in the lower right, just under the results panel (kept on screen). */
    pilePos() {
      const cfg = GB.CONFIG.showcase, p = cfg.pile, b = this.scene.banner, bottom = b && b.frame ? b.frame.y + b.frame.h : this.cy + cfg.cardH / 2;
      const w = cfg.cardW * p.scale, h = cfg.cardH * p.scale;
      return { x: GB.CONFIG.width - 16 - w / 2 - 6, y: Math.min(GB.CONFIG.height - 10 - h / 2, bottom + 18 + h / 2 + 10), w, h };
    }

    /** A card back lands on the pile (a little offset and tilt for each one). */
    addToPile(at) {
      const scene = this.scene, n = this.pile.length, k = ((n * 37) % 11) / 11 - 0.5;
      const img = scene.add.image(at.x + k * at.w * 0.3, at.y - Math.min(n, 8) * 2.2, this.key('cardBack')).setDisplaySize(at.w, at.h).setDepth(6 + n).setAngle(k * 14).setAlpha(0);
      this.pile.push(img);
      this.tween({ targets: img, alpha: 1, duration: 90 });
      if (this.motion()) { const sx = img.scaleX, sy = img.scaleY; img.setScale(sx * 1.25, sy * 1.25); this.tween({ targets: img, scaleX: sx, scaleY: sy, duration: 200, ease: 'Back.easeOut' }); }
      return img;
    }

    /** One card: pulse, then accelerate away in perspective (a straight line in perspective space, with a gentle drift to the side) onto the pile. */
    sendToPile(c, then) {
      const scene = this.scene, img = c.image, cfg = GB.CONFIG.showcase.pile, at = this.pilePos();
      const land = () => {
        if (img.scene) img.destroy();
        const copies = Math.min(c.entry.count, 3);
        for (let i = 0; i < copies; i++) this.addToPile(at);
        if (this.motion()) {
          const ring = scene.add.ellipse(at.x, at.y + at.h * 0.2, at.w * 1.2, at.w * 0.45).setStrokeStyle(2, 0xffe08a, 0.9).setFillStyle(0, 0).setDepth(7).setBlendMode('ADD');
          this.add(ring);
          this.tween({ targets: ring, scale: 2.6, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          GB.Effects.sparkle(scene, at.x, at.y, { count: 14, radius: 30, duration: 520, color: 0xffe08a, depth: 8 });
          if (scene.sfx && scene.sfx.slam) scene.sfx.slam(true, 0.7);
        }
        if (then) then();
      };
      if (!this.motion()) { this.tween({ targets: img, alpha: 0, duration: 200, onComplete: land }); return; }
      const x0 = img.x, y0 = img.y, sx0 = img.scaleX, sy0 = img.scaleY, a0 = img.angle, ps = at.w / (GB.CONFIG.showcase.cardW);
      const pulse = 1.14, kk = pulse / ps - 1;
      if (scene.sfx && scene.sfx.swipe) scene.sfx.swipe();
      GB.Effects.sparkle(scene, x0, y0, { count: 26, radius: 120, duration: 600, color: null, depth: 22 });
      this.tween({ targets: img, scaleX: sx0 * pulse, scaleY: sy0 * pulse, angle: 0, duration: cfg.pulseMs, ease: 'Sine.easeOut', onComplete: () => {
        const t = { v: 0 };
        let last = 0;
        this.tween({ targets: t, v: 1, duration: cfg.pushMs, ease: 'Linear', onUpdate: () => {
          const acc = Math.pow(t.v, 2.3), f = 1 / (1 + acc * kk);
          img.setScale(sx0 * pulse * f, sy0 * pulse * f * (1 - 0.1 * acc));
          img.setPosition(x0 + (at.x - x0) * acc + Math.sin(acc * Math.PI) * 26, y0 + (at.y - y0) * acc);
          img.setAngle(8 * Math.sin(acc * Math.PI) - 6 * acc);
          img.setAlpha(1 - Math.max(0, (t.v - 0.86) / 0.14));
          const now = scene.time.now;
          if (now - last > 40 && t.v < 0.95) {
            last = now;
            GB.Effects.sparkle(scene, img.x + (Math.random() - 0.5) * img.displayWidth, img.y + (Math.random() - 0.5) * img.displayHeight, {
              count: 2,
              radius: 14,
              duration: 420,
              color: Math.random() < 0.5 ? 0xffe08a : null,
              depth: 21,
            });
          }
        }, onComplete: land });
      } });
    }

    /** The pile pushes off to the right with acceleration (the results are going back to the menu). Does nothing without a pile or with motion off. */
    pileExit() {
      if (!this.pile.length || !this.motion()) return;
      const cfg = GB.CONFIG.showcase.pile, scene = this.scene, w = GB.CONFIG.width;
      if (scene.sfx && scene.sfx.swipe) scene.sfx.swipe();
      this.pile.slice().reverse().forEach((img, i) => {
        if (!img.scene) return;
        scene.tweens.killTweensOf(img);
        this.tween({ targets: img, x: w + 90, y: img.y - 14, angle: img.angle + 16, scaleX: img.scaleX * 1.12, scaleY: img.scaleY * 1.12, duration: cfg.exitMs, delay: i * 45, ease: 'Quad.easeIn' });
      });
      GB.Effects.sparkle(scene, this.pile[this.pile.length - 1].x, this.pile[this.pile.length - 1].y, { count: 12, radius: 40, duration: 450, color: 0xffe08a, depth: 8 });
    }
  }

  GB.CardShowcase = CardShowcase;
})(globalThis.GBlinko = globalThis.GBlinko || {});
