/**
 * The way out of a round: a slim gold grip at the left end of the sky line, the same size as the sky handle on the right. Press it and slide it along the
 * line, all the way to the right handle: that asks "Leave this round?" (Keep playing / Leave round). Sliding itself never pauses the round; the box is the
 * only pause. Leaving fades back to the home screen; nothing is scored and no result is sent, so the round simply ends unfinished.
 * A plain tap on the grip gives no feedback on the grip and is still an ordinary tap in the sky (a ball drops). It only shows a soft line, "Slide to the right
 * to exit", where "Tap the sky to drop a ball" is, in the same writing. That line is rate limited: at most once every HINT_GAP_MS and HINT_MAX times until the
 * page is reloaded, and it is not shown while the sky line is across that spot.
 */
(function (GB) {
  'use strict';

  const DEPTH = 4.2, TAP_PX = 8, BOX_DEPTH = 60;
  const PILL_W = 230, PILL_H = 44;   // the box's two buttons
  const HINT_GAP_MS = 25000, HINT_MAX = 3, HINT_IN_MS = 280, HINT_HOLD_MS = 1700, HINT_OUT_MS = 500;

  const scene_hud = scene => scene.hud || null;

  class ExitButton {
    constructor(scene, { onLeave } = {}) {
      const sky = GB.CONFIG.view.sky;
      this.scene = scene; this.onLeave = onLeave; this.open = false; this.shown = false;
      this.w = 2 * sky.grabHalfW; this.h = 10;   // the same size as the sky handle on the right
      this.x0 = sky.grabHalfW + 16; this.x1 = sky.grabX;   // from the left end to exactly over the right handle
      this.x = this.x0; this.y = 0; this.grabDx = 0; this.startX = 0; this.pressed = false; this.dragging = false; this.progress = 0;
      this.lastHint = -Infinity; this.hints = 0;
      this.thumb = scene.add.graphics().setDepth(DEPTH).setVisible(false);
      this.paint();
      const hintStyle = scene.theme && scene.theme.colors ? scene.theme.colors.hintText : '#ffffff';
      this.note = GB.ui.text(scene, GB.CONFIG.width / 2, 0, 'Slide to the right to exit', { fontSize: '18px', color: hintStyle }).setOrigin(0.5).setDepth(6).setAlpha(0).setVisible(false);   // as "Tap the sky to drop a ball", in the same place
      // the "Leave this round?" box (the only thing that pauses the round)
      const cx = GB.CONFIG.width / 2;
      this.dim = scene.add.rectangle(cx, 320, GB.CONFIG.width + 600, 2400, 0x0b0618, 0.72).setDepth(BOX_DEPTH).setVisible(false).setInteractive();
      this.panel = scene.add.graphics().setDepth(BOX_DEPTH + 1).setVisible(false);
      // In the colours of the menus and the card back theme in use (GB.Tokens.dialog, as the account's own dialogs): painted each time it opens.
      this.title = GB.ui.text(scene, cx, 0, 'Leave this round?', { fontSize: '22px', fontStyle: 'bold', color: '#ffd34d' }).setOrigin(0.5).setDepth(BOX_DEPTH + 2).setVisible(false);
      this.body = GB.ui
        .text(scene, cx, 0, 'Your score for this round will not be kept.', {
          fontSize: '15px',
          color: '#ffffff',
          align: 'center',
          wordWrap: { width: 250 },
        })
        .setOrigin(0.5)
        .setDepth(BOX_DEPTH + 2)
        .setVisible(false);
      this.keep = this.pill('KEEP PLAYING', false, () => this.close());
      this.leave = this.pill('LEAVE ROUND', true, () => this.confirm());
      this.buttons = [this.keep, this.leave];
      this.buttons.forEach(b => b.parts.forEach((o, i) => o.setDepth(BOX_DEPTH + 2 + i * 0.1).setVisible(false)));
    }

    /** Plain and quiet: a gold bar like the sky handle (which is purple at half strength), a little stronger, with the same light line along its middle. */
    paint() {
      const g = this.thumb, w = this.w, h = this.h;
      g.clear();
      g.fillStyle(0xc9a23c, 0.72).fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle(0xffffff, 0.22).fillRect(-(w - 20) / 2, -1, w - 20, 2);
    }

    /** Called every frame: show the grip while a round is played, and keep it on the sky line, which the player can move. */
    setShown(on) {
      on = !!on;
      this.y = GB.View.line();
      if (on !== this.shown) {
        this.shown = on; this.thumb.setVisible(on);
        if (!on) { this.pressed = false; this.releaseDrag(false); this.note.setVisible(false).setAlpha(0); if (this.open) this.close(); }
      }
      if (on && !this.dragging) this.x = Math.min(this.x, this.x0);
      this.thumb.setPosition(this.x, this.y);
      const hud = scene_hud(this.scene); if (hud) this.note.setY(hud.hintBase);   // exactly where "Tap the sky to drop a ball" is
    }

    /** True when a touch at game point (x, y) is on the grip (a little generous for a thumb). */
    hit(x, y) {
      return this.shown && Math.abs(x - this.x) <= this.w / 2 + 8 && Math.abs(y - this.y) <= this.h / 2 + 12;
    }

    /** A press. It is never taken away from the game: a tap on the grip still drops a ball. Only a slide (see pointerMove) turns it into the exit. */
    pointerDown(x, y) {
      this.pressed = this.hit(x, y);
      if (this.pressed) { this.startX = x; this.grabDx = this.x - x; }
      return false;
    }

    pointerMove(x) {
      if (!this.pressed) return false;
      if (!this.dragging) {
        if (Math.abs(x - this.startX) <= TAP_PX) return false;
        this.dragging = true;   // a slide has begun (the round keeps running)
      }
      this.x = Math.max(this.x0, Math.min(this.x1, x + this.grabDx));
      this.progress = (this.x - this.x0) / (this.x1 - this.x0);
      this.thumb.setX(this.x);
      return true;
    }

    pointerUp() {
      if (!this.pressed) return false;
      this.pressed = false;
      if (!this.dragging) { this.tapHint(); return false; }
      const done = this.progress >= 0.97;
      this.releaseDrag(true);   // either way the grip goes back to the left end
      if (done) this.ask();
      return true;
    }

    /** Let go (or cancel): the round runs again and the grip springs back to the left end. */
    releaseDrag(spring) {
      this.dragging = false; this.progress = 0;
      const scene = this.scene, from = this.x;
      if (spring && from > this.x0 && scene.tweens && scene.tweens.addCounter && GB.Motion.on(scene)) {
        scene.tweens.addCounter({ from, to: this.x0, duration: 220, ease: 'Cubic.easeOut', onUpdate: tw => { if (!this.dragging) { this.x = tw.getValue(); this.thumb.setX(this.x); } } });
      } else this.x = this.x0;
      this.thumb.setX(this.x);
    }

    /** A button like the dialogs' own (a pill in Blinko Legacy, a rectangle in the Liquidity looks): an outline in the accent, or filled with it (`filled`, the button that acts). Drawn by place(). */
    pill(label, filled, onClick) {
      const scene = this.scene, g = scene.add.graphics();
      const text = GB.ui.text(scene, GB.CONFIG.width / 2, 0, label, { fontSize: '15px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const hit = scene.add.rectangle(GB.CONFIG.width / 2, 0, PILL_W, PILL_H, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      const tap = () => { if (scene.sfx && scene.sfx.click) scene.sfx.click(); onClick(); };
      hit.on('pointerdown', tap); text.on('pointerdown', tap);
      return { g, text, hit, filled, parts: [g, hit, text] };
    }

    /** Put the box in the middle of the screen, in the colours in use now. */
    place() {
      const top = GB.View.top(), cx = GB.CONFIG.width / 2, cy = top + 250, P = GB.Tokens.dialogFor(this.scene), n = GB.Tokens.num;
      const shade = /rgba?\(([^)]+)\)/.exec(P.shade), [r, gr, b, a] = shade ? shade[1].split(',').map(Number) : [0, 0, 0, 0.7];
      this.dim.setFillStyle((r << 16) | (gr << 8) | b, a === undefined ? 0.7 : a);
      this.panel.clear().fillStyle(n(P.card), 0.97).fillRoundedRect(cx - 140, cy - 100, 280, 218, 14).lineStyle(2, n(P.accent), 1).strokeRoundedRect(cx - 140, cy - 100, 280, 218, 14);
      this.title.setY(cy - 66).setColor(P.head); this.body.setY(cy - 30).setColor(P.body);
      const rr = P.round ? PILL_H / 2 : 10;   // pills in Blinko Legacy, rectangles in the Liquidity looks (GB.Tokens.dialog)
      [[this.keep, cy + 22], [this.leave, cy + 78]].forEach(([p, y]) => {
        p.g.clear().fillStyle(n(p.filled ? P.accent : P.card), 1).fillRoundedRect(cx - PILL_W / 2, y - PILL_H / 2, PILL_W, PILL_H, rr)
          .lineStyle(2, n(P.accent), 1).strokeRoundedRect(cx - PILL_W / 2, y - PILL_H / 2, PILL_W, PILL_H, rr);
        p.text.setY(y).setColor(p.filled ? P.onAccent : P.accent); p.hit.setY(y);
      });
    }

    /** The slide reached the right handle: ask. The round is paused behind the box. */
    ask() {
      if (!this.shown || this.open) return;
      this.open = true; this.place();
      [this.dim, this.panel, this.title, this.body].forEach(o => o.setVisible(true));
      this.buttons.forEach(b => b.parts.forEach(o => o.setVisible(true)));
    }

    close() {
      this.open = false;
      [this.dim, this.panel, this.title, this.body].forEach(o => o.setVisible(false));
      this.buttons.forEach(b => b.parts.forEach(o => o.setVisible(false)));
    }

    confirm() { this.close(); if (this.onLeave) this.onLeave(); }

    /** A tap that did not slide: the soft line at the bottom saying what to do, fading in and out. Rate limited so it does not nag. */
    tapHint() {
      const scene = this.scene, now = scene.time ? scene.time.now : Date.now();
      const hud = scene_hud(scene);
      if (this.hints >= HINT_MAX || now - this.lastHint < HINT_GAP_MS || (hud && Math.abs(hud.hintBase - GB.View.line()) < 16)) return false;   // not while the sky line is across that spot
      this.lastHint = now; this.hints++;
      const n = this.note;
      n.setVisible(true);
      if (scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(n);
      if (!scene.tweens || !scene.tweens.add || !GB.Motion.on(scene)) {
        n.setAlpha(1);
        if (scene.time && scene.time.delayedCall) scene.time.delayedCall(HINT_HOLD_MS, () => n.setAlpha(0));
        return true;
      }
      n.setAlpha(0);
      scene.tweens.add({ targets: n, alpha: 1, duration: HINT_IN_MS, onComplete: () => scene.tweens.add({ targets: n, alpha: 0, delay: HINT_HOLD_MS, duration: HINT_OUT_MS }) });
      return true;
    }
  }

  GB.ExitButton = ExitButton;
})(globalThis.GBlinko = globalThis.GBlinko || {});
