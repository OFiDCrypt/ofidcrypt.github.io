/**
 * SCORE EFFECTS: the animated numbers and banners that sit on the HUD. One class, four effects, all drawn over the counters:
 *   points(n, { gold, color })   "+500" in the score area. Its size and pop follow its value (CONFIG.hud.pointsPop): small and plain, a gold-coin "Pow!", then a bigger one.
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

    /** The pop-up's tier by value (CONFIG.hud.pointsPop): small and plain, then the gold-coin pop, then a bigger one for the prizes of 1000 and more. */
    popTier(points) {
      const tiers = GB.CONFIG.hud.pointsPop;
      return [...tiers].reverse().find(t => points >= t.from) || tiers[0];
    }

    /** "+n" in the score area. Its size and pop follow its value; `gold` is the gold coin's colour, `color` a rarity colour, `size` overrides the size. */
    points(points, { gold = false, color = null, size = null } = {}) {
      const scene = this.scene, tier = this.popTier(points), big = tier.grow > 0;
      const t = GB.ui.text(scene, 14, this.hud.dy + 66, `+${points}`, {
        fontSize: (size || tier.size) + 'px', fontStyle: 'bold',
        color: color || (gold ? this.colors.average : '#dfe8f5'), stroke: color ? '#000000' : gold ? '#6b3a00' : '#2a3140', strokeThickness: big || color ? 5 : 3,
      }).setOrigin(0, 0).setDepth(7);
      if (big) {
        t.setScale(0.4);
        scene.tweens.add({ targets: t, scale: tier.grow, duration: 150, ease: 'Back.easeOut', yoyo: true, hold: 120,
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
      const t = this.streakText, b = GB.CONFIG.hud.streakBonus, sc = GB.CONFIG.streak, bn = sc.banner;
      if (!this.bonusText) {   // the "2x POINTS" line: its own text, centred under the streak, so only the streak grows
        this.bonusText = GB.ui.text(scene, GB.CONFIG.width / 2, 0, '', {
          fontSize: b.size + 'px', fontStyle: 'bold', color: b.color, stroke: b.stroke, strokeThickness: 4,
        }).setOrigin(0.5, 0).setDepth(7);
      }
      const bonus = this.bonusText;
      scene.tweens.killTweensOf(t); scene.tweens.killTweensOf(bonus);
      if (this.streakTimer) this.streakTimer.remove(false);
      t.setText(`STREAK x${n}`).setVisible(true).setAlpha(1);
      // It never grows wider than the screen: past that it gets thicker, hotter and more on fire instead.
      scale = Math.min(scale, bn.maxWidth / Math.max(1, t.width));
      const heat = GB.clamp((n - sc.min) / Math.max(1, bn.flameMax - sc.min), 0, 1);
      if (t.setStroke) t.setStroke('#7a1d00', 6 + Math.round(bn.strokeExtra * heat));
      t.setColor(GB.Color.mix('#ffe36a', '#ffb347', heat));
      t.setScale(scale * 0.7).setAngle(0);
      // Sits just under the streak at its full size (the streak grows from its centre, so leave room for that).
      bonus.setText(`${multiplier}x POINTS`).setVisible(multiplier > 1).setAlpha(1);
      // 150 below the top of the score bar, wherever that is on this screen; when the banner has grown, the whole thing moves up so the POINTS line stays clear of the ground line.
      const th = (t.height * scale) / 2, below = multiplier > 1 ? 2 + bonus.height : 0, y = Math.min(this.hud.dy + 150, GB.View.line() - 8 - th - below);
      t.setY(y); bonus.setY(y + th + 2);
      scene.tweens.add({ targets: t, scale, duration: 140, ease: 'Back.easeOut' });
      const flames = this.flames(t, scale, heat, multiplier, sc.tiers.some(x => x.from === n));
      if (n === sc.min) this.streakStart(t, scale);
      const tierAt = sc.tiers.findIndex(x => x.from === n);   // the start of a streak and each new multiple is heard (a deeper, crackling-er whoosh as it climbs)
      if (tierAt >= 0 && scene.sfx && scene.sfx.streakStart) scene.sfx.streakStart(tierAt);
      if (!scene.time.delayedCall) return;   // (no timer: nothing to hide it with)
      this.streakTimer = scene.time.delayedCall(hideMs, () => scene.tweens.add({ targets: [t, bonus, ...flames], alpha: 0, duration: 250, onComplete: () => {
        t.setVisible(false); bonus.setVisible(false);
        flames.forEach(f => { scene.tweens.killTweensOf(f); f.setVisible(false); });
      } }));
    }

    /**
     * The streak just began: a happy kick, like the pop shake but a celebration. The screen jolts, the text wobbles and a gold glow ring of
     * gold sparks flies out from it.
     */
    streakStart(t, scale) {
      const scene = this.scene, bn = GB.CONFIG.streak.banner;
      if (!GB.Motion.on(scene)) return;
      scene.cameras.main.shake(bn.startShakeMs, bn.startShakeStrength);
      scene.tweens.add({ targets: t, angle: { from: -7, to: 0 }, duration: 380, ease: 'Elastic.easeOut' });
      GB.Effects.ensureGlow(scene);
      const ring = scene.add.image(t.x, t.y, 'fx/glow').setDepth(6.4).setBlendMode('ADD').setTint(bn.startGlow).setAlpha(0.85).setScale(0.3);
      scene.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
      GB.Effects.sparkle(scene, t.x, t.y, { count: 16, radius: Math.min(120, t.width * scale * 0.5), duration: 560, color: bn.startGlow });
    }

    /**
     * Fire behind the STREAK text: a wide red halo and a hot yellow core that flicker, taller and wider the longer the run (`heat` 0..1), in the colour of the
     * current multiple. A new multiple (`burst`) sends a big burst of flames up from the text; every other catch puffs a few (more with the heat).
     * Returns the two flame layers so the banner can fade them with the text.
     */
    flames(t, scale, heat, multiplier, burst) {
      const scene = this.scene, cf = GB.CONFIG.streak.fire, tiers = GB.CONFIG.streak.tiers;
      GB.Effects.ensureGlow(scene);
      if (!this.flameHalo) {
        this.flameHalo = scene.add.image(0, 0, 'fx/glow').setDepth(6.5).setBlendMode('ADD');
        this.flameCore = scene.add.image(0, 0, 'fx/glow').setDepth(6.6).setBlendMode('ADD');
      }
      const tier = GB.clamp(tiers.findIndex(x => x.x === multiplier), 0, cf.colors.length - 1), halo = this.flameHalo, core = this.flameCore;
      const w = t.width * scale, h = t.height * scale;
      [halo, core].forEach(f => { scene.tweens.killTweensOf(f); f.setVisible(true).setPosition(t.x, t.y - h * 0.1); });
      halo.setTint(cf.colors[tier]).setDisplaySize(w * (1.15 + 0.2 * heat), h * (1.7 + 0.8 * heat)).setAlpha(burst ? 0.95 : 0.5 + 0.15 * heat);
      core.setTint(cf.core).setDisplaySize(w * 0.95, h * (1.2 + 0.7 * heat)).setAlpha(0.5);
      [halo, core].forEach(f => scene.tweens.add({ targets: f, scaleY: f.scaleY * 1.14, scaleX: f.scaleX * 1.04, duration: 130 + Math.random() * 60, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
      if (burst) scene.tweens.add({ targets: halo, alpha: 0.6 + 0.15 * heat, duration: 500, ease: 'Quad.easeOut' });
      // Flames rising off the text: a burst at each new multiple, a few puffs on every other catch.
      const count = burst ? 16 + Math.round(10 * heat) : 2 + Math.round(6 * heat), colors = [cf.colors[tier], 0xffb02e, cf.core];
      for (let i = 0; i < count; i++) {
        const x = t.x + (Math.random() - 0.5) * w * 0.95, y = t.y + h * 0.15, rise = (burst ? 60 : 36) + Math.random() * (burst ? 70 : 44) + 30 * heat;
        const puff = scene.add.image(x, y, 'fx/glow').setDepth(6.7).setBlendMode('ADD').setTint(colors[i % 3]).setAlpha(0.9).setScale((burst ? 0.22 : 0.15) + Math.random() * 0.1);
        scene.tweens.add({
          targets: puff,
          x: x + (Math.random() - 0.5) * 26,
          y: y - rise,
          alpha: 0,
          scale: 0.03,
          duration: 420 + Math.random() * 380,
          ease: 'Quad.easeOut',
          onComplete: () => puff.destroy(),
        });
      }
      return [halo, core];
    }

    /** Hides what is left on screen (when the HUD is hidden on the home screen). */
    hide() {
      if (this.streakText) this.streakText.setVisible(false);
      if (this.bonusText) this.bonusText.setVisible(false);
      [this.flameHalo, this.flameCore].forEach(f => { if (f) { this.scene.tweens.killTweensOf(f); f.setVisible(false); } });
    }

    /** "New Best Time!" (kind 'time') or "New Best Score!" (kind 'score') slides in from the right edge, holds, and slides back out. If both are earned
     *  they come one after the other (the time first), never together.
     *  Suspense reveal: the corner card tray sits right of the points line, so both notices get their own line under the points, on the left. While the
     *  tray is on the screen they come out from behind it and go back behind it; with no tray they slide in from the right edge as usual.
     *  Otherwise they share the points row: the score one right after the points text, the time one right-aligned under the clock. */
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
      const ownLine = GB.cardSuspense(), left = ownLine || score;   // ownLine: both sit left-aligned on a line of their own, clear of the card tray
      const y = hud.points.y + hud.points.height / 2 + (ownLine ? hud.points.height + 2 : 0);   // the middle of the points line (or of the line under it)
      const t = GB.ui.text(scene, 0, y, score ? 'New Best Score!' : 'New Best Time!', {
        fontSize: n.size + 'px', fontStyle: 'bold', color, stroke: '#6b3a00', strokeThickness: 4,
      }).setOrigin(left ? 0 : 1, 0.5).setDepth(8);
      if (t.setShadow) t.setShadow(0, 0, color, 6, true, true);
      const rest = ownLine ? hud.points.x : score ? hud.points.x + hud.points.width + n.gap : width - margin;   // where it settles
      const edge = width + (left ? 0 : t.width) + 8;                                                         // fully past the right edge
      const offX = () => { const x = ownLine ? this.trayEdge() : null; return x === null ? edge : x; };    // where it comes from / goes back to: behind the tray, or the right edge
      const off = offX();
      t.x = off;
      if (off !== edge) t.setAlpha(0);
      const done = () => { t.destroy(); this.nextBest(); };
      if (!GB.Motion.on(scene)) {   // motion off: it just appears, holds and goes
        t.x = rest;
        scene.time.delayedCall(n.holdMs, done);
        return;
      }
      scene.tweens.add({ targets: t, x: rest, alpha: 1, duration: n.slideMs, ease: 'Cubic.easeOut', onComplete: () => {
        scene.tweens.add({ targets: t, alpha: 1, duration: n.holdMs, onComplete: () => {   // it holds; where it goes back to is read now, as the tray may have moved on
          const back = offX();
          scene.tweens.add({ targets: t, x: back, alpha: back !== edge ? 0 : 1, duration: n.slideMs, ease: 'Cubic.easeIn', onComplete: done });
        } });
      } });
    }

    /** The x just inside the left end of the card tray when it is on the screen (a notice can slide out from behind it), else null. */
    trayEdge() {
      const chips = this.scene.cardChips, tray = chips && chips.tray;
      if (!tray || !tray.visible || !chips.root.visible || chips.root.alpha < 0.2 || !tray.getBounds) return null;
      return tray.getBounds().x + 8;
    }

    /** Fade a text away (optionally drifting), then remove it. */
    fadeOut(text, { x = text.x, y = text.y, duration, delay }) {
      this.scene.tweens.add({ targets: text, alpha: 0, x, y, duration, delay, onComplete: () => text.destroy() });
    }
  }

  GB.ScoreFx = ScoreFx;
})(globalThis.GBlinko = globalThis.GBlinko || {});
