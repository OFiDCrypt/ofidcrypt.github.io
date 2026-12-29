/**
 * An Original dropped in play (Madden, Dec 25: "the golden giddy should be ... dropped and collected in game as if it's a rare card, not just a
 * dialogue"). The points engine decides when a round's ticket is given whether that round drops an Original (testers on its list only, with its
 * own odds and limits); the ticket then carries `original: { card }`. This drops that card once in the round, out of a chest that opens (or from
 * above, if no chest opens in time), falling and bouncing like any card, wearing the Originals back. She catches it like any card of its rarity (Golden Giddy is Legendary since Dec 29; it was Rare): the same
 * sparkle, the same face-down chip in the tray, and the same reveal at the end. Whether it was caught goes to the engine with the round
 * (round_ended's data.original), and the engine sends the card to the player's award wallet. It lives beside the simulation, never in it, so
 * the round's replay and its result are the same with or without it.
 */
(function (GB) {
  'use strict';

  const CHEST_AFTER_S = 4, FALLBACK_S = 22;   // the first chest that opens after 4 s drops it; with no chest by 22 s it falls from above

  /** True only on a preview build (*.pages.dev): never on blinko.giddys.ca, www.ofidcrypt.com, the store apps (which run at localhost) or any other address. */
  GB.testSiteOn = () => /(^|\.)pages\.dev$/.test(String((globalThis.location || {}).hostname || '').toLowerCase());
  /** Preview builds only: ?original=1 drops Golden Giddy in every (practice) round, just above her, after 3 s. Never sent to the engine. */
  GB.testOriginalOn = () => {
    if (!GB.testSiteOn()) return false;
    const loc = globalThis.location || {};
    return new URLSearchParams(loc.search || '').get('original') === '1';
  };

  const kindOf = id => ((GB.CONFIG.card && GB.CONFIG.card.walletKinds) || []).find(k => k.id === id) || null;

  class OriginalDrop {
    constructor(scene) { this.scene = scene; this.reset(); }

    reset() {
      this.release();
      this.kind = null; this.card = null; this.t = 0; this.caught = false; this.dropped = false; this.test = false; this.hangs = undefined;
    }

    /** At START: `original` from the round's ticket ({ card }), or nothing. */
    arm(original) {
      this.reset();
      const id = original && original.card;
      this.test = !id && GB.testOriginalOn();
      this.kind = kindOf(id || (this.test ? 'golden-giddy' : null));
      if (!this.kind) return;
      const scene = this.scene;
      if (GB.OriginalsBack) GB.OriginalsBack.load(scene);
      if (GB.CardArt) GB.CardArt.ensureFull(scene, [this.kind]);
    }

    get armed() { return !!this.kind; }

    /** World events: a chest opening can let the Original out. */
    onEvent(evt) {
      if (!this.armed || this.dropped || this.test || evt.type !== 'chest_revealed' || this.t < CHEST_AFTER_S || !evt.entity) return;
      const r = (lo, hi) => lo + Math.random() * (hi - lo);   // looks only: the simulation's own random numbers are never touched
      this.spawn(evt.entity.x, evt.entity.y - 20, r(-60, 60), r(-250, -170));
    }

    spawn(x, y, vx, vy) {
      this.dropped = true;
      this.card = new GB.Card(-1, x, y, vx, vy, this.kind);
      this.card.original = true;
      this.card.px = x; this.card.py = y;
    }

    /** One simulation step (only while the round is in play). */
    step(dt) {
      if (!this.armed) return;
      this.t += dt;
      const world = this.scene.world, hero = world.hero;
      if (!this.dropped && this.t >= (this.test ? 3 : FALLBACK_S)) {
        const x = this.test ? hero.x : Math.max(40, Math.min(GB.CONFIG.width - 40, hero.x + (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 80)));
        this.spawn(x, (GB.View ? GB.View.top() : 0) + 90, 0, 40);
      }
      const c = this.card;
      if (!c || this.caught) return;
      c.px = c.x; c.py = c.y;
      if (this.test && this.hangs === undefined && c.y > GB.CONFIG.height * 0.45) this.hangs = Math.min(30, Number(new URLSearchParams((globalThis.location || {}).search || '').get('hang')) || 0);   // preview pictures only: ?hang=<s> holds it in the air
      if (this.hangs > 0) { this.hangs -= dt; return; }
      c.update(dt);
      if (hero.catchesCoin(c)) this.catch();
    }

    catch() {
      const c = this.card, k = this.kind, scene = this.scene;
      this.caught = true;
      this.card = null;
      const evt = { type: 'card_collected', tick: scene.world.tick, entity: c, data: { cardId: -1, card: k.id, name: k.name, original: true }, isNew: !(scene.bridge.getCards()[k.id] > 0) };
      scene.worldView.onEvent(evt);   // her catch, the sparkle and the face-down chip, exactly as for a rare card
      if (scene.bridge.emit) scene.bridge.emit('original_caught', evt.tick, { card: k.id });
    }

    /** Draws the falling card, face down on the Originals back, glistening. */
    sync(alpha = 1) {
      const c = this.card, scene = this.scene;
      if (!c) return;
      const cfg = GB.CONFIG.card;
      if (!c.view) {
        const orig = GB.OriginalsBack && GB.OriginalsBack.ready(scene);
        c.backKey = orig ? GB.OriginalsBack.KEY : GB.texKey(scene.theme, 'cardBack');
        c.view = scene.add.image(c.x, c.y, c.backKey).setDisplaySize(cfg.displayW, cfg.displayH);
        c.backGlow = orig ? GB.OriginalsBack.glisten(scene, c.view, { w: 214, h: 300 }) : GB.CardBack.glisten(scene, c.view, { w: 214, h: 300 });
        c.view.setDisplaySize(cfg.displayW, cfg.displayH);
      }
      const lerp = (a, b) => (a === undefined || Math.abs(b - a) > 80 ? b : a + (b - a) * alpha);
      c.view.setPosition(lerp(c.px, c.x), lerp(c.py, c.y));
    }

    /** The card ids caught this round, for the end screens (beside the world's own cards). */
    caughtIds() { return this.caught && this.kind ? [this.kind.id] : []; }

    /** What round_ended tells the engine: only for a round whose ticket carried an Original. */
    report() { return this.kind && !this.test ? { card: this.kind.id, caught: this.caught } : null; }

    release() {
      const c = this.card;
      if (c && c.backGlow) { c.backGlow.release(); c.backGlow = null; }
      if (c && c.view) { if (this.scene.tweens) this.scene.tweens.killTweensOf(c.view); c.view.destroy(); c.view = null; }
    }
  }

  GB.OriginalDrop = OriginalDrop;
})(globalThis.GBlinko = globalThis.GBlinko || {});
