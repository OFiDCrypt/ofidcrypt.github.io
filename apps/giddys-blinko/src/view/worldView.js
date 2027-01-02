/**
 * Draws a simulation World with Phaser sprites and plays effects for its events.
 * It only reads the world; it never changes game state.
 */
(function (GB) {
  'use strict';

  const GRAB = { lift: 10, duration: 140, ease: 'Linear' };   // coins and cards

  class WorldView {
    constructor(scene, world, theme) {
      this.scene = scene;
      this.world = world;
      this.theme = theme;
      const cfg = GB.CONFIG, art = cfg.art;
      const add = scene.add;
      this.key = slot => GB.texKey(theme, slot);
      this.statics = [];
      const keep = o => { this.statics.push(o); return o; };

      world.platforms.forEach(p => {
        if (theme.images.platform) keep(add.image(p.x, p.y, this.key('platform')).setDisplaySize(p.w * art.platformScaleX, p.h * art.platformScaleY));
        else keep(add.rectangle(p.x, p.y, p.w, p.h, theme.colors.solid));
      });
      // A theme's own bar and spike pictures are drawn at art.objectArtScale art pixels per game pixel (the level builder's kit); the drawn metal ones are already game-sized.
      const objectScale = slot => (theme.images[slot] ? 1 / (art.objectArtScale || 4) : 1);
      this.barSprites = world.bars.map(b => keep(add.image(b.x, b.y, this.key('bar')).setScale(objectScale('bar'))));
      this.spikeSprites = world.spikes.map(s => keep(add.image(s.x, s.y, this.key('spike')).setScale(objectScale('spike'))));

      this.streak = new GB.StreakTracker();   // only for how the banner looks; the count comes from the world
      this.hero = new GB.HeroView(scene, world.hero, theme);
      this.ballSize = cfg.ball.displaySize;
    }

    get heroSprite() { return this.hero.sprite; }
    get baseSprite() { return this.hero.base; }
    get shadow() { return this.hero.shadow; }
    catchPoint() { return this.hero.catchPoint(); }

    /** Remove the scenery sprites (when the theme changes). Call clearDynamic() first. */
    destroy() { this.statics.forEach(o => o.destroy()); this.statics = []; this.hero.destroy(); }

    /** Call just before each simulation step: remembers where everything was, so drawing can blend. */
    capture() {
      const w = this.world;
      this.prevHeroX = w.hero.x;
      w.bars.forEach(e => { e.pa = e.rotation; });
      w.spikes.forEach(e => { e.px = e.x; e.py = e.y; e.pa = e.rotation; });
      [w.balls, w.coins, w.cards, w.sheep].forEach(list => list.forEach(e => { e.px = e.x; e.py = e.y; e.pa = e.angle; }));
    }

    /**
     * Make every sprite match the world. Call once per frame. alpha (0..1) is how far
     * we are between the last two simulation steps; blending by it keeps motion smooth
     * on displays whose refresh rate is not a clean multiple of the step (90 or 120 Hz).
     */
    sync(alpha = 1) {
      const w = this.world, scene = this.scene, cfg = GB.CONFIG;
      const lerp = (from, to) => (from === undefined || Math.abs(to - from) > 80 ? to : from + (to - from) * alpha);
      const lerpAngle = (from, to) => {
        if (from === undefined) return to;
        let d = to - from;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        return from + d * alpha;
      };
      const place = (e, view) => view.setPosition(lerp(e.px, e.x), lerp(e.py, e.y));

      const heroX = lerp(this.prevHeroX, w.hero.x);
      this.hero.update(heroX, w);

      w.bars.forEach((b, i) => this.barSprites[i].setRotation(lerpAngle(b.pa, b.rotation)));
      w.spikes.forEach((s, i) => this.spikeSprites[i].setPosition(lerp(s.px, s.x), lerp(s.py, s.y)).setRotation(lerpAngle(s.pa, s.rotation)));

      this.stepFire();
      w.balls.forEach(b => {
        if (!b.view) b.view = scene.add.image(b.x, b.y, this.key('ball')).setDisplaySize(this.ballSize, this.ballSize);
        place(b, b.view).setRotation(lerpAngle(b.pa, b.angle));
        if (this.fire > 0) this.fireGlow(b);
      });
      w.coins.forEach(c => {
        if (!c.view) c.view = scene.add.image(c.x, c.y, this.key(c.kind.slot)).setDisplaySize(cfg.coin.displaySize, cfg.coin.displaySize);
        place(c, c.view).setRotation(lerpAngle(c.pa, c.angle));
      });
      w.cards.forEach(c => {
        if (!c.view) {   // a card falls face down, glistening like the card collection's backs until it is caught and flips
          c.view = scene.add.image(c.x, c.y, this.key('cardBack')).setDisplaySize(cfg.card.displayW, cfg.card.displayH);
          c.backGlow = GB.CardBack.glisten(scene, c.view, { w: 214, h: 300 });
          c.view.setDisplaySize(cfg.card.displayW, cfg.card.displayH);
        }
        place(c, c.view);
      });
      w.sheep.forEach(sh => {
        if (!sh.view) {
          const size = sh.radius * cfg.sheep.displayScale;
          sh.view = scene.add.image(sh.x, sh.y, this.key(sh.kind.slot)).setDisplaySize(size, size);
          sh.view.gbRest = { x: sh.view.scaleX, y: sh.view.scaleY };   // its normal size, so the wind-up squash always returns to it
          sh.view.setAlpha(0);
          scene.tweens.add({ targets: sh.view, alpha: 1, duration: 200 });
        }
        place(sh, sh.view).setRotation(lerpAngle(sh.pa, sh.angle));
        if (sh.kind.category === 'hopper') this.windUp(sh);
      });
      this.maybeBaa();
      w.chests.forEach(c => {
        if (!c.view) {
          c.view = scene.add.image(c.x, c.y, this.key('chest')).setDisplaySize(cfg.chest.width, cfg.chest.height);
          if (w.tick > 0) { c.view.setAlpha(0); scene.tweens.add({ targets: c.view, alpha: 1, duration: 350 }); }   // a respawned chest fades in
        }
      });
    }

    /** Each sheep has its own voice: a slightly different pitch, and the armoured one is deeper. */
    voiceOf(sheep) { return (sheep.kind.pops ? 0.72 : 1) * (1 + (((sheep.id * 37) % 11) - 5) * 0.015); }

    /**
     * A tap on a sheep makes it bleat, and it hops a little. Limits: one sheep answers at most every 1.2 s and any two bleats are
     * at least 0.45 s apart, so a fistful of fingers makes a few bleats, not a wall of noise. Returns true when a sheep was hit.
     */
    touchSheep(x, y) {
      const scene = this.scene;
      const sheep = this.world.sheep.find(s => GB.len(x - s.x, y - s.y) <= s.radius + 14);
      if (!sheep) return false;
      const now = scene.time ? scene.time.now : 0;
      this.baaAt = this.baaAt || new Map();
      if (now < (this.baaAt.get(sheep.id) || 0)) return true;   // still catching its breath
      if (scene.sfx && scene.sfx.baa(this.voiceOf(sheep), 0.45)) {
        this.baaAt.set(sheep.id, now + 1200);
        this.idleAt = now + 14000;
        if (sheep.view) GB.Effects.squash(scene, sheep.view, { x: 1.18, y: 0.84, duration: 90, repeat: 1 });
      }
      return true;
    }

    /** Now and then, with nobody touching, one sheep bleats on its own (every 14 to 26 s at most, and never two close together). */
    maybeBaa() {
      const scene = this.scene;
      if (!scene.sfx || !scene.time || this.world.status !== 'playing' || !this.world.sheep.length) return;
      const now = scene.time.now;
      if (this.idleAt === undefined) this.idleAt = now + 6000 + Math.random() * 8000;
      if (now < this.idleAt) return;
      this.idleAt = now + 14000 + Math.random() * 12000;
      const sheep = this.world.sheep[Math.floor(Math.random() * this.world.sheep.length)];
      scene.sfx.baa(this.voiceOf(sheep), 5);
    }

    /**
     * A hopper's look: a soft glow behind it (CONFIG kind.glow), and before a hop a smooth side-to-side sway that grows while it crouches
     * (a little wider, a little shorter), as if it is about to spring. Chests keep their own, sharper rattle. View only, so Math.sin is fine.
     */
    windUp(sh) {
      const scene = this.scene, view = sh.view, rest = view.gbRest;
      if (sh.kind.glow !== undefined) {
        GB.Effects.ensureGlow(scene);
        if (!sh.glow) sh.glow = scene.add.image(view.x, view.y, 'fx/glow').setDepth(view.depth - 0.1).setBlendMode('ADD').setTint(sh.kind.glow).setScale(0.5);
        sh.glow.setPosition(view.x, view.y).setAlpha(view.alpha * (0.5 + 0.12 * Math.sin(this.world.tick * 0.05)));
      }
      if (sh.state === 'shake') {
        const p = 1 - Math.max(0, sh.timer) / (sh.kind.shakeMs / 1000);   // 0 -> 1 across the vibration
        view.x += Math.sin(this.world.tick * 0.2) * (1 + 3 * p);
        view.setScale(rest.x * (1 + 0.14 * p), rest.y * (1 - 0.2 * p));
        sh.crouched = true;
      } else if (sh.crouched) {
        sh.crouched = false;
        view.setScale(rest.x, rest.y);
      }
    }

    /** Remove the glow of a hopper that has left or been cleared. */
    dropGlow(sh) {
      if (sh.glow) { sh.glow.destroy(); sh.glow = null; }
      if (sh.fire) { sh.fire.destroy(); sh.fire = null; }
    }

    /**
     * STREAK FIRE: while a streak runs (CONFIG.streak.min or more quick catches in a row), every ball on screen gets a flickering fiery aura that
     * fades in as the streak starts and fades out when it ends; the colour gets hotter with each multiple. View only (Math.sin is fine).
     * this.fire is the fade, 0..1.
     */
    stepFire() {
      const w = this.world, c = GB.CONFIG.streak;
      const on = w.status === 'playing' && w.streak.count >= c.min && w.tick * GB.CONFIG.step - w.streak.last <= c.gapSeconds + 0.1;
      this.fire = this.fire || 0;
      this.fire += ((on ? 1 : 0) - this.fire) * (on ? c.fire.fadeIn : c.fire.fadeOut);
      if (!on && this.fire < 0.02) { this.fire = 0; this.world.balls.forEach(b => this.dropGlow(b)); return; }
      const tier = Math.max(0, c.tiers.findIndex(t => t.x === w.streak.multiplier(w.streak.count)));
      this.fireTier = Math.min(tier, c.fire.colors.length - 1);
    }

    /** The two layers of one ball's flame: a wide red-orange halo and a smaller yellow core, both flickering. */
    fireGlow(b) {
      const scene = this.scene, view = b.view, cf = GB.CONFIG.streak.fire, t = this.world.tick;
      GB.Effects.ensureGlow(scene);
      if (!b.fire) {
        b.fire = scene.add.image(view.x, view.y, 'fx/glow').setDepth(view.depth - 0.1).setBlendMode('ADD');
        b.glow = scene.add.image(view.x, view.y, 'fx/glow').setDepth(view.depth - 0.05).setBlendMode('ADD');
      }
      const flick = 1 + 0.14 * Math.sin(t * 0.09 + b.id * 1.7) + 0.07 * Math.sin(t * 0.23 + b.id);
      b.fire.setPosition(view.x, view.y).setTint(cf.colors[this.fireTier]).setScale(this.ballSize * cf.haloScale * flick / 128).setAlpha(this.fire * cf.haloAlpha);
      b.glow.setPosition(view.x, view.y).setTint(cf.core).setScale(this.ballSize * cf.coreScale * flick / 128).setAlpha(this.fire * cf.coreAlpha);
    }

    /** Remove every ball, coin and chest sprite (before a new round). */
    clearDynamic() {
      [this.world.balls, this.world.coins, this.world.cards, this.world.sheep, this.world.chests].forEach(list => list.forEach(e => {
        this.dropGlow(e);
        if (e.backGlow) { e.backGlow.release(); e.backGlow = null; }
        if (!e.view) return;
        this.scene.tweens.killTweensOf(e.view);
        e.view.destroy();
        e.view = null;
      }));
    }

    /** Detach an entity's sprite so an effect can finish with it after the entity is gone. */
    take(entity) {
      if (entity) this.dropGlow(entity);   // a ball's flame ends with the ball
      const view = entity && entity.view;
      if (!view) return null;
      if (entity.backGlow) {   // a card's glisten ends too: its plain back goes back on before the picture is thrown away
        const w = view.displayWidth, h = view.displayHeight;
        view.setTexture(entity.backKey || this.key('cardBack')).setDisplaySize(w, h);
        entity.backGlow.release(); entity.backGlow = null;
      }
      view.setPosition(entity.x, entity.y);
      entity.view = null;
      return view;
    }

    /** A collected thing flies into her hand. Returns the hand position, where the caller adds its glow. */
    absorbIntoHand(entity, options) {
      const view = this.take(entity), at = this.catchPoint();
      if (view) GB.Effects.absorb(this.scene, view, at, options);
      return at;
    }

    /** Count catches close together; from CONFIG.streak.min in a row the STREAK banner shows and grows with every ball. */
    countStreak(evt) {
      const n = evt.data.streak;
      if (this.streak.shows(n) && this.scene.hud) this.scene.hud.fx.streak(n, this.streak.scale(n), GB.CONFIG.streak.gapSeconds * 1000 + 200, evt.data.multiplier);
    }

    // ---- reactions to world events, grouped by what they are about -----------------------------------------------------------

    /** Balls: caught (rainbow glow), popped, and bounced away by a sheep or chest. */
    onBallEvent(evt) {
      const scene = this.scene, fx = GB.Effects;
      if (evt.type === 'ball_caught') {
        const at = this.absorbIntoHand(evt.entity, { lift: 0 });
        fx.glow(scene, at.x, at.y, 'rainbow');   // every ball is a bouncy ball (EXPB): rainbow
        fx.squash(scene, this.heroSprite);
        if (scene.sfx) scene.sfx.ball();
        this.countStreak(evt);
      } else if (evt.type === 'ball_popped') {
        const view = this.take(evt.entity);
        const motion = GB.Motion.on(scene);
        if (view) fx.pop(scene, view, motion);
        // A soft shake, but a string of quick pops must not rattle the screen: it shakes when the last pop was at least shakeQuietMs ago, and
        // a long chain still gets one every shakeEveryMs at most.
        const now = scene.time.now, cp = GB.CONFIG.pop;
        const quiet = now - (this.lastPop || -1e9) >= cp.shakeQuietMs, due = now - (this.lastShake || -1e9) >= cp.shakeEveryMs;
        if (motion && (quiet || due)) { scene.cameras.main.shake(cp.shakeMs, cp.shakeStrength); this.lastShake = now; }
        this.lastPop = now;
        if (scene.sfx) scene.sfx.pop();
      } else {   // ball_saved
        fx.floatText(scene, evt.entity.x, evt.entity.y - 24, 'Saved!', { color: '#7fd4ff', size: 15 });
        if (scene.sfx) scene.sfx.tap();
      }
    }

    /** Collectables: a coin (points pop in the score area) or a card (flips face up). */
    onCollectEvent(evt) {
      const scene = this.scene, fx = GB.Effects, kind = evt.entity.kind;
      const at = this.absorbIntoHand(evt.entity, GRAB);
      if (evt.type === 'coin_collected') {
        fx.glow(scene, at.x, at.y - 10, kind.glow);
        if (scene.sfx) scene.sfx.coin(!!kind.rare);
        if (scene.hud) scene.hud.fx.points(evt.data.points, { gold: !!kind.rare });   // gold grows like a Pow!, silver just shows
      } else {   // card_collected
        if (GB.CardArt) GB.CardArt.ensureFull(scene, [kind]);   // the end-of-round showcase shows it large: its full-size front loads now, while the round goes on
        fx.glow(scene, at.x, at.y - 10, 0xf5c542);
        if (scene.sfx) scene.sfx.card();   // the corner reveal during a round is just the flip shimmer; the fanfare is saved for the end-of-game card screen
        const chips = scene.cardChips, suspense = GB.cardSuspense();
        if (GB.cardHeld(kind)) {   // uncommon and rare (suspense): no reveal now, a sparkle, then it flies to its chip face down
          fx.sparkle(scene, at.x, at.y - 10, { count: 10, radius: 28, duration: 500, color: 0xf5c542, depth: 19 });
          const r = GB.CONFIG.card.reveal;
          fx.heldPreview(scene, {
            backKey: GB.cardBackKey ? GB.cardBackKey(scene, kind) : this.key('cardBack'),
            x: r.x,
            top: GB.View.top() + r.top + (suspense ? r.drop : 0),
            w: r.w,
            h: r.h,
            dock: chips ? this.dockFor(kind, true) : null,
          });
          return;
        }
        fx.cardReveal(scene, {
          backKey: this.key('cardBack'),
          faceKey: this.key(kind.slot),
          kind,
          isNew: !!evt.isNew,
          ...GB.CONFIG.card.reveal,
          top: GB.View.top() + GB.CONFIG.card.reveal.top + (suspense ? GB.CONFIG.card.reveal.drop : 0),
          dock: suspense && chips ? this.dockFor(kind, false) : null,
        });   // the card hangs below the timer: its top edge 56 below the top of the score bar, wherever that is on this screen
      }
    }

    /**
     * How a caught card gets into the tray: it takes its slot (an empty chip, `prepare`) only when it starts to fly there, so the tray fills in the order the
     * cards arrive, not the order they were caught (a common takes longer to show than an uncommon or rare). `to` is asked for again at every frame.
     */
    dockFor(kind, held) {
      const chips = this.scene.cardChips;
      chips.revealTray();   // the first card caught: the empty tray slides in from the right
      let slot = null, landed = false;
      chips.expect(1);   // the glide to the results waits for this card to land
      const epoch = chips.epoch, stale = () => chips.epoch !== epoch;
      const land = () => { if (!landed) { landed = true; if (!stale()) chips.expect(-1); } };   // a new round (or the menu) has begun: a card still flying from the old one takes no slot
      const prepare = () => { if (!slot && !stale()) slot = chips.add(kind, { held, hidden: true }); };
      return { prepare, to: () => { prepare(); return slot ? chips.where(slot) : { x: GB.CONFIG.width, y: 0, w: 1, h: 1 }; }, done: () => { prepare(); if (slot) chips.show(slot); land(); } };
    }

    /** Chests: a hit squashes it (a sheep inside makes it shake), then it bursts open (in a puff of smoke if a sheep comes out). */
    onChestEvent(evt) {
      const scene = this.scene, fx = GB.Effects, sheep = evt.data.outcome === 'sheep';
      if (evt.type === 'chest_opening') {
        const delay = GB.CONFIG.chest.sheepRevealDelay;
        if (evt.data.shaking) { if (evt.entity.view) fx.shake(scene, evt.entity.view, delay); if (scene.sfx) scene.sfx.rattle(delay); }   // the sheep is trying to get out
        else if (evt.entity.view) fx.swell(scene, evt.entity.view, { scale: GB.CONFIG.chest.hitScale });   // it rests 20% smaller than its full size, swells up to the full size on the hit, then settles back as it bursts
        return;
      }
      const view = this.take(evt.entity);   // chest_revealed
      if (view) fx.fadeAway(scene, view);
      if (sheep) fx.smoke(scene, evt.entity.x, evt.entity.y - 6);   // the sheep breaks out in a puff of smoke
      if (scene.sfx) { if (sheep) { scene.sfx.poof(); scene.sfx.doom(); } else scene.sfx.magic(); }
      // A sheep announces itself by name, and a card has its own reveal, so only the other rewards get a label here.
      if (!sheep && evt.data.outcome !== 'card') fx.floatText(scene, evt.entity.x, evt.entity.y - 30, GB.rewards[evt.data.outcome].label);
    }

    /** Sheep: announced by name when they appear, faded when they leave. */
    onSheepEvent(evt) {
      const scene = this.scene, fx = GB.Effects, sh = evt.entity;
      if (evt.type === 'sheep_spawned') { fx.floatText(scene, sh.x, sh.y - 34, sh.kind.name); return; }
      if (evt.type === 'sheep_shaking') { if (scene.sfx) scene.sfx.rattle(evt.data.seconds); return; }   // a hopper vibrates, then...
      if (evt.type === 'sheep_hopped') { if (sh.view) fx.squash(scene, sh.view, { x: 0.85, y: 1.2, duration: 120, repeat: 0 }); return; }   // ...stretches as it leaves the ground
      this.dropGlow(sh);
      const view = this.take(sh);   // sheep_left
      if (view) fx.fadeAway(scene, view);
    }

    /** Lives and the ball target: an extra life (heart and glowing ball) or a lost one (a skull cracks apart), with the +1/-1 by the counters. */
    onLifeEvent(evt) {
      const scene = this.scene, gain = evt.type === 'chest_bonus';
      if (gain) GB.LifeFx.gain(scene, evt.entity.x, evt.entity.y, GB.texKey(this.theme, 'ball'), scene.hud && scene.hud.ballsTarget);
      else GB.LifeFx.loss(scene, evt.entity.x, evt.entity.y);
      if (scene.hud) scene.hud.fx.deltas({ toWin: evt.data.toWin, lives: evt.data.lives });
      if (scene.sfx) { if (gain) scene.sfx.lifeUp(); else scene.sfx.lifeLoss(); }
    }

    onEvent(evt) {
      const handler = EVENT_HANDLERS[evt.type];
      if (handler) this[handler](evt);
    }
  }

  /** Which group handles each world event (events not listed here have no visual or sound). */
  const EVENT_HANDLERS = {
    ball_caught: 'onBallEvent', ball_popped: 'onBallEvent', ball_saved: 'onBallEvent',
    coin_collected: 'onCollectEvent', card_collected: 'onCollectEvent',
    chest_opening: 'onChestEvent', chest_revealed: 'onChestEvent',
    sheep_spawned: 'onSheepEvent', sheep_left: 'onSheepEvent', sheep_shaking: 'onSheepEvent', sheep_hopped: 'onSheepEvent',
    chest_bonus: 'onLifeEvent', bahbreh_hit: 'onLifeEvent',
  };

  GB.WorldView = WorldView;
})(globalThis.GBlinko = globalThis.GBlinko || {});
