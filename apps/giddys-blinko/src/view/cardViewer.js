/**
 * The card viewer: one collected card, looked at closely. Opened from the card collection (a tap on a card you own).
 *
 *   1. The BACK of the card waits (its light show plays) with a 5 second countdown and a finger that swipes across to show what to do. A swipe either way,
 *      a tap, or the end of the countdown turns the card over.
 *   2. The card's face shows with its name and points, and two fingers pinching apart show how to go full screen.
 *   3. Spread two fingers (or scroll the wheel, or double-tap) and the card grows smoothly to fill the screen with nothing drawn on top of it. Pinch
 *      back in to return to the small card. Swipe left or right to turn it over (face, back, face...). Swipe up and the card flies off the top of
 *      the screen, back to the collection.
 * Cleaning up is one call, close(), so the collection can drop the viewer at any moment.
 */
(function (GB) {
  'use strict';

  const SMALL = { w: 214, h: 300 }, COUNTDOWN = 5, IDLE_MS = 5000, SWIPE_PX = 45, UP_PX = 60, TAP_PX = 12;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = v => Math.min(1, Math.max(0, v));

  class CardViewer {
    /** `onClose` runs once the viewer has gone (the collection screen is underneath). */
    constructor(scene, theme, kind, count, { onClose, layer, origin } = {}) {
      this.origin = origin || null;   // where the tapped tile sits ({ x, y, w, h } in world units): the card grows out of it
      this.layer = layer || null;   // the collection screen underneath: it is blurred while the viewer is open (Trip Sheet's backdrop blur)
      this.scene = scene; this.theme = theme; this.kind = kind; this.count = count; this.onClose = onClose;
      this.objects = [];   // everything on screen, in the collection's `detail` list
      this.texts = [];     // text that belongs to the small card and fades away when it goes full screen
      this.pts = {};       // fingers currently down: id -> { sx, sy, x, y, t, noSwipe }
      this.pinch = null;
      this.state = { u: 0 };   // 0 = the small card, 1 = full screen; drawn by layout()
      this.side = 'back';      // which side is showing
      this.busy = false;       // true while a flip or the exit is running: gestures wait
      this.over = false;
      this.hintTweens = [];
      this.res = GB.RES || 1;
    }

    // ---- sizes and keys ----------------------------------------------------------------------------------------------------

    /** Where the card sits and how big it is at u (0 small .. 1 full screen), in world units. */
    frame(u) {
      const W = GB.CONFIG.width, shift = GB.View.shift();
      const full = { w: W, h: Math.round(W * SMALL.h / SMALL.w), y: GB.CONFIG.height / 2 + shift };
      const small = { w: SMALL.w, h: SMALL.h, y: 290 + shift };
      return { w: lerp(small.w, full.w, u), h: lerp(small.h, full.h, u), x: W / 2, y: lerp(small.y, full.y, u) };
    }

    keyFor(side) {
      const scene = this.scene;
      if (side === 'face') return GB.texKey(this.theme, this.kind.slot);
      return scene.textures.exists(GB.CardBack.fullKey) ? GB.CardBack.fullKey : GB.texKey(this.theme, 'cardBack');
    }

    // ---- building ------------------------------------------------------------------------------------------------------------

    open() {
      const scene = this.scene, kind = this.kind, f = this.frame(0), st = GB.CONFIG.card.rarity[kind.rarity];
      if (scene.sfx) scene.sfx.flip();
      if (scene.input && scene.input.addPointer && !scene.input.pointer2) scene.input.addPointer(1);   // a second finger, for the pinch

      this.shade = GB.ui.coverRect(scene, 0x000000, 0.5).setDepth(13).setInteractive();
      this.card = scene.add.image(f.x, f.y, GB.texKey(this.theme, 'cardBack')).setDisplaySize(f.w, f.h).setDepth(14);
      this.show = GB.CardBack.attach(scene, this.card);
      if (!(this.origin && GB.Motion.on(scene))) this.startBlur();   // when the card grows out of a tile the blur waits until it has turned over (it was glazing over the turn)

      this.tag = this.text(f.x, f.y - f.h / 2 - 24, st.tag, { fontSize: Math.round(st.tagSize * 1.2) + 'px', fontStyle: 'bold', color: st.color, stroke: st.stroke, strokeThickness: 4 }, 0);
      this.info = this.text(f.x, f.y + f.h / 2 + 34, `${kind.name}${this.count > 1 ? `  x${this.count}` : ''}\nPower ${kind.power}  \u00b7  Defense ${kind.defense}  \u00b7  ${kind.points} pts`, { fontSize: '15px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3 }, 0);
      this.label = this.text(f.x, f.y + f.h / 2 + 34, 'Swipe to turn the card over', { fontSize: '15px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3 }, 1);
      this.timer = this.text(f.x, f.y + f.h / 2 + 58, '', { fontSize: '13px', color: '#cfc4f0', stroke: '#000000', strokeThickness: 3 }, 1);
      this.objects = [this.shade, this.card, this.info, this.tag, this.label, this.timer];

      this.shade.on('pointerdown', p => this.down(p));
      this.shade.on('pointermove', p => this.move(p));
      this.shade.on('pointerup', p => this.up(p));
      this.shade.on('pointerupoutside', p => this.up(p));
      this.wheelHandler = (pointer, objs, dx, dy) => { if (!this.busy && dy) this.zoomTo(dy < 0 ? 1 : 0); };
      if (scene.input && scene.input.on) scene.input.on('wheel', this.wheelHandler);

      // The card grows out of the tile that was tapped (the tile has already dipped like a pressed button); the light show, hint and countdown start when it lands.
      const intro = !!(this.origin && GB.Motion.on(scene));
      const begin = () => {
        this.busy = false; this.layout();
        // The finished back turns and grows out with nothing flashing over it; once it has landed a sheen passes over it and it carries on glistening.
        // (Playing the dark-to-lit build during the turn made the turn show a blank dark card with a bright flash.)
        if (GB.Motion.on(scene)) this.show.play({ mode: intro ? 'glint' : 'build', ms: intro ? 1000 : 1100, onDone: () => this.startGlisten() });
        this.swipeHint(f);
        this.countdown();
      };
      const o = this.origin;
      if (intro) {
        this.busy = true;
        const k = { t: 0 }, from = { x: o.x, y: o.y, w: o.w, h: o.h };
        let blurred = false;
        // The tile shows the card's face: the card first turns over to its back where the tile is, then grows out to the middle already showing the back.
        const backKey = this.card.texture.key, faceKey = this.keyFor('face');
        let showing = null;
        const put = t => {
          const s0 = Math.min(1, t / 0.4), s = 0.5 - 0.5 * Math.cos(Math.PI * s0), z = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - 0.4) / 0.6)), 3);   // turn over first (the first 40%), then zoom
          const face = s < 0.5, m = Math.max(0.03, Math.abs(Math.cos(Math.PI * s))), lift = 0.94 + 0.14 * s;   // it lifts off the tile as it turns, so the turn shows against the tile underneath
          if (s0 >= 1 && !blurred) { blurred = true; this.startBlur(); }
          if (o.tile && o.tile.scene && this.count > 1) o.tile.setAlpha(1 - 0.45 * s * (1 - z));   // the pile underneath dims a little while the top card turns, then comes back
          if (showing !== face) { showing = face; this.card.setTexture(face ? faceKey : backKey); }
          this.card.setPosition(lerp(from.x, f.x, z), lerp(from.y, f.y, z)).setDisplaySize(lerp(from.w * lift, f.w, z) * m, lerp(from.h * lift, f.h, z));
          return z;
        };
        put(0);
        // A lone card lifts right out of its place (nothing is left behind); with copies, the pile stays.
        if (o.tile && o.tile.scene && this.count <= 1) o.tile.setAlpha(0);
        this.shade.setAlpha(0);
        this.texts.forEach(t => t.setAlpha(0));
        scene.tweens.add({ targets: k, t: 1, duration: 720, ease: 'Linear', onUpdate: () => { if (this.over || !this.card.scene) return; const z = put(k.t); this.shade.setAlpha(0.5 * Math.min(1, z * 1.6)); },
          onComplete: () => { if (this.over || !this.card.scene) return; put(1); this.shade.setAlpha(0.5); if (!blurred) { blurred = true; this.startBlur(); } if (o.tile && o.tile.scene && this.count > 1) o.tile.setAlpha(1); begin(); } });
      } else begin();
      return this.objects;
    }

    text(x, y, message, style, visible) {
      const t = GB.ui.text(this.scene, x, y, message, { color: '#ffffff', align: 'center', ...style }).setOrigin(0.5).setDepth(14);
      t.gbShow = visible;   // 1 = shown with the small card, 0 = hidden for now
      if (!visible) t.setAlpha(0);
      this.texts.push(t);
      return t;
    }

    /**
     * A finger pointer, the same hand as Trip Sheet's hints: a white hand with a dark outline, tilted 45 degrees, with a ring that spreads out from
     * its fingertip like a tap. `turned` points the second finger of a pinch the opposite way. tip(x, y, alpha) puts the fingertip at x, y.
     * Falls back to a plain dot if the hand picture cannot be drawn (no canvas).
     */
    finger(turned = false) {
      const scene = this.scene, key = GB.Hand.texture(scene), sgn = turned ? -1 : 1;
      const ring = scene.add.circle(0, 0, 9).setDepth(15);
      ring.setFillStyle(0x000000, 0); ring.setStrokeStyle(2, 0xffffff, 0.95);
      scene.tweens.add({ targets: ring, scale: { from: 0.5, to: 2.6 }, alpha: { from: 0.9, to: 0 }, duration: 1100, repeat: -1, delay: turned ? 300 : 0, ease: 'Quad.easeOut' });
      let hand = null;
      if (key) { hand = scene.add.image(0, 0, key).setDepth(16); hand.setDisplaySize(34, 34); hand.setFlipX(true); hand.setAngle(45 + (turned ? 180 : 0)); }
      else { hand = scene.add.circle(0, 0, 13, 0xffffff, 0.85).setDepth(16); }
      const objs = [ring, hand];
      this.objects.push(...objs); this.hintObjects = (this.hintObjects || []).concat(objs);
      return {
        objs,
        tip: (x, y, alpha = 1) => {
          hand.setPosition(key ? x - sgn * 9.8 : x, key ? y + sgn * 7.4 : y); hand.setAlpha(alpha);
          ring.setPosition(x, y);
          ring.gbAlpha = alpha;
        },
      };
    }

    /** A finger sliding across, the way to turn the card. */
    swipeHint(f) {
      const scene = this.scene, y = f.y + f.h / 2 + 108, finger = this.finger();
      const arrow = scene.add.graphics().setDepth(14); this.objects.push(arrow); this.hintObjects.push(arrow);
      arrow.lineStyle(3, 0xffffff, 0.3).beginPath().moveTo(f.x - 62, y).lineTo(f.x + 62, y).strokePath();
      const run = { t: 0 };
      this.hintTweens.push(run);
      finger.tip(f.x - 52, y, 0);
      scene.tweens.add({ targets: run, t: 1, duration: 1400, repeat: -1, ease: 'Linear', onUpdate: () => {
        if (this.over) return;
        const e = clamp01((run.t - 0.15) / 0.7), k = e * e * (3 - 2 * e), fade = Math.min(1, run.t * 8, (1 - run.t) * 8);
        finger.tip(f.x - 52 + 104 * k, y, fade);
      } });
    }

    /** Two fingers spreading apart, the way to go full screen. */
    pinchHint(f) {
      const scene = this.scene, y = f.y + f.h / 2 + 112, a = this.finger(), b = this.finger(true);
      const run = { t: 0 };
      this.hintTweens.push(run);
      this.pinchObjects = [...a.objs, ...b.objs];
      a.tip(f.x - 10, y + 6, 0); b.tip(f.x + 10, y - 6, 0);
      scene.tweens.add({ targets: run, t: 1, duration: 1500, repeat: -1, ease: 'Linear', onUpdate: () => {
        if (this.over) return;
        const e = clamp01((run.t - 0.15) / 0.6), k = e * e * (3 - 2 * e), d = 10 + 34 * k, fade = Math.min(1, run.t * 8, (1 - run.t) * 8);
        a.tip(f.x - d, y + d * 0.5, fade); b.tip(f.x + d, y - d * 0.5, fade);
      } });
      this.hint = this.text(f.x, f.y + f.h / 2 + 62, 'Spread two fingers to go full screen', { fontSize: '13px', color: '#cfc4f0', stroke: '#000000', strokeThickness: 3 }, 1);
      this.objects.push(this.hint);
    }

    clearHints() {
      (this.hintObjects || []).concat(this.pinchObjects || []).forEach(o => { if (o && o.scene) { this.scene.tweens.killTweensOf(o); o.destroy(); } });
      this.objects = this.objects.filter(o => o.scene);
      this.hintObjects = []; this.pinchObjects = [];
      this.hintTweens.forEach(t => this.scene.tweens.killTweensOf(t)); this.hintTweens = [];
    }

    // ---- backdrop blur and the glisten -----------------------------------------------------------------------------------------------

    /** Trip Sheet's backdrop blur: the screen behind softens (a light blur plus the dark shade) as the card comes up, a little more at full screen. */
    /**
     * Trip Sheet's backdrop blur, made cheap: the collection screen is drawn ONCE into a small picture (a third of the size) which is stretched back up
     * (smoothly, so it looks blurred) and faded in over the live screen. The old way blurred the live screen on every frame, which made the zoom stutter,
     * above all on phones with a lot of pixels. Where a small picture cannot be made, there is simply no blur.
     */
    startBlur() {
      const scene = this.scene, L = this.layer;
      this.blurState = { b: 0 };
      try {
        if (!L || !GB.Motion.on(scene) || !scene.add || !scene.add.renderTexture || !scene.cameras || !scene.cameras.main || !scene.cameras.main.worldView) return;
        const wv = scene.cameras.main.worldView, s = 0.5, w = Math.max(8, Math.ceil(wv.width * s)), h = Math.max(8, Math.ceil(wv.height * s));
        let plate = scene.add.renderTexture(wv.x, wv.y, w, h);
        plate.setOrigin(0, 0);
        const sx = L.scaleX, sy = L.scaleY;
        L.setScale(s);
        plate.draw(L, -wv.x * s, (L.y - wv.y) * s);   // the whole collection screen, small
        L.setScale(sx, sy);
        // Shrunk twice more, smoothly, so the writing melts into a soft blur instead of staying readable and blocky.
        for (let i = 0; i < 3; i++) {
          const next = scene.add.renderTexture(wv.x, wv.y, Math.max(8, Math.ceil(plate.width / 2)), Math.max(8, Math.ceil(plate.height / 2)));
          next.setOrigin(0, 0);
          if (plate.texture && plate.texture.setFilter && globalThis.Phaser) plate.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
          plate.setOrigin(0, 0).setScale(0.5);
          next.draw(plate, 0, 0);
          plate.destroy(); plate = next;
        }
        if (plate.texture && plate.texture.setFilter && globalThis.Phaser) plate.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);   // smooth when stretched, so it reads as a blur and not as blocks
        plate.setDisplaySize(wv.width, wv.height).setDepth(12.5).setAlpha(0);
        this.plate = plate;
        scene.tweens.add({ targets: this.blurState, b: 1, duration: 380, ease: 'Cubic.easeOut', onUpdate: () => this.setBlur(this.state.u) });
      } catch (e) { this.stopBlur(); }
    }

    setBlur(u = 0) {
      if (!this.plate || !this.plate.scene || !this.blurState) return;
      this.plate.setAlpha(Math.min(1, this.blurState.b * (1 + 0.15 * u)));
    }

    stopBlur() {
      if (this.blurState) this.scene.tweens.killTweensOf(this.blurState);
      if (this.plate) { try { this.plate.destroy(); } catch (e) { /* already gone */ } this.plate = null; }
    }

    /** The back glistens (Trip Sheet's profile-tile sheen) whenever it is the side showing. */
    startGlisten() {
      if (this.over || this.glow || this.side !== 'back' || !GB.Motion.on(this.scene)) return;
      const card = this.card, scene = this.scene, show = this.show;
      // The light show's last picture and the glisten's first one are not quite the same, so a copy of the old one melts away over the new one.
      let ghost = null;
      if (show && show.active && card.texture) {
        ghost = scene.add.image(card.x, card.y, card.texture.key).setDisplaySize(card.displayWidth, card.displayHeight).setAngle(card.angle).setDepth((card.depth || 14) + 0.5);
      }
      this.glow = GB.CardBack.glisten(scene, card);
      if (!this.glow.active) { this.glow = null; if (ghost) ghost.destroy(); return; }
      this.show = null; this.fadeShow = show;
      if (ghost) {
        this.objects.push(ghost);
        scene.tweens.add({ targets: ghost, alpha: 0, duration: 1600, ease: 'Sine.easeInOut', onComplete: () => {
          this.objects = this.objects.filter(o => o !== ghost); ghost.destroy(); show.release(); this.fadeShow = null;
        } });
      } else if (show) show.release();
      if (!this.busy) this.layout();
    }

    stopGlisten() { if (this.glow) { this.glow.release(); this.glow = null; } }

    // ---- the countdown on the back -------------------------------------------------------------------------------------------

    countdown() {
      const scene = this.scene, clock = { t: 0 };
      this.timerClock = clock;
      let shown = -1;
      this.timer.setText(`Turning over in ${COUNTDOWN}s`);
      scene.tweens.add({ targets: clock, t: 1, duration: COUNTDOWN * 1000, ease: 'Linear',
        onUpdate: () => {
          if (this.over || this.side !== 'back') return;
          const left = Math.max(1, Math.ceil(COUNTDOWN * (1 - clock.t)));
          if (left !== shown) { shown = left; this.timer.setText(`Turning over in ${left}s`); }
        },
        onComplete: () => { if (!this.over && this.side === 'back' && !this.busy) this.flip(1); } });
    }

    // ---- turning, zooming and leaving -------------------------------------------------------------------------------------------

    /** Turn the card over (dir = which way it tilts). Keeps the current size, and the card's own size when it lands. */
    flip(dir = 1) {
      if (this.busy || this.over) return;
      const scene = this.scene, card = this.card, firstFlip = !this.turned;
      this.busy = true; this.turned = true;
      scene.tweens.killTweensOf(this.timerClock || {});
      if (scene.sfx) scene.sfx.flip();
      scene.tweens.add({ targets: card, scaleX: 0, angle: dir * 6, duration: 150, ease: 'Sine.easeIn', onComplete: () => {
        if (this.over || !card.scene) return;
        if (this.show) { if (firstFlip && GB.Motion.on(scene)) this.show.turn(); this.show.release(); this.show = null; }
        this.stopGlisten();
        this.side = this.side === 'back' ? 'face' : 'back';
        card.setTexture(this.keyFor(this.side));
        const f = this.frame(this.state.u);
        card.setDisplaySize(f.w, f.h);
        const full = card.scaleX; card.scaleX = 0;
        scene.tweens.add({ targets: card, scaleX: full, angle: 0, duration: 210, ease: 'Back.easeOut', onComplete: () => {
          this.busy = false;
          this.layout();
          this.startGlisten();
          this.armIdle();
        } });
        if (firstFlip) this.afterFirstFlip();
      } });
    }

    /** Five quiet seconds with the face showing and nobody touching: a small card goes back to its place, a full-screen one is swept away. Every touch starts the five seconds again. */
    armIdle() {
      const scene = this.scene;
      if (this.over || !this.turned) return;
      if (this.idleClock) scene.tweens.killTweensOf(this.idleClock);
      const clock = this.idleClock = { t: 0 };
      scene.tweens.add({ targets: clock, t: 1, duration: IDLE_MS, ease: 'Linear', onComplete: () => {
        if (this.over || this.idleClock !== clock) return;
        if (this.busy || this.fingers().length) { this.armIdle(); return; }
        if (this.state.u < 0.5) this.putBack(); else this.fly(-1);
      } });
    }

    /** The small face is up: its name shows and the pinch hint starts. */
    afterFirstFlip() {
      this.clearHints();
      this.label.gbShow = 0; this.timer.gbShow = 0; this.info.gbShow = 1; this.tag.gbShow = 1;
      this.layout();
      this.pinchHint(this.frame(0));
    }

    /**
     * Trip Sheet's profile spin: a fast flick sends the card spinning like a coin (five turns, slowing down), and it lands with its face to you.
     * The picture is a flat card, so the turn is drawn by squeezing its width with the cosine of the angle (face and back alternate each half
     * turn) and darkening it as it goes edge-on.
     */
    spin(dir = 1) {
      if (this.busy || this.over) return;
      const scene = this.scene, card = this.card, first = !this.turned, start = this.side, other = start === 'back' ? 'face' : 'back';
      this.busy = true; this.turned = true;
      scene.tweens.killTweensOf(this.timerClock || {});
      card.setTexture(this.keyFor(start));   // a plain picture first: the light-show canvases are thrown away next and must not be on the card
      { const fr0 = this.frame(this.state.u); card.setDisplaySize(fr0.w, fr0.h); }
      this.stopGlisten();
      if (this.show) { this.show.release(); this.show = null; }
      if (first) this.afterFirstFlip();
      const total = dir * (1800 + (start === 'back' ? 180 : 0)), run = { a: 0 };   // always an odd or even number of half turns that ends on the face
      let side = start, crossings = 0, baseX = card.scaleX, baseY = card.scaleY;   // (read after the picture above is in place)
      const f = () => this.frame(this.state.u);
      const motion = GB.Motion.on(scene);
      const apply = a => {
        const rad = a * Math.PI / 180, c = Math.abs(Math.cos(rad)), n = Math.floor((Math.abs(a) + 90) / 180);
        const want = n % 2 === 0 ? start : other;
        if (want !== side) {
          side = want; card.setTexture(this.keyFor(side)); const fr = f(); card.setDisplaySize(fr.w, fr.h); baseX = card.scaleX; baseY = card.scaleY;
          if (n !== crossings) { crossings = n; if (scene.sfx && n % 2 === 1) scene.sfx.flip(); if (motion && GB.Effects) GB.Effects.sparkle(scene, card.x, card.y, { count: 3, radius: card.displayHeight * 0.3, duration: 360, color: 0xffe27a, depth: 16 }); }
        }
        card.scaleX = baseX * Math.max(0.003, c);
        card.scaleY = baseY * (1 + 0.04 * Math.abs(Math.sin(rad)));   // the near edge looms a little
        const g = Math.round(255 * (0.5 + 0.5 * c)); card.setTint((g << 16) | (g << 8) | g);   // edge-on is in shadow
      };
      const bez = (x1, y1, x2, y2) => t => { let lo = 0, hi = 1, m = t; for (let i = 0; i < 24; i++) { m = (lo + hi) / 2; const x = 3 * (1 - m) * (1 - m) * m * x1 + 3 * (1 - m) * m * m * x2 + m * m * m; if (x < t) lo = m; else hi = m; } return 3 * (1 - m) * (1 - m) * m * y1 + 3 * (1 - m) * m * m * y2 + m * m * m; };
      if (scene.sfx) scene.sfx.flip();
      scene.tweens.add({ targets: run, a: total, duration: 1700, ease: bez(0.12, 0.62, 0.32, 1), onUpdate: () => { if (!this.over && card.scene) apply(run.a); }, onComplete: () => {
        if (this.over || !card.scene) return;
        this.side = 'face'; card.setTexture(this.keyFor('face')); card.clearTint();
        const fr = f(); card.setDisplaySize(fr.w, fr.h);
        const rx = card.scaleX, ry = card.scaleY;
        if (motion && GB.Effects) GB.Effects.sparkle(scene, card.x, card.y, { count: 16, radius: card.displayWidth * 0.55, duration: 600, color: 0xffe27a, depth: 16 });
        scene.tweens.add({ targets: card, scaleY: ry * 0.95, duration: 90, yoyo: true, ease: 'Sine.easeOut', onComplete: () => { card.setScale(rx, ry); this.busy = false; this.layout(); } });
      } });
    }

    /** Draw the card, its shade and its text for how far (u) it has grown. */
    layout() {
      const u = this.state.u, f = this.frame(u);
      if (!this.card || !this.card.scene) return;
      if (!this.busy) this.card.setPosition(f.x, f.y).setDisplaySize(f.w, f.h);
      else this.card.setPosition(f.x, f.y);
      this.shade.setAlpha(lerp(0.5, 0.9, u));
      this.setBlur(u);
      const small = this.frame(0), rest = 1 - clamp01(u * 2.2);   // the text is gone before the card is half way
      this.texts.forEach(t => { if (t.scene) t.setAlpha(t.gbShow ? rest : 0); });
      this.tag.setPosition(small.x, small.y - small.h / 2 - 24);
      this.info.setPosition(small.x, small.y + small.h / 2 + 34);
      (this.pinchObjects || []).forEach(o => o.setVisible(u < 0.05));
    }

    /** Smoothly to small (0) or full screen (1). */
    zoomTo(to) {
      if (this.busy || this.over || this.side === 'back' && !this.turned) return;
      if (to === this.target) return;
      this.target = to;
      const scene = this.scene, from = this.state.u, ms = 150 + 330 * Math.abs(to - from);
      if (to === 1 && this.hint) { this.clearHints(); this.objects = this.objects.filter(o => o !== this.hint); this.texts = this.texts.filter(t => t !== this.hint); this.hint.destroy(); this.hint = null; }
      this.busy = false;
      scene.tweens.add({ targets: this.state, u: to, duration: ms, ease: 'Cubic.easeOut', onUpdate: () => this.layout(), onComplete: () => { this.state.u = to; this.layout(); this.armIdle(); } });
    }

    /** The card flies off the top of the screen and the viewer closes. */
    fly(dir = -1) {   // -1 off the top of the screen, 1 off the bottom
      if (this.busy || this.over) return;
      this.busy = true;
      const scene = this.scene, card = this.card;
      if (scene.sfx) scene.sfx.flip();
      if (GB.Motion.on(scene)) GB.Effects.sparkle(scene, card.x, card.y, { count: 12, radius: card.displayWidth * 0.5, duration: 500, color: 0xffe27a, depth: 16 });
      this.texts.forEach(t => t.setAlpha(0));
      this.clearHints();
      if (this.blurState) scene.tweens.add({ targets: this.blurState, b: 0, duration: 420, ease: 'Quad.easeIn', onUpdate: () => this.setBlur(this.state.u) });
      scene.tweens.add({ targets: card, y: dir < 0 ? -GB.View.extra - card.displayHeight : GB.CONFIG.height + GB.View.shift() + GB.View.extra + card.displayHeight, angle: (Math.random() < 0.5 ? -1 : 1) * 7, duration: 420, ease: 'Cubic.easeIn' });
      scene.tweens.add({ targets: this.shade, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: () => this.close() });
    }

    /** From the small card: the card goes back where it came from (shrinks to its tile and turns face up), instead of flying off. */
    putBack() {
      const o = this.origin, scene = this.scene;
      if (this.busy || this.over) return;
      if (!o || !GB.Motion.on(scene) || !this.card.scene) { this.fly(-1); return; }
      this.busy = true;
      if (scene.sfx) scene.sfx.flip();
      const card = this.card, from = { x: card.x, y: card.y, w: card.displayWidth, h: card.displayHeight }, wasBack = this.side === 'back', faceKey = this.keyFor('face');
      const shade0 = this.shade.alpha, k = { t: 0 };
      this.texts.forEach(t => t.setAlpha(0));
      this.clearHints();
      let swapped = false;
      if (this.blurState) scene.tweens.add({ targets: this.blurState, b: 0, duration: 560, ease: 'Quad.easeIn', onUpdate: () => this.setBlur(this.state.u) });
      scene.tweens.add({ targets: k, t: 1, duration: 560, ease: 'Linear',
        onUpdate: () => {
          if (this.over || !card.scene) return;
          const t = k.t, z = 1 - Math.pow(1 - Math.min(1, t / 0.65), 3), s = wasBack ? Math.min(1, Math.max(0, (t - 0.65) / 0.35)) : 0;
          const m = wasBack ? Math.max(0.03, Math.abs(Math.cos(Math.PI * s))) : 1;
          if (wasBack && s >= 0.5 && !swapped) { swapped = true; card.setTexture(faceKey); this.stopGlisten(); }
          card.setPosition(lerp(from.x, o.x, z), lerp(from.y, o.y, z)).setDisplaySize(lerp(from.w, o.w, z) * m, lerp(from.h, o.h, z));
          this.shade.setAlpha(shade0 * (1 - t));
        },
        onComplete: () => { if (!this.over) this.close(); } });
    }

    close() {
      if (this.over) return;
      this.over = true;
      const scene = this.scene;
      if (this.show) { this.show.release(); this.show = null; }
      if (this.fadeShow) { this.fadeShow.release(); this.fadeShow = null; }
      this.stopGlisten(); this.stopBlur();
      if (scene.input && scene.input.off && this.wheelHandler) scene.input.off('wheel', this.wheelHandler);
      [this.state, this.timerClock, this.idleClock, ...this.hintTweens].forEach(o => { if (o) scene.tweens.killTweensOf(o); });
      this.objects.forEach(o => { if (o && o.scene !== undefined) { scene.tweens.killTweensOf(o); o.destroy(); } });
      this.objects = []; this.texts = [];
      if (this.origin && this.origin.tile && this.origin.tile.scene) this.origin.tile.setAlpha(1);
      if (this.onClose) this.onClose();
    }

    // ---- fingers ------------------------------------------------------------------------------------------------------------------

    fingers() { return Object.values(this.pts); }

    spread() {
      const [a, b] = this.fingers();
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }

    down(p) {
      if (this.over) return;
      this.armIdle();
      this.pts[p.id] = { sx: p.x, sy: p.y, x: p.x, y: p.y, t: Date.now(), noSwipe: false };
      if (this.fingers().length === 2 && !this.busy && (this.turned || this.side === 'face')) {
        this.fingers().forEach(f => { f.noSwipe = true; });
        this.scene.tweens.killTweensOf(this.state);
        this.pinch = { d0: Math.max(10, this.spread()), u0: this.state.u };
        this.target = undefined;
      }
    }

    move(p) {
      const f = this.pts[p.id];
      if (!f) return;
      f.x = p.x; f.y = p.y;
      const nowT = Date.now(); (f.h = f.h || []).push([p.x, nowT]); while (f.h.length > 2 && nowT - f.h[0][1] > 120) f.h.shift();   // the last ~100 ms of the finger, for the flick speed
      if (this.pinch && this.fingers().length >= 2) {
        const ratio = this.spread() / this.pinch.d0, k = this.pinch.u0 >= 0.5 ? 2 : 1;
        this.state.u = clamp01(this.pinch.u0 + (ratio - 1) * k);
        this.layout();
      }
    }

    up(p) {
      const f = this.pts[p.id];
      if (!f) return;
      delete this.pts[p.id];
      this.armIdle();
      if (this.pinch) {   // a pinch ends when the first finger lifts: it settles on whichever end is nearer to where it was heading
        const { u0 } = this.pinch; this.pinch = null;
        this.fingers().forEach(o => { o.noSwipe = true; });
        const to = u0 >= 0.5 ? (this.state.u < 0.7 ? 0 : 1) : (this.state.u > 0.3 ? 1 : 0);
        this.target = undefined; this.zoomTo(to);
        return;
      }
      if (f.noSwipe || this.busy) return;
      const dx = (p.x - f.sx) / this.res, dy = (p.y - f.sy) / this.res;
      const now = Date.now(), dt = Math.max(1, now - f.t), px = Math.abs(dx) * 1.09;   // game units to roughly screen pixels
      // Flick speed is the average over the swipe, or the speed of its last ~100 ms (phones report touches at different rates, and a thumb speeds up at the end).
      const last = (f.h || []).find(q => now - q[1] <= 100), recent = last && now - last[1] >= 12 ? Math.abs(p.x - last[0]) / this.res * 1.09 / (now - last[1]) : 0;
      const ease = dx < 0 ? 0.8 : 1;   // a swipe to the left is awkward for a right thumb, so it needs a little less
      if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
        // Trip Sheet's profile picture rule, tuned: a hard, fast flick spins the card like a coin; a slower swipe just turns it.
        if (px >= 140 * ease && (px / dt > 2.0 * ease || recent > 2.6 * ease) && dt < 800) this.spin(dx < 0 ? 1 : -1); else this.flip(dx < 0 ? 1 : -1);
        return;
      }
      if (Math.abs(dy) >= UP_PX && Math.abs(dy) > Math.abs(dx)) { if (this.state.u < 0.5) this.putBack(); else this.fly(dy < 0 ? -1 : 1); return; }   // small card: back where it came from; full screen: off the screen
      if (Math.abs(dx) < TAP_PX && Math.abs(dy) < TAP_PX) this.tap();
    }

    /** A tap: turns the back over right away; on the small card it closes the viewer (a double tap zooms). Full screen ignores it. */
    tap() {
      const now = Date.now();
      if (this.side === 'back' && !this.turned) { this.flip(1); return; }
      if (this.state.u > 0.5) { this.lastTap = 0; return; }
      if (this.lastTap && now - this.lastTap < 320) { this.lastTap = 0; this.zoomTo(1); return; }
      this.lastTap = now;
      const later = () => { if (!this.over && this.lastTap === now && this.state.u < 0.5) this.putBack(); };
      if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(330, later); else later();
    }
  }

  GB.CardViewer = CardViewer;
})(globalThis.GBlinko = globalThis.GBlinko || {});
