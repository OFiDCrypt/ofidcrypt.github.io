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
        fontFamily: 'sans-serif', fontSize: gold ? '30px' : '20px', fontStyle: 'bold',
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
          fontFamily: 'sans-serif', fontSize: '20px', fontStyle: 'bold', color: good ? this.colors.good : this.colors.danger, stroke: '#000000', strokeThickness: 4,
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
        this.streakText = GB.ui.text(scene, GB.CONFIG.width / 2, 150, '', {
          fontFamily: 'sans-serif', fontSize: '30px', fontStyle: 'bold', color: '#ffe36a', stroke: '#7a1d00', strokeThickness: 6,
        }).setOrigin(0.5).setDepth(7);
      }
      const t = this.streakText, b = GB.CONFIG.hud.streakBonus;
      if (!this.bonusText) {   // the "2x POINTS" line: its own text, centred under the streak, so only the streak grows
        this.bonusText = GB.ui.text(scene, GB.CONFIG.width / 2, 0, '', {
          fontFamily: 'sans-serif', fontSize: b.size + 'px', fontStyle: 'bold', color: b.color, stroke: b.stroke, strokeThickness: 4,
        }).setOrigin(0.5, 0).setDepth(7);
      }
      const bonus = this.bonusText;
      scene.tweens.killTweensOf(t); scene.tweens.killTweensOf(bonus);
      if (this.streakTimer) this.streakTimer.remove(false);
      t.setText(`STREAK x${n}`).setVisible(true).setAlpha(1).setScale(scale * 0.7);
      // Sits just under the streak at its full size (the streak grows from its centre, so leave room for that).
      bonus.setText(`${multiplier}x POINTS`).setVisible(multiplier > 1).setAlpha(1).setY(t.y + (t.height * scale) / 2 + 2);
      scene.tweens.add({ targets: t, scale, duration: 140, ease: 'Back.easeOut' });
      this.streakTimer = scene.time.delayedCall(hideMs, () => scene.tweens.add({ targets: [t, bonus], alpha: 0, duration: 250, onComplete: () => { t.setVisible(false); bonus.setVisible(false); } }));
    }

    /** Hides what is left on screen (when the HUD is hidden on the home screen). */
    hide() { if (this.streakText) this.streakText.setVisible(false); if (this.bonusText) this.bonusText.setVisible(false); }

    /** "New Best Time!" (kind 'time': right, under the timer) or "New Best Score!" (kind 'score': left, under the points) slams in: it grows
     *  big, then slams down to size with a small shake, holds, and fades. */
    newBest(kind = 'time') {
      const scene = this.scene, hud = this.hud, g = GB.CONFIG.hud.bestGlow, score = kind === 'score';
      const t = GB.ui.text(scene, score ? 12 : GB.CONFIG.width - 12, hud.dy + (score ? 70 : 46), score ? 'New Best Score!' : 'New Best Time!', {
        fontFamily: 'sans-serif', fontSize: '26px', fontStyle: 'bold', color: g.color, stroke: '#6b3a00', strokeThickness: 5,
      }).setOrigin(score ? 0 : 1, 0).setDepth(8).setScale(0.2);
      if (t.setShadow) t.setShadow(0, 0, g.color, 12, true, true);
      scene.tweens.add({ targets: t, scale: 2, duration: 240, ease: 'Quad.easeOut', onComplete: () => {
        scene.tweens.add({ targets: t, scale: 1, duration: 230, ease: 'Bounce.easeOut', onStart: () => {
          if (scene.cameras && scene.cameras.main && scene.cameras.main.shake && GB.Motion.enabled(scene.settings || {})) scene.cameras.main.shake(140, 0.004);
        }, onComplete: () => this.fadeOut(t, { duration: 500, delay: 1900 }) });
      } });
      return t;
    }

    /** Fade a text away (optionally drifting), then remove it. */
    fadeOut(text, { x = text.x, y = text.y, duration, delay }) {
      this.scene.tweens.add({ targets: text, alpha: 0, x, y, duration, delay, onComplete: () => text.destroy() });
    }
  }

  GB.ScoreFx = ScoreFx;
})(globalThis.GB = globalThis.GB || {});
