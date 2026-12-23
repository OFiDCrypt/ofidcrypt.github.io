/**
 * A character's heavy pictures, loaded only when that character plays (slim-down step 1, Tokin's "Start steps 1 and 2", Dec 23).
 *
 * The three character sheets alone took about 70 MB of picture memory when every one loaded at start, though only one character plays at a time.
 * Now the game starts with the chosen character's sheet, background and set piece only (`heavy`); everything small (avatars, balls, ground,
 * platforms, props) still loads for every character, so the home screen can show them all. Picking another character loads its heavy pictures
 * (`ensure`), then the game switches and lets the previous character's go (`drop`), the same way CardBack.change does for card backs. While they
 * load, the previous world stays on screen as the placeholder, then the new one fades in (GB.ThemeAssets.fadeIn): a picture that arrives later
 * never pops in. To keep this working with no signal, the page asks the service worker to save every character's files (`paths`, see main.js).
 */
(function (GB) {
  'use strict';

  const FADE_MS = 320;   // a picture that arrives later fades in, on the core curve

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
      if (ThemeAssets.ready(scene, theme)) { ThemeAssets.animate(scene, theme); if (done) done(true); return; }
      if (!scene.load || !scene.load.once) { if (done) done(false); return; }
      let failed = false;
      const fail = () => { failed = true; };
      if (scene.load.on) scene.load.on('loaderror', fail);
      ThemeAssets.queue(scene, theme);
      scene.load.once('complete', () => {
        if (scene.load.off) scene.load.off('loaderror', fail);
        const ok = !failed && ThemeAssets.ready(scene, theme);
        if (ok) ThemeAssets.animate(scene, theme);
        if (done) done(ok);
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
      const list = (objects || []).filter(o => o && o.setAlpha);
      if (!list.length) return;
      const to = list.map(o => (o.alpha === undefined ? 1 : o.alpha));
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const ease = (GB.Drawer && GB.Drawer.ease) || (v => v), run = { t: 0 };
      list.forEach(o => o.setAlpha(0));
      scene.tweens.add({ targets: run, t: 1, duration: ms, ease: 'Linear', onUpdate: () => list.forEach((o, i) => o.setAlpha(to[i] * ease(run.t))), onComplete: () => list.forEach((o, i) => o.setAlpha(to[i])) });
    },
  };

  GB.ThemeAssets = ThemeAssets;
})(globalThis.GBlinko = globalThis.GBlinko || {});
