/**
 * A character's heavy pictures, loaded only when that character plays (slim-down step 1, Tokin's "Start steps 1 and 2", Dec 23).
 *
 * The three character sheets alone took about 70 MB of picture memory when every one loaded at start, though only one character plays at a time.
 * Now the game starts with the chosen character's sheet, background and set piece only (`heavy`); everything small (avatars, balls, ground,
 * platforms, props) still loads for every character, so the home screen can show them all. Picking another character loads its heavy pictures
 * (`ensure`), then the game switches and lets the previous character's go (`drop`), the same way CardBack.change does for card backs. While they
 * load, the previous world stays on screen as the placeholder, then the new one fades in (GB.ThemeAssets.fadeIn): a picture that arrives later
 * never pops in. To keep this working with no signal, the page asks the service worker to save every character's files (`paths`, see main.js).
 *
 * Build 78 (Tokin, Dec 23: the switch looked worse with no transition while the pictures loaded): CONFIG.themeAssets.preload picks how far ahead
 * pictures load (`policy`). 'idle' warms the other characters once the home screen is still (`warmNext`), so a pick is usually ready and crossfades;
 * a pick that still has to load dims the old world (`dim`) until the new one crossfades in. 'all' is the old instant full-resolution switch.
 */
(function (GB) {
  'use strict';

  const FADE_MS = 320;   // a picture that arrives later fades in, on the core curve
  const RETRIES = 2;       // a picture still missing after a load is asked for again this many times
  const RETRY_MS = 1500;   // the pause before asking again after a failed download (doubled the second time)
  const POLICIES = ['idle', 'picked', 'all'];

  const ThemeAssets = {
    FADE_MS,

    /** The pictures that load only for the character in play: its animation sheet, background and set piece. [{ key, path, sheet? }] */
    heavy(theme) {
      const out = [], img = theme.images || {}, a = theme.animations && theme.animations.hero;
      if (a) out.push({ key: GB.heroAnimKey(theme), path: a.path, sheet: { frameWidth: a.frameWidth, frameHeight: a.frameHeight } });
      ['background', 'stage'].forEach(slot => { if (img[slot]) out.push({ key: img[slot], path: img[slot] }); });
      return out;
    },

    /** Every heavy file of these characters (for the service worker to keep, so a character picked offline still loads). */
    paths(themes) {
      return [...new Set((themes || []).flatMap(t => ThemeAssets.heavy(t).map(h => h.path)))];
    },

    /** How far ahead character pictures load: 'idle' (default), 'picked' (Lite) or 'all' (High performance). A plug-in may set CONFIG.themeAssets.preload. */
    policy() {
      const p = GB.CONFIG.themeAssets && GB.CONFIG.themeAssets.preload;
      return POLICIES.includes(p) ? p : 'idle';
    },

    /** The next character whose heavy pictures are not loaded yet, after `from` in the home screen's order (null when all are here). */
    nextCold(scene, themes, from) {
      const list = themes || [], i = Math.max(0, list.indexOf(from));
      for (let k = 1; k <= list.length; k++) { const t = list[(i + k) % list.length]; if (t && !ThemeAssets.ready(scene, t)) return t; }
      return null;
    },

    /** True when this character's heavy pictures are loaded. */
    ready(scene, theme) {
      return ThemeAssets.heavy(theme).every(h => scene.textures && scene.textures.exists(h.key));
    },

    /** Queue the character's heavy pictures on the scene's loader (in preload, or before load.start). */
    queue(scene, theme) {
      ThemeAssets.heavy(theme).forEach(h => {
        if (scene.textures && scene.textures.exists(h.key)) return;
        if (h.sheet) scene.load.spritesheet(h.key, h.path, h.sheet); else scene.load.image(h.key, h.path);
      });
    },

    /** The character's animations from its sheet (once the sheet is here). */
    animate(scene, theme) {
      const a = theme.animations && theme.animations.hero, key = a && GB.heroAnimKey(theme);
      if (!a || !scene.textures.exists(key) || scene.anims.exists(`${key}/idle`)) return;
      Object.keys(a.clips).forEach(name => {
        const c = a.clips[name];
        scene.anims.create({ key: `${key}/${name}`, frames: scene.anims.generateFrameNumbers(key, { start: c.start, end: c.end }), frameRate: c.fps, repeat: c.repeat });
      });
    },

    /** Load the character's heavy pictures if they are not here, then done(ok). Right away when they are. */
    ensure(scene, theme, done) {
      ThemeAssets.fetch(scene, ThemeAssets.heavy(theme), ok => { if (ok) ThemeAssets.animate(scene, theme); if (done) done(ok); });
    },

    /** Run fn after ms: on the scene's clock when it has one (it stops with the scene), else a plain timer. */
    later(scene, ms, fn) {
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(ms, fn);
      else setTimeout(fn, ms);
    },

    /**
     * Load pictures on demand ([{ key, path, sheet? }]) and call done(ok) once all are here (right away when they already are). Shared by every
     * picture that loads after start: a character's heavy pictures, the full-size card fronts (GB.CardArt), the card book's looks-only pages.
     * A picture that fails to download is asked for again, twice, after a pause (Tokin, Jan 2 2027: new cards stayed empty frames until he
     * reloaded); only then does done(false) come.
     */
    fetch(scene, items, done, tries = 0) {
      const missing = (items || []).filter(h => !(scene.textures && scene.textures.exists(h.key)));
      if (!missing.length) { if (done) done(true); return; }
      if (!scene.load || !scene.load.once) { if (done) done(false); return; }
      // The loader is already busy (another fetch, e.g. the card book warming the next page): wait for it to finish, then ask again. Phaser
      // takes files added while it is finishing a load but may never load them (it clears its list as it completes), which left the boost
      // cards as blank boxes on an iPhone (Madden, Dec 29); asking again once it is idle always loads them.
      if (typeof scene.load.isLoading === 'function' && scene.load.isLoading()) {
        scene.load.once('complete', () => ThemeAssets.fetch(scene, items, done, tries));
        return;
      }
      let failed = false;
      const fail = () => { failed = true; };
      if (scene.load.on) scene.load.on('loaderror', fail);
      missing.forEach(h => { if (h.sheet) scene.load.spritesheet(h.key, h.path, h.sheet); else scene.load.image(h.key, h.path); });
      scene.load.once('complete', () => {
        if (scene.load.off) scene.load.off('loaderror', fail);
        const left = missing.filter(h => !scene.textures.exists(h.key));
        if (left.length && tries < RETRIES) {   // still missing: ask again, after a pause when the download failed
          const again = () => ThemeAssets.fetch(scene, left, done, tries + 1);
          if (!failed) again(); else ThemeAssets.later(scene, RETRY_MS * (tries + 1), again);
          return;
        }
        if (done) done(!failed && !left.length);
      });
      scene.load.start();
    },

    /** Let a character's heavy pictures go (it is not in play any more): its animations, then the pictures. Shared files are kept. */
    drop(scene, theme, keep = []) {
      const kept = new Set(keep.flatMap(t => ThemeAssets.heavy(t).map(h => h.key)));
      const a = theme.animations && theme.animations.hero, key = a && GB.heroAnimKey(theme);
      if (a && scene.anims && scene.anims.remove) Object.keys(a.clips).forEach(name => { if (scene.anims.exists(`${key}/${name}`)) scene.anims.remove(`${key}/${name}`); });
      ThemeAssets.heavy(theme).forEach(h => { if (!kept.has(h.key) && scene.textures.exists(h.key) && scene.textures.remove) scene.textures.remove(h.key); });
    },

    /**
     * Fade pictures in (Tokin, Dec 23: "Any images that are loaded on scroll must never pop in without fade"): from 0 to their own alpha over
     * FADE_MS on the core curve. Instant with Motion effects off. One helper for every picture that arrives after the screen is up.
     */
    fadeIn(scene, objects, ms = FADE_MS) {
      return ThemeAssets.fade(scene, objects, ms, true);
    },

    /** The mirror of fadeIn: from their alpha to 0 over the same time and curve, then done(). Instant (then done) with Motion effects off. */
    fadeOut(scene, objects, ms = FADE_MS, done) {
      return ThemeAssets.fade(scene, objects, ms, false, done);
    },

    fade(scene, objects, ms, inward, done) {
      const list = (objects || []).filter(o => o && o.setAlpha);
      const end = () => { if (done) done(); };
      if (!list.length) { end(); return; }
      // Fading in, a picture made at alpha 0 (as the card book's late faces were) ends fully shown: its own alpha would be 0, so it stayed
      // invisible and the cards read as blank boxes (the boost cards on an iPhone, Madden Dec 29).
      const to = list.map(o => (o.alpha === undefined || (inward && !(o.alpha > 0)) ? 1 : o.alpha));
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { list.forEach((o, i) => o.setAlpha(inward ? to[i] : 0)); end(); return; }
      const ease = (GB.Drawer && GB.Drawer.ease) || (v => v), run = { t: 0 };
      const at = v => list.forEach((o, i) => { if (o.scene !== null) o.setAlpha(to[i] * (inward ? v : 1 - v)); });
      at(0);
      scene.tweens.add({ targets: run, t: 1, duration: ms, ease: 'Linear', onUpdate: () => at(ease(run.t)), onComplete: () => { at(1); end(); } });
    },

    /**
     * A dark veil over the world, under the home screen (depth 9.9; the menu is 10): on = it fades up to CONFIG.themeAssets.dimAlpha while a picked
     * character's pictures load, off = it fades away again, the same time both ways. One veil per scene, kept on scene.themeVeil.
     */
    dim(scene, on) {
      const cfg = GB.CONFIG.themeAssets || {}, ms = cfg.switchMs || FADE_MS, max = cfg.dimAlpha === undefined ? 0.55 : cfg.dimAlpha;
      let veil = scene.themeVeil;
      if (!veil && !on) return;
      if (!veil) {
        veil = scene.themeVeil = scene.add.rectangle(GB.CONFIG.width / 2, GB.CONFIG.height / 2, GB.CONFIG.width * 3, GB.CONFIG.height * 3, 0x05030c).setDepth(9.9).setAlpha(0);
        if (veil.setScrollFactor) veil.setScrollFactor(0);
      }
      if (veil.fadeTween && veil.fadeTween.stop) veil.fadeTween.stop();
      const to = on ? max : 0;
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { veil.setAlpha(to); return; }
      const from = veil.alpha || 0, span = Math.abs(to - from) / (max || 1);
      veil.fadeTween = scene.tweens.add({ targets: veil, alpha: to, duration: Math.max(1, Math.round(ms * span)), ease: 'Sine.easeInOut' });
    },
  };

  GB.ThemeAssets = ThemeAssets;
})(globalThis.GBlinko = globalThis.GBlinko || {});
