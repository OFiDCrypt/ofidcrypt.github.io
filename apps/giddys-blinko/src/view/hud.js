/**
 * The heads-up display: Balls and Lost counters, timer, points and the "tap the sky" hint. The animated numbers that sit on it are in
 * scoreFx.js (HUD.fx); the life icons are in lifeFx.js.
 */
(function (GB) {
  'use strict';

  class Hud {
    /**
     * Layout: the Balls and Lost counters spread along the top, the timer top right, points underneath on the left. The number
     * after the slash in each counter (the target, and the lives allowed) is bigger, and turns green when the round has moved in the
     * player's favour and red when it has moved against them.
     */
    constructor(scene, theme) {
      const { width } = GB.CONFIG;
      this.scene = scene;
      this.ballName = theme.ballName || 'ball';
      const base = { fontStyle: 'bold', stroke: '#00000066', strokeThickness: 3 };
      const mk = (x, y, size, origin) => GB.ui.text(scene, x, y, '', Object.assign({ fontSize: size + 'px', color: theme.colors.hudText }, base)).setOrigin(origin[0], origin[1]).setDepth(6);
      this.text = mk(0, 0, 17, [0, 0]);                    // "Balls 2/"
      this.ballsTarget = mk(0, 0, 28, [0, 0]);             // "30"
      this.lostText = mk(0, 0, 17, [0, 0]);                // "Lost 1/"
      this.lostTarget = mk(0, 0, 28, [0, 0]);              // "10"
      this.timer = mk(0, 0, 20, [1, 0]);                   // "12.3s"
      this.points = mk(0, 0, 17, [0, 0]);                  // "Points: 0"
      this.fx = new GB.ScoreFx(scene, this);   // the animated numbers and banners (points, +1/-1, streak)
      this.parts = [this.text, this.ballsTarget, this.lostText, this.lostTarget, this.timer, this.points];
      this.hint = GB.ui.text(scene, width / 2, 90, `Tap the sky to drop a ${this.ballName}`, { fontSize: '18px', color: theme.colors.hintText }).setOrigin(0.5).setDepth(6);
      this.place();
    }

    /** The counter's name: the dropping item in plural with a capital, e.g. "Balls", "Gloves". */
    label() { return this.ballName.charAt(0).toUpperCase() + this.ballName.slice(1) + 's'; }

    /**
     * Put the score bar at the top of the screen (below the notch, whatever shape the phone is) and space its three blocks evenly: Balls,
     * Lost and the timer each get a fixed slot sized for their widest value, with the same gap between slots as at the screen edges.
     * Fixed slots mean nothing shifts or overlaps as the numbers change, on any device.
     */
    place() {
      const { width } = GB.CONFIG, margin = 12;
      const top = this.dy = GB.View.top();
      const label = this.label();
      const measure = (t, s) => { t.setText(s); return t.width; };
      const widest = {
        balls: measure(this.text, `${label} 88/`) + measure(this.ballsTarget, '88'),
        lost: measure(this.lostText, 'Lost 88/') + measure(this.lostTarget, '88'),
        timer: measure(this.timer, '88.8s'),
      };
      this.last = null;   // the next update() draws the real text again
      const gap = Math.max(6, (width - margin * 2 - widest.balls - widest.lost - widest.timer) / 2);
      const ballsX = margin, lostX = ballsX + widest.balls + gap;
      this.text.setPosition(ballsX, top + 14); this.ballsTarget.setPosition(ballsX, top + 6);
      this.lostText.setPosition(lostX, top + 14); this.lostTarget.setPosition(lostX, top + 6);
      this.timer.setPosition(width - margin, top + 12);
      this.points.setPosition(margin, top + 42);
      this.hintBase = top + (GB.cardSuspense() ? 120 : 90); this.hint.setY(this.hintBase); this.fitHint();   // suspense: under the card tray, with the same gap as the one between the points and the row above
    }

    /** The player's best winning time (seconds) and best score (points), or null / 0. The timer glows gold as the round nears the best time, and
     *  the points glow once they near the best score (CONFIG.hud.bestGlow). */
    setBest(seconds, score) { this.best = seconds > 0 ? seconds : null; this.bestScore = score > 0 ? score : 0; this.stopGlow(); }

    /** Soft, slow golden glow on a text (the timer or the points): breathes in and out until stopGlow(). */
    startGlow(name = 'timer') {
      const text = this[name === 'points' ? 'points' : 'timer'];
      this.glows = this.glows || {};
      if (this.glows[name] || !text.setShadow) return;
      const g = GB.CONFIG.hud.bestGlow, scene = this.scene;
      text.setColor(g.color);
      this.glows[name] = scene.tweens.addCounter ? scene.tweens.addCounter({ from: 0, to: 1, duration: g.pulseMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        onUpdate: tw => text.setShadow(0, 0, g.color, 3 + tw.getValue() * 13, false, true) }) : { stop() {} };
    }

    /** Stop one glow (by name) or all of them, and put the text back to normal. */
    stopGlow(name) {
      Object.keys(this.glows || {}).forEach(n => {
        if (name && n !== name) return;
        this.glows[n].stop && this.glows[n].stop();
        delete this.glows[n];
        const text = n === 'points' ? this.points : this.timer;
        text.setColor(this.hudColor || '#ffffff');
        if (text.setShadow) text.setShadow(0, 0, '#000000', 0, false, false);
      });
    }

    /** "New Best Time!" (under the clock) or "New Best Score!" (right of the points) slides in from the right, one after the other. */
    newBest(kind = 'time') { this.stopGlow(kind === 'score' ? 'points' : 'timer'); return this.fx.newBest(kind); }

    /** Recolour for another character. */
    setTheme(theme) {
      this.ballName = theme.ballName || 'ball';
      this.last = null;
      this.prev = null;
      this.hint.setText(`Tap the sky to drop a ${this.ballName}`);
      this.place();
      this.hudColor = theme.colors.hudText;
      [this.text, this.lostText, this.timer, this.points].forEach(t => t.setColor(theme.colors.hudText));
      this.hint.setColor(theme.colors.hintText);
    }

    /**
     * Colours glide through the zones in CONFIG.hud: the Lost counter from green (plenty of lives) through amber to red as lives run out, the
     * Balls counter from the normal colour through amber to green as the target nears. The targets (number after the slash) show how far the
     * round has been swung from its start: green for each step in the player's favour, red for each step against, back to normal at the start value.
     */
    update({ caught, lost, elapsed, points, ballsToWin = GB.CONFIG.rules.ballsToWin, maxLost = GB.CONFIG.rules.maxLost, end = null }) {
      const rules = GB.CONFIG.rules;
      const label = this.label();
      const key = [label, caught, lost, elapsed.toFixed(1), points, ballsToWin, maxLost, end].join('|');
      if (key === this.last) return;
      this.last = key;
      const home = this.hudColor || '#ffffff';
      const z = GB.CONFIG.hud, c = z.colors, share = (a, b) => (b > 0 ? a / b : 0), ramp = GB.Color.ramp;
      const livesColor = ramp([[0, c.good], [z.lives.average, c.average], [z.lives.danger, c.danger]], share(lost, maxLost));
      const ballsColor = ramp([[0, home], [z.balls.average, c.average], [z.balls.good, c.good]], share(caught, ballsToWin));
      const swing = (now, start, goodWhenLower) => {   // -1..1: how far (in steps of 3) the value has moved, positive = in the player's favour
        const moved = goodWhenLower ? start - now : now - start;
        return GB.clamp(moved / z.swingSteps, -1, 1);
      };
      const target = s => (s >= 0 ? GB.Color.mix(home, c.good, s) : GB.Color.mix(home, c.danger, -s));
      // The final display (end = 'won' | 'lost'): both numbers of the counter that decided the round take its colour, green for a win, red for a loss.
      const ballsTargetColor = end === 'won' ? c.good : target(swing(ballsToWin, rules.ballsToWin, true));
      const lostTargetColor = end === 'lost' ? c.danger : target(swing(maxLost, rules.maxLost, false));
      this.text.setText(`${label} ${caught}/`).setColor(end === 'won' ? c.good : ballsColor);
      this.ballsTarget.setText(String(ballsToWin)).setX(this.text.x + this.text.width).setColor(ballsTargetColor);
      this.lostText.setText(`Lost ${lost}/`).setColor(end === 'lost' ? c.danger : livesColor);
      this.lostTarget.setText(String(maxLost)).setX(this.lostText.x + this.lostText.width).setColor(lostTargetColor);
      this.timer.setText(`${elapsed.toFixed(1)}s`);
      const near = this.best && elapsed < this.best && elapsed >= this.best - z.bestGlow.seconds;   // close to beating the personal best
      if (near) this.startGlow('timer'); else this.stopGlow('timer');
      const nearScore = this.bestScore > 0 && points >= this.bestScore * z.bestGlow.scoreShare;   // within reach of the best score (and past it)
      if (nearScore) this.startGlow('points'); else this.stopGlow('points');
      this.points.setText(`Points: ${points}`);
      // The left-hand numbers flash as they go up: green for a ball caught, red for a life lost.
      if (this.prev) {
        if (caught > this.prev.caught) this.fx.flash(this.text, c.good, end === 'won' ? c.good : ballsColor);
        if (lost > this.prev.lost) this.fx.flash(this.lostText, c.danger, end === 'lost' ? c.danger : livesColor);
      }
      this.prev = { caught, lost };
    }

    /** Show or hide the whole HUD (hidden on the home screen so last round's numbers don't linger). */
    setVisible(on) {
      this.parts.forEach(t => t.setVisible(on));
      if (!on) { this.stopGlow(); this.fx.hide(); this.scene.tweens.killTweensOf(this.hint); this.hint.setVisible(false); }
    }

    /**
     * "Tap the sky to drop a ball" stays where it is. When the sky line is dragged across it the message fades out, and it fades back in once the line has
     * moved off it (only while it is on show: once it has been dismissed it stays gone). Called every frame while playing.
     */
    fitHint() {
      const hint = this.hint;
      if (this.hintGone || !hint.visible) return;
      const covered = Math.abs(this.hintBase - GB.View.line()) < 16, want = covered ? 0 : 1;
      if (this.hintWant === want) return;
      this.hintWant = want;
      this.scene.tweens.killTweensOf(hint);
      this.scene.tweens.add({ targets: hint, alpha: want, duration: 180, ease: 'Quad.easeOut' });
    }

    showHint() { this.hintGone = false; this.hintWant = 1; this.scene.tweens.killTweensOf(this.hint); this.hint.setAlpha(1).setVisible(true); }

    /** The "tap the sky" message fades away (0.4 s) instead of vanishing. */
    hideHint() {
      const hint = this.hint;
      if (!hint.visible) return;
      this.hintGone = true;
      this.scene.tweens.killTweensOf(hint);
      this.scene.tweens.add({ targets: hint, alpha: 0, duration: 400, ease: 'Quad.easeOut', onComplete: () => hint.setVisible(false) });
    }
  }

  GB.Hud = Hud;
})(globalThis.GBlinko = globalThis.GBlinko || {});
