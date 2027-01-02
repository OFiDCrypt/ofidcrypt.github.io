/**
 * LIQUIDITY LOADING: one shared way to show "still loading" across the Liquidity UI apps (Tokin, Dec 23: "these kind of design ideas will need to
 * be implemented later throughout the liquidity UI platform ... Organize them properly"). Nothing here knows about any one app: no game words,
 * no app's ids. An app passes in its own drawing, colours (its theme tokens), motion switch and pace (Lite mode), and gets back the same timing,
 * the same mirrored crossover and the same holo light everywhere. Spec for the DOM apps: docs/Liquidity-loading-states.md.
 *
 *   LiquidityLoading.TIMING                      the shared timings (also the CSS values for the DOM apps)
 *   LiquidityLoading.PRISM                       the holo light's three colours (the card holo strip's pink, blue, green)
 *   LiquidityLoading.mix(t)                      a crossover at time t (0..1): { out, in, swapped } — out fades to 0 by half way, the change is made there, in fades up
 *   LiquidityLoading.phaser.crossover(scene, o)  that crossover as a tween: o = { ms, motion, onSwap, apply(mix) }; instant (swap, then apply(end)) with motion off
 *   LiquidityLoading.phaser.create(type, scene, o)   a loader of one TYPE (below), the only call an app's hook needs
 *   LiquidityLoading.phaser.register(type, Class)    add a type: a class that extends LiquidityLoading.phaser.Loader
 *   LiquidityLoading.phaser.reveal(scene, objs)  what arrived eases in: a short fade and rise, staggered, the same as chat lines arriving
 *
 * Types (one base, one variant per kind of effect, named by what it looks like, never by app; the DOM apps use the same names as CSS classes:
 * .lq-loader plus .lq-loader--<type>, see the spec):
 *   'spinner'     Spinner: a turning icon (any drawing) that stands in for a value while it loads (a count -> arrows -> the count)
 *   'holo-pass'   HoloPass: a holo light pass that loops over an area while it loads (placeholder rows, a card)
 * A new effect is one more class registered under one more type name; apps pick a type by name.
 *
 * A plug-in: an app checks for LiquidityLoading before using it and falls back to showing the result at once, so removing this file changes
 * nothing but the loading looks.
 */
