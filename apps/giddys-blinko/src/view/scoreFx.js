/**
 * SCORE EFFECTS: the animated numbers and banners that sit on the HUD. One class, four effects, all drawn over the counters:
 *   points(n, { gold })   "+500" in the score area. Gold (CADG) grows like a "Pow!" and settles; silver (GIDDY) is plain and does not grow.
 *   deltas({ toWin, lives })  "-1" / "+1" to the right of the Balls target and the Lost allowance, green when it helps, red when it hurts.
 *   flash(text, color, settle)  a counter flashes a colour and pops slightly, then glides to its settled colour (ball caught: green, life lost: red).
 *   streak(n, scale, hideMs, multiplier)  "STREAK xN" (and "2x POINTS" while it pays double): replaced by a bigger one with every catch, hides itself when the run stops.
 * Colours come from CONFIG.hud.colors. Counting streaks lives in streak.js; the life icons are in lifeFx.js.
 */
(function (GB) {
  'use strict';

  class ScoreFx {
    /** `hud` supplies the positions of the counters the effects sit beside. */
    constructor(scene, hud) {
      this.scene = scene;
      this.hud = hud;
      this.streakText = null;
      this.streakTimer = null;
    }

    get colors() { return GB.CONFIG.hud.colors; }

    points(points, { gold = false } = {}) {
      const scene = this.scene;
      const t = GB.ui.text(scene, 14, this.hud.dy + 66, `+${points}`, {
        fontSize: gold ? '30px' : '20px', fontStyle: 'bold',
        color: gold ? this.colors.average : '#dfe8f5', stroke: gold ? '#6b3a00' : '#2a3140', strokeThickness: gold ? 5 : 3,
      }).setOrigin(0, 0).setDepth(7);
      if (gold) {
        t.setScale(0.4);
        scene.tweens.add({ targets: t, scale: 1.7, duration: 150, ease: 'Back.easeOut', yoyo: true, hold: 120,
          onComplete: () => this.fadeOut(t, { y: t.y - 10, duration: 450, delay: 350 }) });
      } else {
        this.fadeOut(t, { y: t.y - 14, duration: 700, delay: 250 });
      }
      return t;
    }

    deltas({ toWin, lives }) {
      const scene = this.scene;
      const one = (target, delta, good) => {
        if (!delta) return;
        const t = GB.ui.text(scene, target.x + target.width + 4, this.hud.dy + 20, `${delta > 0 ? '+' : ''}${delta}`, {
          fontSize: '20px', fontStyle: 'bold', color: good ? this.colors.good : this.colors.danger, stroke: '#000000', strokeThickness: 4,
        }).setOrigin(0, 0.5).setDepth(7).setScale(0.5);
        scene.tweens.add({ targets: t, scale: 1.2, duration: 160, ease: 'Back.easeOut', onComplete: () => this.fadeOut(t, { x: t.x + 8, duration: 500, delay: 750 }) });
      };
      one(this.hud.ballsTarget, toWin, toWin < 0);   // fewer balls to win is good
      one(this.hud.lostTarget, lives, lives > 0);    // more lives is good
    }

    flash(text, color, settle) {
      const scene = this.scene;
      text.setColor(color);
      scene.tweens.killTweensOf(text);
      text.setScale(1.25);
      scene.tweens.add({ targets: text, scale: 1, duration: 260, ease: 'Quad.easeOut' });
      if (scene.tweens.addCounter) {   // glide from the flash colour back to where the zone colour says it should be
        scene.tweens.addCounter({ from: 0, to: 1, duration: 450, onUpdate: tw => text.setColor(GB.Color.mix(color, settle, tw.getValue())), onComplete: () => text.setColor(settle) });
      } else {
        text.setColor(settle);
      }
    }

    streak(n, scale, hideMs, multiplier = 1) {
      const scene = this.scene;
      if (!this.streakText) {
        this.streakText = GB.ui.text(scene, GB.CONFIG.width / 2, this.hud.dy + 150, '', {
          fontSize: '30px', fontStyle: 'bold', color: '#ffe36a', stroke: '#7a1d00', strokeThickness: 6,
        }).setOrigin(0.5).setDepth(7);
      }
      const t = this.streakText, b = GB.CONFIG.hud.streakBonus;
      if (!this.bonusText) {   // the "2x POINTS" line: its own text, centred under the streak, so only the streak grows
        this.bonusText = GB.ui.text(scene, GB.CONFIG.width / 2, 0, '', {
          fontSize: b.size + 'px', fontStyle: 'bold', color: b.color, stroke: b.stroke, strokeThickness: 4,
        }).setOrigin(0.5, 0).setDepth(7);
      }
      const bonus = this.bonusText;
      scene.tweens.killTweensOf(t); scene.tweens.killTweensOf(bonus);
      if (this.streakTimer) this.streakTimer.remove(false);
      t.setY(this.hud.dy + 150);   // 150 below the top of the score bar, wherever that is on this screen
      t.setText(`STREAK x${n}`).setVisible(true).setAlpha(1).setScale(scale * 0.7);
      // Sits just under the streak at its full size (the streak grows from its centre, so leave room for that).
      bonus.setText(`${multiplier}x POINTS`).setVisible(multiplier > 1).setAlpha(1).setY(t.y + (t.height * scale) / 2 + 2);
      scene.tweens.add({ targets: t, scale, duration: 140, ease: 'Back.easeOut' });
      this.streakTimer = scene.time.delayedCall(hideMs, () => scene.tweens.add({ targets: [t, bonus], alpha: 0, duration: 250, onComplete: () => { t.setVisible(false); bonus.setVisible(false); } }));
    }

    /** Hides what is left on screen (when the HUD is hidden on the home screen). */
    hide() { if (this.streakText) this.streakText.setVisible(false); if (this.bonusText) this.bonusText.setVisible(false); }

    /** "New Best Time!" (kind 'time') or "New Best Score!" (kind 'score') slides in from the right edge, holds, and slides back out. They share the
     *  row of the points: the score one sits right after the points text, the time one is right-aligned under the clock, so each fits its own
     *  spot. If both are earned they come one after the other (the time first), never together. */
    newBest(kind = 'time') {
      this.bestQueue = this.bestQueue || [];
      this.bestQueue.push(kind);
      if (!this.bestBusy) this.nextBest();
    }

    nextBest() {
      const kind = this.bestQueue && this.bestQueue.shift();
      if (!kind) { this.bestBusy = false; return; }
      this.bestBusy = true;
      const scene = this.scene, hud = this.hud, n = GB.CONFIG.hud.bestNotice, color = GB.CONFIG.hud.bestGlow.color, score = kind === 'score';
      const { width } = GB.CONFIG, margin = 12;
      const y = hud.points.y + hud.points.height / 2;   // the middle of the points line
      const t = GB.ui.text(scene, 0, y, score ? 'New Best Score!' : 'New Best Time!', {
        fontSize: n.size + 'px', fontStyle: 'bold', color, stroke: '#6b3a00', strokeThickness: 4,
      }).setOrigin(score ? 0 : 1, 0.5).setDepth(8);
      if (t.setShadow) t.setShadow(0, 0, color, 6, true, true);
      const rest = score ? hud.points.x + hud.points.width + n.gap : width - margin;   // where it settles
      const off = width + (score ? 0 : t.width) + 8;                                   // fully past the right edge
      t.x = off;
      const done = () => { t.destroy(); this.nextBest(); };
      if (!GB.Motion.on(scene)) {   // motion off: it just appears, holds and goes
        t.x = rest;
        scene.time.delayedCall(n.holdMs, done);
        return;
      }
      scene.tweens.add({ targets: t, x: rest, duration: n.slideMs, ease: 'Cubic.easeOut', onComplete: () => {
        scene.tweens.add({ targets: t, x: off, duration: n.slideMs, delay: n.holdMs, ease: 'Cubic.easeIn', onComplete: done });
      } });
    }

    /** Fade a text away (optionally drifting), then remove it. */
    fadeOut(text, { x = text.x, y = text.y, duration, delay }) {
      this.scene.tweens.add({ targets: text, alpha: 0, x, y, duration, delay, onComplete: () => text.destroy() });
    }
  }

  GB.ScoreFx = ScoreFx;
})(globalThis.GB = globalThis.GB || {});
