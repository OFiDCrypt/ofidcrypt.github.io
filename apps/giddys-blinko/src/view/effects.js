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
      GB.Effects.ensureGlow(scene);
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

    /** Draws the soft round glow texture once (used by glow, sparkle and the glowing life ball). */
    ensureGlow(scene) {
      if (scene.textures.exists('fx/glow')) return;
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      for (let i = 0; i < 24; i++) g.fillStyle(0xffffff, 0.07).fillCircle(64, 64, 64 - i * 2.5);
      g.generateTexture('fx/glow', 128, 128);
      g.destroy();
    },

    /** A burst of tiny rainbow sparkles that fly out from a point and fade (magic dust). */
    sparkle(scene, x, y, { count = 10, radius = 26, duration = 420, color = null, depth = 9 } = {}) {
      GB.Effects.ensureGlow(scene);
      if (GB.LiteMode) count = GB.LiteMode.count(scene, count);   // Lite mode's HALF sparkles
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.6, r = radius * (0.5 + Math.random() * 0.5);
        const dot = scene.add.image(x, y, 'fx/glow').setDepth(depth).setBlendMode('ADD').setScale(0.07 + Math.random() * 0.05).setTint(color === null ? GB.Effects.hue(i / count) : color);
        scene.tweens.add({
          targets: dot,
          x: x + Math.cos(a) * r,
          y: y + Math.sin(a) * r,
          alpha: 0,
          scale: 0.02,
          duration: duration * (0.7 + Math.random() * 0.5),
          ease: 'Quad.easeOut',
          onComplete: () => dot.destroy(),
        });
      }
    },

    /** Rainbow confetti (the EXPB colours) raining down the screen. */
    confetti(scene, { count = 70, duration = 2600 } = {}) {
      if (GB.LiteMode) count = GB.LiteMode.count(scene, count);
      const { width, height } = GB.CONFIG;
      for (let i = 0; i < count; i++) {
        const x = Math.random() * width, w = 5 + Math.random() * 5, h = 8 + Math.random() * 7;
        const piece = scene.add.rectangle(x, -GB.View.extra - 20 - Math.random() * 120, w, h, GB.Effects.hue(Math.random())).setDepth(9).setRotation(Math.random() * 6.28);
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

    /**
     * A ball lost to a hazard (spike or Armoured Bahbreh), made easy to spot: the ball flashes red and swells, a soft red glow blooms where it
     * was, a red ring shoots out from its edge and shards fly outward from the rim. `motion` false keeps just the flash and the glow.
     */
    pop(scene, sprite, motion = true) {
      const x = sprite.x, y = sprite.y, r = Math.max(8, sprite.displayWidth / 2), cfg = GB.CONFIG.pop;
      GB.Effects.ensureGlow(scene);
      sprite.setTintFill(cfg.flash);
      scene.tweens.add({ targets: sprite, scale: sprite.scale * 1.8, alpha: 0, duration: 220, onComplete: () => sprite.destroy() });
      const glow = scene.add.image(x, y, 'fx/glow').setDepth(7).setBlendMode('ADD').setTint(cfg.glow).setAlpha(cfg.glowAlpha).setScale(0.2);
      scene.tweens.add({ targets: glow, scale: (r * cfg.glowScale) / 128, alpha: 0, duration: cfg.glowMs, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
      if (!motion) return;
      const ring = scene.add.graphics().setDepth(8).setPosition(x, y);
      const grow = { t: 0 };
      scene.tweens.add({
        targets: grow, t: 1, duration: cfg.ringMs, ease: 'Cubic.easeOut', onComplete: () => ring.destroy(),
        onUpdate: () => { ring.clear().lineStyle(4 * (1 - grow.t) + 1, cfg.ring, 1 - grow.t).strokeCircle(0, 0, r + grow.t * cfg.ringReach); },
      });
      for (let i = 0; i < cfg.shards; i++) {   // from the edge of the ball, straight outwards
        const a = (i / cfg.shards) * Math.PI * 2 + Math.random() * 0.4, d = cfg.shardReach * (0.7 + Math.random() * 0.6);
        const shard = scene.add.rectangle(x + Math.cos(a) * r, y + Math.sin(a) * r, 9, 3, i % 2 ? cfg.shard : cfg.shardHot).setDepth(8).setRotation(a);
        scene.tweens.add({
          targets: shard, x: x + Math.cos(a) * (r + d), y: y + Math.sin(a) * (r + d), alpha: 0, scaleX: 0.3, duration: cfg.shardMs, ease: 'Quad.easeOut',
          onComplete: () => shard.destroy(),
        });
      }
    },

    /** Short text that floats up and fades, e.g. "+ Ball". */
    floatText(scene, x, y, message, { color = '#ffffff', size = 16, delay = 0 } = {}) {
      const label = GB.ui.text(scene, x, y, message, {
        fontSize: size + 'px', color, fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(6);
      const half = (label.width || 0) / 2 + 6;
      label.x = GB.clamp(x, half, GB.CONFIG.width - half);   // never cut off at the screen edge
      scene.tweens.add({ targets: label, y: y - 34, alpha: 0, duration: 800, delay, onComplete: () => label.destroy() });
    },

    /** A sprite wobbles side to side for `seconds`, as if something inside is trying to get out. Settles back upright. */
    shake(scene, sprite, seconds) {
      const step = 55, n = Math.max(2, Math.round(seconds * 1000 / step));
      sprite.setAngle(0);
      scene.tweens.add({ targets: sprite, angle: 7, duration: step, yoyo: true, repeat: n, ease: 'Sine.easeInOut', onStop: () => sprite.setAngle(0), onComplete: () => sprite.setAngle(0) });
    },

    /** A cartoon puff of smoke: a handful of soft white-grey clouds swell outwards and fade. */
    smoke(scene, x, y) {
      if (!scene.textures.exists('fx/puff')) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        for (let i = 0; i < 6; i++) g.fillStyle(0xffffff, 0.2).fillCircle(32, 32, 30 - i * 4);
        g.generateTexture('fx/puff', 64, 64);
        g.destroy();
      }
      const tints = [0xffffff, 0xe8e8f0, 0xd2d2dd];
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * 6.283 + Math.random() * 0.5, d = 6 + Math.random() * 10;
        const puff = scene.add.image(x, y, 'fx/puff').setDepth(9).setScale(0.25).setAlpha(0.9).setTint(tints[i % 3]);
        scene.tweens.add({
          targets: puff,
          x: x + Math.cos(a) * (d + 14),
          y: y + Math.sin(a) * (d + 8) - 10,
          scale: 0.7 + Math.random() * 0.4,
          alpha: 0,
          duration: 520 + Math.random() * 200,
          ease: 'Quad.easeOut',
          onComplete: () => puff.destroy(),
        });
      }
    },

    /**
     * A collected card appears face down, flips over, holds, then fades. How much fuss it makes depends on its rarity
     * (CONFIG.card.rarity): a common card shows a quiet white tag; an uncommon one is bigger with a pearl-blue aura and sparkles; a rare one is
     * the biggest, with a gold tag, a rainbow aura, a burst of sparkles and confetti.
     */
    cardReveal(scene, { backKey, faceKey, kind, isNew = false, x, top, w, h, dock = null }) {
      const st = GB.CONFIG.card.rarity[kind.rarity], fx = GB.Effects;
      w *= st.scale; h *= st.scale;
      let y = top + h / 2;   // the top edge stays put (under the timer) however big the rarity makes the card
      const dec = [];   // everything that must be cleaned up at the end
      let aura = null;
      if (st.aura !== null) {
        fx.ensureGlow(scene);
        aura = scene.add.image(x, y, 'fx/glow').setDepth(19).setBlendMode('ADD').setAlpha(0).setScale((w * 2.4) / 128);
        aura.setTint(st.aura === 'rainbow' ? fx.hue(0) : st.aura);
        dec.push(aura);
      }
      const card = scene.add.image(x, y, backKey).setDisplaySize(w, h).setDepth(20).setAlpha(0);
      // Two equal gaps: card edge to tag, and tag to name (both measured on the text's own box, `gap` game units).
      const gap = 3;
      const tag = GB.ui.text(scene, x, y + h / 2 + gap, st.tag, {
        fontSize: st.tagSize + 'px', color: st.color, fontStyle: 'bold', align: 'center', stroke: st.stroke, strokeThickness: 4,
      }).setOrigin(0.5, 0).setDepth(21).setAlpha(0);
      // The name and points hang from the tag's bottom edge (top-aligned, with a margin), so the two never overlap however big the tag is.
      const info = GB.ui.text(scene, x, tag.y + tag.height + gap, kind.name, {
        fontSize: '12px', color: st.pts, fontStyle: 'bold', align: 'center', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5, 0).setDepth(21).setAlpha(0);
      // Keep everything inside the screen with a margin: a big card beside the right edge slides left.
      const half = Math.max(w, tag.width, info.width) / 2, over = x + half - (GB.CONFIG.width - 8);
      if (over > 0) { x -= over; [aura, card, tag, info].forEach(o => { if (o) o.x -= over; }); }
      // A card the player did not have before wears a gold NEW! badge on its top corner.
      let badge = null;
      if (isNew) {
        badge = GB.ui
          .text(scene, x - w / 2 + 6, y - h / 2 + 8, 'NEW!', {
            fontSize: '13px',
            color: '#ffe36a',
            fontStyle: 'bold',
            stroke: '#7a1d00',
            strokeThickness: 4,
          })
          .setOrigin(0, 0.5)
          .setDepth(22)
          .setAlpha(0);
        badge.angle = -12;   // a little tilt
        dec.push(badge);
      }
      dec.push(card, tag, info);

      const show = GB.backShow ? GB.backShow(scene, card) : GB.CardBack.attach(scene, card);   // the back's light show: a sheen lights the hexagons and the logo fades in, then the card turns
      dec.push({ destroy: () => show.release(), scene });
      scene.tweens.add({ targets: card, alpha: 1, duration: 120, onComplete: () => show.play({ mode: 'glint', ms: GB.CONFIG.card.backShowMs, onDone: () => {   // 'glint': the finished back is on show from the first frame, the sheen sweeps over it (as in the collection); 'build' started dark and hid the logo
        const half = () => {
          show.turn();
          if (scene.sfx && scene.sfx.flip) scene.sfx.flip(true);   // the same flip sound as in the card collection
          card.setTexture(faceKey).setDisplaySize(w, h);
          show.release();
          tag.setAlpha(1); info.setAlpha(1);
          if (badge) { badge.setAlpha(1); badge.setScale(0.3); scene.tweens.add({ targets: badge, scale: 1, duration: 300, ease: 'Back.easeOut' }); }
          // The flip lands: the tag pops, and the fuss starts.
          tag.setScale(0.4); scene.tweens.add({ targets: tag, scale: 1, duration: 260, ease: 'Back.easeOut' });
          if (aura) {
            aura.setAlpha(st.auraAlpha);
            scene.tweens.add({ targets: aura, alpha: st.auraAlpha * 0.6, scale: aura.scale * 1.15, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
            if (st.aura === 'rainbow') { const hue = { t: 0 }; scene.tweens.add({ targets: hue, t: 40, duration: st.hold + 900, onUpdate: () => aura.setTint(fx.hue(hue.t * 0.15)) }); }
          }
          if (st.sparkles) fx.sparkle(scene, x, y, { count: st.sparkles, radius: Math.max(w, h) * 0.8, duration: 650, color: st.sparkleColor });
          if (st.confetti) fx.confetti(scene, { count: st.confetti, duration: 2000 });
        };
        const land = () => {
            fx.pointsSlam(scene, { kind, st, x, y: info.y + info.height + 4 });
            const cleanup = () => { dec.forEach(o => { scene.tweens.killTweensOf(o); o.destroy(); }); if (dock) { if (dock.prepare) dock.prepare(); if (dock.done) dock.done(); } };
            if (dock && dock.to && GB.Motion.on(scene)) {   // suspense: the card shrinks and flies to its chip by the timer while the rest fades
              scene.tweens.add({ targets: [tag, info, aura, badge].filter(Boolean), alpha: 0, delay: st.hold, duration: 260 });
              fx.flyTo(scene, card, { to: dock.to, onStart: dock.prepare, delay: st.hold + 120, duration: 480, onComplete: cleanup });   // the target is read at every frame: the slot moves when newer cards arrive
              return;
            }
            scene.tweens.add({
              targets: [card, tag, info, aura, badge].filter(Boolean), alpha: 0, delay: st.hold, duration: 300,
              onComplete: cleanup,
            });
        };
        // It turns over in 3D, the same way as in the collection and at the end of a game. Without WebGL: squeezed to nothing, then opened out again.
        const tilt = GB.CardTilt ? GB.CardTilt.attach(scene, card) : null;
        if (tilt) { tilt.turnOver({ ms: 320, half, done: land }); return; }
        scene.tweens.add({ targets: card, scaleX: 0, duration: 140, ease: 'Sine.easeIn', onComplete: () => {
          half();
          const full = card.scaleX;
          card.scaleX = 0;
          scene.tweens.add({ targets: card, scaleX: full, duration: 180, ease: 'Sine.easeOut', onComplete: land });
        } });
      } }) });
    },

    /**
     * Suspense: an uncommon or rare card is caught. Its back hangs where a common card's reveal does, in a gold-and-pearl edge, glints once,
     * and then, without turning over, shrinks into its slot in the tray (`dock.to()` is the slot, `dock.done()` runs when it lands).
     */
    heldPreview(scene, { backKey, x, top, w, h, dock = null }) {
      const y = top + h / 2, motion = GB.Motion.on(scene);
      const card = scene.add.image(x, y, backKey).setDisplaySize(w, h).setDepth(20).setAlpha(0);
      const edge = scene.add.graphics().setDepth(20.5).setAlpha(0);
      const keep = GB.heldEdge.attach(scene, edge, () => ({ x: card.x, y: card.y, w: card.displayWidth, h: card.displayHeight }), { lw: 3, r: 6, pad: 1.5 });
      const show = GB.backShow ? GB.backShow(scene, card) : GB.CardBack.attach(scene, card);
      const end = () => {
        keep.stop();
        show.release();
        [card, edge].forEach(o => {
          scene.tweens.killTweensOf(o);
          o.destroy();
        });
        if (dock) {
          if (dock.prepare) dock.prepare();
          if (dock.done) dock.done();
        }
      };
      if (!motion) { end(); return; }
      scene.tweens.add({ targets: [card, edge], alpha: 1, duration: 140, onComplete: () => show.play({ mode: 'glint', ms: GB.CONFIG.card.backShowMs * 0.5, onDone: () => {
        if (!dock || !dock.to) { scene.tweens.add({ targets: [card, edge], alpha: 0, duration: 260, onComplete: end }); return; }
        GB.Effects.flyTo(scene, card, { to: dock.to, onStart: dock.prepare, delay: 100, duration: 480, onFrame: () => keep.draw(), onComplete: end });   // the ring is redrawn on the card at every frame, so it never trails behind
      } }) });
    },

    /**
     * Fly `obj` (an image) to a place that is asked for again at every frame: `to()` gives { x, y, w, h }. A card heading for its slot in the tray therefore
     * follows the slot when it moves because newer cards have arrived. `onFrame` runs after each step (to redraw anything that has to stay on the card).
     */
    flyTo(scene, obj, { to, delay = 0, duration = 480, ease = 'Cubic.easeIn', onStart = null, onFrame = null, onComplete = null }) {
      const from = { x: obj.x, y: obj.y, w: obj.displayWidth, h: obj.displayHeight }, clock = { p: 0 };
      return scene.tweens.add({
        targets: clock, p: 1, delay, duration, ease,
        onStart: () => { if (onStart) onStart(); },   // the slot is taken only now, when the flight begins, so the tray fills in the order the cards arrive
        onUpdate: () => {
          if (!obj.scene) return;
          const t = to(), p = clock.p;
          obj.setPosition(from.x + (t.x - from.x) * p, from.y + (t.y - from.y) * p).setDisplaySize(from.w + (t.w - from.w) * p, from.h + (t.h - from.h) * p);
          if (onFrame) onFrame();
        },
        onComplete,
      });
    },

    /**
     * The card's points slam down from the top of the screen onto the spot under its name, in the rarity's colour (CONFIG.card.rarity[..].slam:
     * the rarer the card the bigger the number, the longer the drop and the harder the screen shakes as it lands). Then "+points" glides over to
     * the score and pops in the score area, in the same colour.
     */
    pointsSlam(scene, { kind, st, x, y }) {
      const sl = st.slam, text = `+${kind.points}`, motion = GB.Motion.on(scene), top = GB.View.top();
      const num = GB.ui.text(scene, x, top - 40, text, {
        fontSize: sl.size + 'px', color: st.pts, fontStyle: 'bold', align: 'center', stroke: '#000000', strokeThickness: Math.max(4, Math.round(sl.size / 6)),
      }).setOrigin(0.5, 0).setDepth(23).setScale(1.3);
      x = Math.min(x, GB.CONFIG.width - 8 - num.width / 2); num.x = x;   // a big number beside the right edge slides left to stay on screen
      const toScore = () => {
        const hud = scene.hud;
        const done = () => { num.destroy(); if (hud) hud.fx.points(kind.points, { color: st.pts }); };
        if (!hud) { scene.tweens.add({ targets: num, alpha: 0, duration: 250, onComplete: done }); return; }
        scene.tweens.add({ targets: num, x: 14 + num.width * 0.22, y: hud.dy + 66, scale: 0.55, duration: 480, delay: 380, ease: 'Cubic.easeInOut', onComplete: done });
      };
      scene.tweens.add({ targets: num, y, scale: 1, duration: sl.dropMs, ease: 'Quad.easeIn', onComplete: () => {
        if (scene.sfx && scene.sfx.slam) scene.sfx.slam(true, 0.8 + sl.size / 40);
        if (motion && sl.shake && scene.cameras && scene.cameras.main) scene.cameras.main.shake(120 + sl.size * 3, sl.shake);
        const bump = 1 + sl.size / 140;   // lands with a squash
        scene.tweens.add({ targets: num, scaleX: bump * 1.18, scaleY: 1 / bump, duration: 70, yoyo: true, ease: 'Quad.easeOut', onComplete: toScore });
        if (GB.Effects.sparkle) GB.Effects.sparkle(scene, x, y + sl.size / 2, { count: Math.round(sl.size / 6), radius: sl.size, duration: 450, color: st.sparkleColor || 0xffffff, depth: 24 });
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

    /** A quick swell, then back to the resting size with a little overshoot (a chest that has just been hit). */
    swell(scene, sprite, { scale = 1.28, up = 110, down = 260 } = {}) {
      scene.tweens.killTweensOf(sprite);
      if (!sprite.gbRest) sprite.gbRest = { x: sprite.scaleX, y: sprite.scaleY };
      const rest = sprite.gbRest;
      sprite.setScale(rest.x, rest.y);
      scene.tweens.add({
        targets: sprite,
        scaleX: rest.x * scale,
        scaleY: rest.y * scale,
        duration: up,
        ease: 'Quad.easeOut',
        onComplete: () =>
          scene.tweens.add({
            targets: sprite,
            scaleX: rest.x,
            scaleY: rest.y,
            duration: down,
            ease: 'Back.easeOut',
            onStop: () => sprite.setScale(rest.x, rest.y),
            onComplete: () => sprite.setScale(rest.x, rest.y),
          }),
        onStop: () => sprite.setScale(rest.x, rest.y),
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
})(globalThis.GBlinko = globalThis.GBlinko || {});