(function (root) {
  'use strict';

  const TIMING = Object.freeze({
    swapMs: 240,         // crossover between a value and its loading look, half each way
    turnMs: 900,         // one turn of a spinner
    passMs: 1100,        // one holo light pass across a loading area
    restMs: 260,         // the pause between passes
    revealMs: 260,       // what arrived fades up...
    risePx: 8,           // ...from this far below (the chat's MOTION values)
    staggerMs: 30,       // each next item a little later
  });
  const PRISM = Object.freeze(['255,130,205', '120,200,255', '140,255,195']);   // pink, blue, green: the card holo strip's band

  /** Ease used by every crossover and reveal (the panels' curve when the app has one): ease-in-out. */
  const ease = v => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);

  /** A crossover at t: the outgoing look fades to 0 by half way, the change happens there, the incoming look fades up. Mirrored both ways. */
  function mix(t) {
    const x = Math.max(0, Math.min(1, t));
    return { out: x < 0.5 ? ease(1 - 2 * x) : 0, in: x < 0.5 ? 0 : ease(2 * x - 1), swapped: x >= 0.5 };
  }

  const phaser = {
    /**
     * Run a crossover as a tween. o: { ms (TIMING.swapMs), motion (true when animations may run), onSwap() at half way, apply(m) every frame with
     * mix(t) }. Returns the tween (or null when instant). With motion off: onSwap, then apply(mix(1)), at once.
     */
    crossover(scene, o) {
      let swapped = false;
      const step = t => { const m = mix(t); if (m.swapped && !swapped) { swapped = true; if (o.onSwap) o.onSwap(); } if (o.apply) o.apply(m); };
      if (!o.motion || !scene.tweens || !scene.tweens.add) { step(1); return null; }
      const run = { t: 0 };
      step(0);
      return scene.tweens.add({ targets: run, t: 1, duration: o.ms || TIMING.swapMs, ease: 'Linear', onUpdate: () => step(run.t), onComplete: () => step(1) });
    },

    /** A short fade and rise for what just arrived, staggered. Instant with motion off. objs: game objects with setAlpha / y. */
    reveal(scene, objs, o = {}) {
      const list = (objs || []).filter(x => x && x.setAlpha);
      if (!o.motion || !scene.tweens || !scene.tweens.add) { list.forEach(x => x.setAlpha(1)); return; }
      const groups = o.groups || list.map(x => [x]);
      groups.forEach((g, i) => {
        const items = g.filter(x => x && x.setAlpha), base = items.map(x => ({ x, y: x.y, a: x.alpha === undefined ? 1 : x.alpha }));
        const rise = o.risePx === undefined ? TIMING.risePx : o.risePx, run = { t: 0 };
        base.forEach(b => { b.x.setAlpha(0); if (typeof b.y === 'number') b.x.y = b.y + rise; });
        scene.tweens.add({ targets: run, t: 1, delay: i * (o.staggerMs === undefined ? TIMING.staggerMs : o.staggerMs), duration: o.ms || TIMING.revealMs, ease: 'Linear',
          onUpdate: () => { const e = ease(run.t); base.forEach(b => { b.x.setAlpha(b.a * e); if (typeof b.y === 'number') b.x.y = b.y + rise * (1 - e); }); },
          onComplete: () => base.forEach(b => { b.x.setAlpha(b.a); if (typeof b.y === 'number') b.x.y = b.y; }) });
      });
    },
  };

  /** The base every loader type extends: its type name, the app's motion switch and pace, and destroy. */
  class Loader {
    constructor(scene, o = {}) { this.scene = scene; this.o = o; }
    get type() { return this.constructor.TYPE || 'loader'; }
    get cssClass() { return `lq-loader lq-loader--${this.type}`; }   // the matching DOM class names (docs/Liquidity-loading-states.md)
    motion() { return typeof this.o.motion === 'function' ? !!this.o.motion() : this.o.motion !== false; }
    pace() { return typeof this.o.pace === 'function' ? this.o.pace() : 0; }
    destroy() {}
  }

  /**
   * A turning icon. o: { draw(g) (draws the icon around 0,0 into graphics g; call twice for an outline under a fill: draws is a list), parent
   * (container to add to), motion() (may it turn and fade?), ms }. show(on, onSwap): on, it fades in turning; off, it fades out, then stops.
   * onSwap runs half way, where the app changes what the icon stands in for (the count's text). place(x, y) moves it.
   */
  class Spinner extends Loader {
    constructor(scene, o = {}) {
      super(scene, o); this.on = false;
      const draws = Array.isArray(o.draws) ? o.draws : [o.draw];
      this.parts = draws.filter(Boolean).map(d => { const g = scene.add.graphics(); d(g); g.setAlpha(0).setVisible(false); return g; });
      if (o.parent && o.parent.add) o.parent.add(this.parts);
    }
    place(x, y) { this.parts.forEach(g => g.setPosition(x, y)); return this; }
    show(on, onSwap) {
      on = !!on;
      if (on === this.on) { if (onSwap) onSwap(); return; }
      this.on = on;
      const scene = this.scene, motion = this.motion();
      if (this.fade && this.fade.stop) this.fade.stop();
      if (on) {
        this.parts.forEach(g => g.setVisible(true).setAngle(0));
        if (this.turn && this.turn.stop) this.turn.stop();
        this.turn = motion && scene.tweens && scene.tweens.add ? scene.tweens.add({ targets: this.parts, angle: 360, duration: TIMING.turnMs, repeat: -1, ease: 'Linear' }) : null;
      }
      this.fade = phaser.crossover(scene, { ms: this.o.ms, motion, onSwap, apply: m => {
        const a = on ? m.in : m.out;
        this.parts.forEach(g => g.setAlpha(a));
        if (!on && m.swapped && m.out === 0 && (m.in >= 1 || !motion)) this.stopTurning();
      } });
      if (!on && !motion) this.stopTurning();
    }
    stopTurning() { if (this.turn && this.turn.stop) this.turn.stop(); this.turn = null; this.parts.forEach(g => g.setAngle(0).setVisible(false)); }
    destroy() { this.stopTurning(); if (this.fade && this.fade.stop) this.fade.stop(); this.parts.forEach(g => g.destroy()); this.parts = []; }
  }

  /**
   * A holo light pass ('holo-pass') that loops over a rectangle while something loads: a faint pink, blue and green band (PRISM, the card holo strip's light)
   * sweeps across from left to right, rests, and goes again, fading in and out at the edges so it never shows outside the area. o: { x, y, w, h
   * (the area, in the parent's units), parent, motion(), pace() (a number: how often it may move, ms; Infinity = do not move, e.g. a Lite setting
   * that turns shimmer off), alpha (how strong, default 0.7) }. stop() ends it; destroy() removes it.
   */
  class HoloPass extends Loader {
    constructor(scene, o = {}) {
      super(scene, o);
      const key = HoloPass.texture(scene), bw = Math.max(1, o.w * 0.45);
      this.image =
        scene.textures && scene.textures.exists && scene.textures.exists(key)
          ? scene.add
              .image(o.x, o.y + o.h / 2, key)
              .setOrigin(0.5)
              .setDisplaySize(bw, o.h)
              .setBlendMode('ADD')
              .setAlpha(0)
          : null;
      if (this.image && o.parent && o.parent.add) o.parent.add(this.image);
      this.band = bw;
      this.start();
    }
    start() {
      const scene = this.scene, img = this.image, pace = this.pace();
      if (!img || !this.motion() || pace === Infinity || !scene.tweens || !scene.tweens.add) return;   // still: the placeholder alone says it is loading
      const { x, w } = this.o, peak = this.o.alpha === undefined ? 0.7 : this.o.alpha, run = { t: 0 }, slow = pace > 40 ? 1.5 : 1;   // a calmer pace moves slower
      this.tween = scene.tweens.add({ targets: run, t: 1, duration: TIMING.passMs * slow, repeat: -1, repeatDelay: TIMING.restMs, ease: 'Linear', onUpdate: () => {
        if (!img.scene) return;
        const e = ease(run.t), cx = x - this.band / 2 + (w + this.band) * e, edge = Math.sin(Math.PI * run.t);   // fades in and out at the edges
        img.setX(cx).setAlpha(peak * edge);
      } });
    }
    stop() { if (this.tween && this.tween.stop) this.tween.stop(); this.tween = null; if (this.image && this.image.scene) this.image.setAlpha(0); }
    destroy() { this.stop(); if (this.image && this.image.scene) this.image.destroy(); this.image = null; }

    /** The band picture, made once per scene on a canvas: a slanted prism band (transparent, pink, blue, green, transparent). */
    static texture(scene) {
      const key = 'liquidity/shimmer';
      if (!scene.textures || !scene.textures.exists || scene.textures.exists(key) || !scene.textures.createCanvas) return key;
      const W = 128, H = 64, tex = scene.textures.createCanvas(key, W, H), ctx = tex && tex.getContext ? tex.getContext() : null;
      if (!ctx) return key;
      const g = ctx.createLinearGradient(0, H, W, 0);   // slanted, like the card light passes
      g.addColorStop(0, `rgba(${PRISM[0]},0)`); g.addColorStop(0.3, `rgba(${PRISM[0]},0.10)`); g.addColorStop(0.5, `rgba(${PRISM[1]},0.22)`);
      g.addColorStop(0.7, `rgba(${PRISM[2]},0.10)`); g.addColorStop(1, `rgba(${PRISM[2]},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const w = ctx.createLinearGradient(0, H, W, 0);   // a thin white glint at its middle
      w.addColorStop(0.44, 'rgba(255,255,255,0)'); w.addColorStop(0.5, 'rgba(255,255,255,0.18)'); w.addColorStop(0.56, 'rgba(255,255,255,0)');
      ctx.fillStyle = w; ctx.fillRect(0, 0, W, H);
      if (tex.refresh) tex.refresh();
      return key;
    }
  }

  Spinner.TYPE = 'spinner';
  HoloPass.TYPE = 'holo-pass';
  const TYPES = { spinner: Spinner, 'holo-pass': HoloPass };
  Object.assign(phaser, {
    Loader, Spinner, HoloPass,
    types: () => Object.keys(TYPES),
    /** Add a loader type: Class extends Loader and sets Class.TYPE to the name. */
    register(type, Class) { if (!type || typeof Class !== 'function') throw new Error('register(type, Class)'); Class.TYPE = type; TYPES[type] = Class; },
    /** A loader of this type ('spinner', 'holo-pass', ...). */
    create(type, scene, o) { const C = TYPES[type]; if (!C) throw new Error(`no loader type '${type}'`); return new C(scene, o); },
  });
  root.LiquidityLoading = { TIMING, PRISM, mix, ease, phaser };
})(typeof globalThis !== 'undefined' ? globalThis : this);
