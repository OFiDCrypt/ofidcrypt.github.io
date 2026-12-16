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
      this.barSprites = world.bars.map(b => keep(add.image(b.x, b.y, this.key('bar'))));
      this.spikeSprites = world.spikes.map(s => keep(add.image(s.x, s.y, this.key('spike'))));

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

      w.balls.forEach(b => {
        if (!b.view) b.view = scene.add.image(b.x, b.y, this.key('ball')).setDisplaySize(this.ballSize, this.ballSize);
        place(b, b.view).setRotation(lerpAngle(b.pa, b.angle));
      });
      w.coins.forEach(c => {
        if (!c.view) c.view = scene.add.image(c.x, c.y, this.key(c.kind.slot)).setDisplaySize(cfg.coin.displaySize, cfg.coin.displaySize);
        place(c, c.view).setRotation(lerpAngle(c.pa, c.angle));
      });
      w.cards.forEach(c => {
        if (!c.view) c.view = scene.add.image(c.x, c.y, this.key(c.kind.slot)).setDisplaySize(cfg.card.displayW, cfg.card.displayH);
        place(c, c.view);
      });
      w.sheep.forEach(sh => {
        if (!sh.view) {
          const size = sh.radius * cfg.sheep.displayScale;
          sh.view = scene.add.image(sh.x, sh.y, this.key(sh.kind.slot)).setDisplaySize(size, size);
          sh.view.setAlpha(0);
          scene.tweens.add({ targets: sh.view, alpha: 1, duration: 200 });
        }
        place(sh, sh.view).setRotation(lerpAngle(sh.pa, sh.angle));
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

    /** Remove every ball, coin and chest sprite (before a new round). */
    clearDynamic() {
      [this.world.balls, this.world.coins, this.world.cards, this.world.sheep, this.world.chests].forEach(list => list.forEach(e => {
        if (!e.view) return;
        this.scene.tweens.killTweensOf(e.view);
        e.view.destroy();
        e.view = null;
      }));
    }

    /** Detach an entity's sprite so an effect can finish with it after the entity is gone. */
    take(entity) {
      const view = entity && entity.view;
      if (!view) return null;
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

    onEvent(evt) {
      const scene = this.scene, fx = GB.Effects;
      switch (evt.type) {
        case 'ball_caught': {
          const at = this.absorbIntoHand(evt.entity, { lift: 0 });
          fx.glow(scene, at.x, at.y, 'rainbow');   // every ball is a bouncy ball (EXPB): rainbow
          fx.squash(scene, this.heroSprite);
          if (scene.sfx) scene.sfx.ball();
          break;
        }
        case 'ball_popped': {
          const view = this.take(evt.entity);
          if (view) fx.pop(scene, view);
          if (scene.sfx) scene.sfx.pop();
          break;
        }
        case 'coin_collected': {
          const at = this.absorbIntoHand(evt.entity, GRAB);
          fx.glow(scene, at.x, at.y - 10, evt.entity.kind.glow);
          if (scene.sfx) scene.sfx.coin(!!evt.entity.kind.rare);
          break;
        }
        case 'card_collected': {
          const at = this.absorbIntoHand(evt.entity, GRAB);
          fx.glow(scene, at.x, at.y - 10, 0xf5c542);
          if (scene.sfx) scene.sfx.card();
          const kind = evt.entity.kind, r = GB.CONFIG.card.reveal;
          fx.cardReveal(scene, { backKey: this.key('cardBack'), faceKey: this.key(kind.slot), label: `${kind.name}\n+${kind.points}`, ...r });
          break;
        }
        case 'sheep_spawned': {
          const sh = evt.entity;
          fx.floatText(scene, sh.x, sh.y - 34, sh.kind.name);
          break;
        }
        case 'sheep_left': {
          const view = this.take(evt.entity);
          if (view) fx.fadeAway(scene, view);
          break;
        }
        case 'chest_opening':
          if (evt.entity.view) fx.squash(scene, evt.entity.view, { x: 1.25, y: 0.78, duration: 90, repeat: 1 });
          break;
        case 'chest_revealed': {
          const view = this.take(evt.entity);
          if (view) fx.fadeAway(scene, view);
          if (scene.sfx) { if (evt.data.outcome === 'sheep') scene.sfx.doom(); else scene.sfx.magic(); }
          // A sheep announces itself by name, and a card has its own reveal, so only the other rewards get a label here.
          if (evt.data.outcome !== 'sheep' && evt.data.outcome !== 'card') fx.floatText(scene, evt.entity.x, evt.entity.y - 30, GB.rewards[evt.data.outcome].label);
          break;
        }
        default:
      }
    }
  }

  GB.WorldView = WorldView;
})(globalThis.GB = globalThis.GB || {});
