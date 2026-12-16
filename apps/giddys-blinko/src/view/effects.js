/** Small one-shot animations. Each takes a sprite (or position) and cleans it up when done. */
(function (GB) {
  'use strict';

  GB.Effects = {
    /** Shrink and fade a sprite into the hero. */
    absorb(scene, sprite, target, { lift = 8, duration = 160, ease = 'Quad.easeIn' } = {}) {
      scene.tweens.add({
        targets: sprite, x: target.x, y: target.y - lift, scale: sprite.scale * 0.2, alpha: 0, duration, ease,
        onComplete: () => sprite.destroy(),
      });
    },

    /**
     * A soft coloured flash where something is collected. color is a number, or 'rainbow' to cycle through every hue.
     */
    glow(scene, x, y, color = 0xffffff) {
      if (!scene.textures.exists('fx/glow')) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        for (let i = 0; i < 24; i++) g.fillStyle(0xffffff, 0.07).fillCircle(64, 64, 64 - i * 2.5);
        g.generateTexture('fx/glow', 128, 128);
        g.destroy();
      }
      const rainbow = color === 'rainbow';
      const tint = c => c;
      const sprite = scene.add.image(x, y, 'fx/glow').setDepth(7).setBlendMode('ADD').setAlpha(0.95).setScale(0.12);
      sprite.setTint(rainbow ? GB.Effects.hue(0) : tint(color));
      const state = { t: 0 };
      scene.tweens.add({
        targets: sprite, scale: 0.55, alpha: 0, duration: 380, ease: 'Quad.easeOut',
        onUpdate: () => { if (rainbow) { state.t += 0.06; sprite.setTint(GB.Effects.hue(state.t)); } },
        onComplete: () => sprite.destroy(),
      });
    },

    /** Rainbow confetti (the EXPB colours) raining down the screen. */
    confetti(scene, { count = 70, duration = 2600 } = {}) {
      const { width, height } = GB.CONFIG;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * width, w = 5 + Math.random() * 5, h = 8 + Math.random() * 7;
        const piece = scene.add.rectangle(x, -20 - Math.random() * 120, w, h, GB.Effects.hue(Math.random())).setDepth(9).setRotation(Math.random() * 6.28);
        scene.tweens.add({
          targets: piece, x: x + (Math.random() - 0.5) * 120, y: height + 30, rotation: piece.rotation + (Math.random() - 0.5) * 12,
          duration: duration * (0.7 + Math.random() * 0.6), delay: Math.random() * 500, ease: 'Sine.easeIn',
          onComplete: () => piece.destroy(),
        });
      }
    },

    /** A fully bright colour for hue h (0..1 wraps), as a 0xRRGGBB number. */
    hue(h) {
      const f = n => { const k = (n + h * 6) % 6; return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)))); };
      return (f(5) << 16) | (f(3) << 8) | f(1);
    },

    /** Swell and fade, used when a hazard pops a ball. */
    pop(scene, sprite) {
      scene.tweens.add({
        targets: sprite, scale: sprite.scale * 1.8, alpha: 0, duration: 180,
        onComplete: () => sprite.destroy(),
      });
    },

    /** Short text that floats up and fades, e.g. "+ Ball". */
    floatText(scene, x, y, message) {
      const label = GB.ui.text(scene, x, y, message, {
        fontFamily: 'sans-serif', fontSize: '16px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(6);
      const half = (label.width || 0) / 2 + 6;
      label.x = GB.clamp(x, half, GB.CONFIG.width - half);   // never cut off at the screen edge
      scene.tweens.add({ targets: label, y: y - 34, alpha: 0, duration: 800, onComplete: () => label.destroy() });
    },

    /** A card appears face down, flips over to show its face, holds, then fades. */
    cardReveal(scene, { backKey, faceKey, label, x, y, w, h }) {
      const card = scene.add.image(x, y, backKey).setDisplaySize(w, h).setDepth(20).setAlpha(0);
      const text = GB.ui.text(scene, x, y + h / 2 + 14, label, {
        fontFamily: 'sans-serif', fontSize: '12px', color: '#ffe9a8', fontStyle: 'bold', align: 'center', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(21).setAlpha(0);

      scene.tweens.add({ targets: card, alpha: 1, duration: 120, onComplete: () => {
        scene.tweens.add({ targets: card, scaleX: 0, duration: 140, ease: 'Sine.easeIn', onComplete: () => {
          card.setTexture(faceKey).setDisplaySize(w, h);
          const full = card.scaleX;
          card.scaleX = 0;
          text.setAlpha(1);
          scene.tweens.add({ targets: card, scaleX: full, duration: 180, ease: 'Sine.easeOut', onComplete: () => {
            scene.tweens.add({
              targets: [card, text], alpha: 0, delay: 1100, duration: 300,
              onComplete: () => { card.destroy(); text.destroy(); },
            });
          } });
        } });
      } });
    },

    /**
     * Squash-and-stretch on a sprite. Always squashes from the sprite's resting size, which is remembered the first time:
     * a squash that is cut off by the next catch (a crate gives 10 balls at once) must never leave the sprite a little
     * fatter or flatter than before, or repeated catches would slowly stretch the character out of shape.
     */
    squash(scene, sprite, { x = 1.1, y = 0.92, duration = 80, repeat = 0 } = {}) {
      scene.tweens.killTweensOf(sprite);
      if (!sprite.gbRest) sprite.gbRest = { x: sprite.scaleX, y: sprite.scaleY };
      const rest = sprite.gbRest;
      sprite.setScale(rest.x, rest.y);
      scene.tweens.add({
        targets: sprite, scaleX: rest.x * x, scaleY: rest.y * y, duration, yoyo: true, repeat, ease: 'Sine.easeOut',
        onStop: () => sprite.setScale(rest.x, rest.y), onComplete: () => sprite.setScale(rest.x, rest.y),
      });
    },

    /** Lift, grow and fade a sprite, then remove it. */
    fadeAway(scene, sprite) {
      scene.tweens.add({
        targets: sprite, y: sprite.y - 16, scale: sprite.scale * 1.3, alpha: 0, duration: 220,
        onComplete: () => sprite.destroy(),
      });
    },
  };
})(globalThis.GB = globalThis.GB || {});
