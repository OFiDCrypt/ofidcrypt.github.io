/**
 * LIFE EFFECTS: what the player sees when lives or the ball target change.
 *   LifeFx.gain(scene, x, y, ballKey, target)  +1 life, one fewer ball to win: a heart floats up; a glowing bouncy ball swells to normal
 *                                      size and is sucked into the Balls target number with a sparkle.
 *   LifeFx.loss(scene, x, y)           -1 life, one more ball to win: a skull squeezes in, swells and splits from the bottom along a
 *                                      Z-shaped crack; the halves swing open, fall and fade like a popped ball.
 * The skull is deliberately not a heart, so a lost life can never be mistaken for an extra one. The pictures are drawn in code into small
 * canvas textures (a whole icon, and its left and right halves cut along the crack), so there is no art to ship or swap. Where the scene
 * cannot make canvas textures (the Node tests), the effects do nothing. The matching sounds are Sound.lifeUp() and Sound.lifeLoss().
 */
(function (GB) {
  'use strict';

  const LifeFx = {
    /** Draws the heart and skull textures once. Returns false where canvas textures are not available. */
    ensureIcons(scene) {
      if (scene.textures.exists('fx/heart')) return true;
      if (!scene.textures.createCanvas) return false;
      const S = 96;
      const heart = ctx => {
        ctx.beginPath(); ctx.moveTo(48, 86);
        ctx.bezierCurveTo(8, 58, 6, 22, 28, 14); ctx.bezierCurveTo(40, 10, 48, 20, 48, 28);
        ctx.bezierCurveTo(48, 20, 56, 10, 68, 14); ctx.bezierCurveTo(90, 22, 88, 58, 48, 86); ctx.closePath();
      };
      const skull = ctx => {   // a round cranium with a narrower jaw
        ctx.beginPath(); ctx.moveTo(30, 62);
        ctx.bezierCurveTo(10, 50, 14, 8, 48, 8); ctx.bezierCurveTo(82, 8, 86, 50, 66, 62);
        ctx.lineTo(66, 84); ctx.quadraticCurveTo(66, 90, 60, 90); ctx.lineTo(36, 90); ctx.quadraticCurveTo(30, 90, 30, 84); ctx.closePath();
      };
      const paintHeart = ctx => {
        heart(ctx);
        const g = ctx.createLinearGradient(0, 10, 0, 88); g.addColorStop(0, '#ff6b8a'); g.addColorStop(1, '#d1103f');
        ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#6b0a25'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(28, 30, 8, 5, -0.7, 0, 6.3); ctx.fill();   // shine
      };
      const paintSkull = ctx => {
        skull(ctx);
        const g = ctx.createLinearGradient(0, 8, 0, 90); g.addColorStop(0, '#f6f1e4'); g.addColorStop(1, '#b3a98f');
        ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#2a1f33'; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.fillStyle = '#2a1f33';
        ctx.beginPath(); ctx.ellipse(36, 44, 9, 11, 0, 0, 6.3); ctx.fill();    // eyes
        ctx.beginPath(); ctx.ellipse(60, 44, 9, 11, 0, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(48, 54); ctx.lineTo(43, 66); ctx.lineTo(53, 66); ctx.closePath(); ctx.fill();   // nose
        ctx.lineWidth = 3; ctx.strokeStyle = '#2a1f33';
        [40, 48, 56].forEach(x => { ctx.beginPath(); ctx.moveTo(x, 74); ctx.lineTo(x, 88); ctx.stroke(); });       // teeth
      };
      // The Z crack: from the bottom up, jagged left-right, to the top.
      const zig = [[48, 96], [58, 74], [40, 60], [56, 44], [42, 28], [48, -2]];
      const half = left => ctx => {
        ctx.beginPath(); ctx.moveTo(left ? -2 : S + 2, 98);
        zig.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(left ? -2 : S + 2, -2); ctx.closePath(); ctx.clip();
      };
      [['fx/heart', paintHeart], ['fx/skull', paintSkull]].forEach(([key, paint]) => {
        [['', null], ['-l', half(true)], ['-r', half(false)]].forEach(([suffix, clip]) => {
          const tex = scene.textures.createCanvas(key + suffix, S, S);
          tex.context.save(); if (clip) clip(tex.context); paint(tex.context); tex.context.restore();
          tex.refresh();
        });
      });
      return true;
    },

    /**
     * +1 life and one fewer ball to win. A heart floats up and fades. A glowing bouncy ball (EXPB) swells to normal size, then is sucked
     * into the Balls target number (`target`, the text it reduces) in a fade of glow, with a puff of magic sparkles where it lands.
     * Without a target the ball simply floats up with the heart.
     */
    gain(scene, x, y, ballKey, target) {
      if (!LifeFx.ensureIcons(scene)) return;
      const fx = GB.Effects, size = GB.CONFIG.ball.displaySize;
      fx.glow(scene, x + 14, y - 18, 'rainbow');
      const heart = scene.add.image(x - 14, y - 18, 'fx/heart').setDisplaySize(24, 24).setDepth(8).setScale(0.1);
      scene.tweens.add({ targets: heart, scale: 24 / (heart.width || 96), duration: 160, ease: 'Back.easeOut' });
      scene.tweens.add({ targets: heart, y: y - 70, alpha: 0, duration: 800, delay: 250, ease: 'Sine.easeOut', onComplete: () => heart.destroy() });

      fx.ensureGlow(scene);
      const halo = scene.add.image(x + 14, y - 18, 'fx/glow').setDepth(8).setBlendMode('ADD').setScale(0.3).setTint(fx.hue(0.15));
      const ball = scene.add.image(x + 14, y - 18, ballKey).setDisplaySize(size * 0.5, size * 0.5).setDepth(9);
      const full = size / (ball.width || size);
      scene.tweens.add({ targets: ball, scale: full * 0.5, duration: 1 });   // (starts small)
      scene.tweens.add({ targets: ball, scale: full, y: y - 44, duration: 320, ease: 'Back.easeOut' });   // swells to regular size
      scene.tweens.add({ targets: halo, y: y - 44, scale: 0.42, duration: 320, ease: 'Back.easeOut' });
      scene.tweens.add({ targets: ball, angle: 360, duration: 1000 });
      const done = () => { ball.destroy(); halo.destroy(); };
      if (!target) {
        scene.tweens.add({ targets: [ball, halo], y: y - 80, alpha: 0, duration: 700, delay: 320, onComplete: done });
        return;
      }
      const tx = target.x + target.width / 2, ty = target.y + target.height / 2;
      scene.tweens.add({   // sucked into the number: speeds up, shrinks, the glow fades
        targets: ball, x: tx, y: ty, scale: full * 0.15, alpha: 0.2, duration: 520, delay: 480, ease: 'Cubic.easeIn',
        onComplete: () => { done(); fx.sparkle(scene, tx, ty); fx.glow(scene, tx, ty, 'rainbow'); },
      });
      scene.tweens.add({ targets: halo, x: tx, y: ty, scale: 0.12, alpha: 0, duration: 520, delay: 480, ease: 'Cubic.easeIn' });
    },

    /** -1 life: the skull cracks apart. */
    loss(scene, x, y) {
      if (!LifeFx.ensureIcons(scene)) return;
      const px = 30, base = px / 96, cy = y - 36;
      const icon = scene.add.image(x, cy, 'fx/skull').setDisplaySize(px, px).setDepth(8).setAlpha(0.95);
      scene.tweens.add({ targets: icon, scaleX: base * 0.6, scaleY: base * 1.12, duration: 200, ease: 'Sine.easeIn', onComplete: () => {   // squeezed in
        scene.tweens.add({ targets: icon, scaleX: base * 1.35, scaleY: base * 1.35, duration: 150, ease: 'Back.easeOut', onComplete: () => {   // swells
          icon.destroy();
          const L = scene.add.image(x, cy, 'fx/skull-l').setDisplaySize(px * 1.35, px * 1.35).setDepth(8).setOrigin(0.5, 0.1);   // hinged near the top
          const R = scene.add.image(x, cy, 'fx/skull-r').setDisplaySize(px * 1.35, px * 1.35).setDepth(8).setOrigin(0.5, 0.1);
          scene.tweens.add({ targets: L, angle: -38, x: x - 12, y: cy + 46, alpha: 0, scale: L.scale * 1.15, duration: 520, ease: 'Quad.easeIn', onComplete: () => L.destroy() });
          scene.tweens.add({ targets: R, angle: 38, x: x + 12, y: cy + 46, alpha: 0, scale: R.scale * 1.15, duration: 520, ease: 'Quad.easeIn', onComplete: () => R.destroy() });
        } });
      } });
    },
  };

  GB.LifeFx = LifeFx;
})(globalThis.GBlinko = globalThis.GBlinko || {});
