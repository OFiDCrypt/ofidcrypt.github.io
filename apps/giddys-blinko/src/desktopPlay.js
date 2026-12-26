/**
 * DESKTOP PLAY: Blinko on a computer (Tokin, Dec 26: "Start the desktop pass"). Built on the shared LiquidityDesktop (src/liquidity/desktop.js);
 * this file holds only Blinko's part: which picture fills the sides, which words change, and what each key does. Phones never take this path,
 * and the whole thing switches off with CONFIG.desktop.enabled = false or by removing this file and the shared one.
 *
 *   GB.DesktopPlay.boot(win, element)   once, before the game is made: decides whether this is a computer, sets GB.say, fills the sides
 *   GB.DesktopPlay.res(element, dpr)    the canvas density for this computer screen (0 when not a computer: the phone rule stands)
 *   GB.DesktopPlay.theme(theme)         the sides follow the character in play (its scene, crossfaded)
 *   GB.DesktopPlay.attach(scene)        the keys: Space or Enter starts a round, drops a ball where the mouse is, and moves on from the results;
 *                                        the left and right arrows change character on the home screen. Esc (closing a drawer) was already there.
 *   GB.DesktopPlay.key(scene, name)     what one key does (tests call it straight)
 */
(function (GB) {
  'use strict';

  const DesktopPlay = {
    active: false,
    sides: null,

    boot(win, element) {
      const LD = globalThis.LiquidityDesktop, cfg = GB.CONFIG.desktop || {};
      DesktopPlay.active = !!(LD && cfg.enabled !== false && LD.computer(win));
      if (!DesktopPlay.active) return false;
      GB.say = LD.wording(cfg.words);
      const doc = win && win.document;
      const fills = el => { try { const r = el.getBoundingClientRect(); return r.width >= win.innerWidth - 1 && r.height >= win.innerHeight - 1; } catch (e) { return false; } };
      if (cfg.sides !== false && element && fills(element)) DesktopPlay.sides = LD.sides(doc, element, cfg.sides || {});   // only on the game's own page, where it fills the window
      return true;
    },

    res(element, dpr) {
      const LD = globalThis.LiquidityDesktop, cfg = GB.CONFIG.desktop || {};
      if (!DesktopPlay.active || !LD || !element) return 0;
      return LD.res({ boxW: element.clientWidth, boxH: element.clientHeight, unitsW: GB.CONFIG.width, unitsH: GB.View.height, dpr, max: cfg.maxRes || 3 });
    },

    theme(theme) {
      if (DesktopPlay.sides && theme) DesktopPlay.sides.show(theme.images && theme.images.background, theme.colors && theme.colors.background);
    },

    attach(scene) {
      const LD = globalThis.LiquidityDesktop;
      if (!DesktopPlay.active || !LD || !scene) return;
      scene.deskAim = null;   // where the mouse last was over the game, for Space to drop there
      if (scene.input && scene.input.on) scene.input.on('pointermove', p => { scene.deskAim = { x: p.x, y: p.y }; });
      const stop = LD.keys(globalThis, name => DesktopPlay.key(scene, name));
      if (scene.events && scene.events.once) scene.events.once('shutdown', stop);
    },

    /** One key on a computer. Returns true when the game used it. */
    key(scene, name) {
      const S = GB.STATE;
      if (!scene || scene.failed || (scene.exit && scene.exit.open)) return false;
      if (scene.drawers && scene.drawers.engaged) return false;   // a drawer keeps its own keys (Esc closes it)
      const press = name === 'space' || name === 'enter';
      if (scene.state === S.MENU) {
        if (scene.overlayOpen) return false;
        if (press && scene.menu && scene.menu.startButton) { scene.menu.startButton.pill.emit('pointerdown'); return true; }   // exactly the START button (its sound, a locked character's message)
        if ((name === 'left' || name === 'right') && scene.menu) { scene.menu.step(name === 'left' ? -1 : 1); return true; }
        return false;
      }
      if (!press || (scene.state !== S.PLAY && scene.state !== S.END)) return false;
      const res = scene.res || 1, w = GB.CONFIG.width * res;
      const aim = scene.deskAim && scene.deskAim.x >= 0 && scene.deskAim.x <= w ? scene.deskAim
        : { x: w / 2, y: (GB.View.zone() / 2) * res };   // the mouse hasn't been over the game: the middle of the sky
      const p = { x: aim.x, y: aim.y, id: 0, keyboard: true };
      scene.onPointerDown(p);   // the same as a click where the mouse is
      scene.onPointerUp(p);
      return true;
    },
  };

  GB.DesktopPlay = DesktopPlay;
})(globalThis.GBlinko = globalThis.GBlinko || {});
