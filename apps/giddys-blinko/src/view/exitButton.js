/**
 * The way out of a round: a slim gold grip at the left end of the sky line, the same size as the sky handle on the right. Press it and slide it along the
 * line, all the way to the right handle, to leave. While it is being slid the round is paused; let go early and it springs back. Leaving fades back to the
 * home screen; nothing is scored and no result is sent, so the round simply ends unfinished.
 * A plain tap on the grip gives no feedback on the grip and is still an ordinary tap in the sky (a ball drops). It only shows a soft line in the ground band at
 * the bottom, "Slide to the right to exit", in the same writing as "Tap the sky to drop a ball". That line is rate limited: at most once every HINT_GAP_MS and
 * HINT_MAX times until the page is reloaded.
 */
(function (GB) {
  'use strict';

  const DEPTH = 4.2, TAP_PX = 8;
  const HINT_GAP_MS = 25000, HINT_MAX = 3, HINT_IN_MS = 280, HINT_HOLD_MS = 1700, HINT_OUT_MS = 500;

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
      this.note = GB.ui.text(scene, GB.CONFIG.width / 2, 0, 'Slide to the right to exit', { fontSize: '18px', color: hintStyle }).setOrigin(0.5).setDepth(6).setAlpha(0).setVisible(false);   // as "Tap the sky to drop a ball"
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
        if (!on) { this.pressed = false; this.releaseDrag(false); this.note.setVisible(false).setAlpha(0); }
      }
      if (on && !this.dragging) this.x = Math.min(this.x, this.x0);
      this.thumb.setPosition(this.x, this.y);
      this.note.setY(GB.CONFIG.height - GB.CONFIG.layout.groundHeight / 2 + (GB.View.hintLift ? GB.View.hintLift() : 0));   // inside the ground band, below where she stands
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
        this.dragging = true; this.open = true;   // a slide has begun: the round pauses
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
      this.releaseDrag(!done);
      if (done && this.onLeave) this.onLeave();
      return true;
    }

    /** Let go (or cancel): the round runs again and the grip springs back to the left end. */
    releaseDrag(spring) {
      this.dragging = false; this.open = false; this.progress = 0;
      const scene = this.scene, from = this.x;
      if (spring && from > this.x0 && scene.tweens && scene.tweens.addCounter && GB.Motion.on(scene)) {
        scene.tweens.addCounter({ from, to: this.x0, duration: 220, ease: 'Cubic.easeOut', onUpdate: tw => { if (!this.dragging) { this.x = tw.getValue(); this.thumb.setX(this.x); } } });
      } else this.x = this.x0;
      this.thumb.setX(this.x);
    }

    /** A tap that did not slide: the soft line at the bottom saying what to do, fading in and out. Rate limited so it does not nag. */
    tapHint() {
      const scene = this.scene, now = scene.time ? scene.time.now : Date.now();
      if (this.hints >= HINT_MAX || now - this.lastHint < HINT_GAP_MS) return false;
      this.lastHint = now; this.hints++;
      const n = this.note;
      n.setVisible(true);
      if (scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(n);
      if (!scene.tweens || !scene.tweens.add || !GB.Motion.on(scene)) { n.setAlpha(1); if (scene.time && scene.time.delayedCall) scene.time.delayedCall(HINT_HOLD_MS, () => n.setAlpha(0)); return true; }
      n.setAlpha(0);
      scene.tweens.add({ targets: n, alpha: 1, duration: HINT_IN_MS, onComplete: () => scene.tweens.add({ targets: n, alpha: 0, delay: HINT_HOLD_MS, duration: HINT_OUT_MS }) });
      return true;
    }
  }

  GB.ExitButton = ExitButton;
})(globalThis.GBlinko = globalThis.GBlinko || {});
