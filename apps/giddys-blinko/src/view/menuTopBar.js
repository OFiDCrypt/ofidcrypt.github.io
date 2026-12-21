/**
 * The top of the home screen: who is playing on the left (their picture, and their name too on a wide screen, where there is room before the logo); down the right edge, top to bottom, help (?), settings (gear), the theme store (easel) and the
 * leaderboard (trophy). Kept small so the character stays the focus.
 */
(function (GB) {
  'use strict';

  const WIDE_PX = 700;   // the browser window is at least this wide (CSS pixels): a tablet or computer window. The game itself stays portrait there, so its own width says nothing; every phone window is narrower, and there the name would run over the logo.

  class MenuTopBar {
    /** profile = { id, name, avatarUrl } or null for a guest. avoid = the logo, which the name must not run into. */
    constructor(scene, { profile, onProfile, onLeaderboard, onSettings, onHelp, onThemes, avoid }) {
      this.scene = scene; this.avoid = avoid || null;
      const { width } = GB.CONFIG, y = 26;
      const pic = GB.CONFIG.player.avatar;   // the OFiDCrypt picture (falls back to the plain guest figure if it did not load)
      this.portrait = scene.add.image(26, y, scene.textures.exists(pic) ? pic : 'ui/avatar-guest').setDisplaySize(32, 32).setInteractive({ useHandCursor: true });
      this.ring = scene.add.image(26, y, 'ui/ring').setDisplaySize(36, 36).setTint(0xf5c542);
      const openProfile = () => { if (scene.sfx && scene.sfx.click) scene.sfx.click(); if (onProfile) onProfile(); };   // the same tap sound as every other button
      this.portrait.on('pointerdown', openProfile);
      this.name = GB.ui.text(scene, 8, y + 28, '', { fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 3 }).setOrigin(0, 0.5).setVisible(false);   // under the picture: beside it there are only about 40 units before the logo, on any screen
      this.setProfile(profile);
      // The four round buttons stand in a column down the right edge, top to bottom: help, settings, theme store, leaderboard.
      const x = width - 22, step = 48;
      this.help = new GB.IconButton(scene, { x, y, icon: 'ui/icon-help', onClick: onHelp });   // ? : how to play
      this.settings = new GB.IconButton(scene, { x, y: y + step, icon: 'ui/icon-gear', onClick: onSettings });
      this.themes = new GB.IconButton(scene, { x, y: y + step * 2, icon: 'ui/icon-easel', onClick: onThemes });   // easel: the theme store
      this.leaderboard = new GB.IconButton(scene, { x, y: y + step * 3, icon: 'ui/icon-trophy', onClick: onLeaderboard });
    }

    /**
     * The pop on the four round buttons (?, easel, trophy, gear), played when Blinko Legacy is switched on: a flash fills each button and a ring of gold and
     * white sparks flies outward, stopping inside the button's own edge and fading out there. `into` is the container the buttons live in (so the sparks
     * move with them); `scene` supplies tweens and the Motion setting. Nothing plays with Motion effects off.
     */
    pop(scene, into) {
      if (!GB.Motion.enabled(scene.settings)) return;
      const R = 18, REACH = 14, N = 10, ms = 460, colours = [0xffd34d, 0xffffff];
      [this.help, this.settings, this.themes, this.leaderboard].forEach(btn => {
        const x = btn.bg.x, y = btn.bg.y;
        const flash = scene.add.circle(x, y, R - 1, 0xffffff, 0.5);
        if (into) into.add(flash);
        scene.tweens.add({ targets: flash, alpha: 0, duration: 280, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2 + (i % 2 ? 0.15 : 0), reach = i % 2 ? REACH * 0.7 : REACH;
          const dot = scene.add.circle(x, y, i % 2 ? 1.8 : 2.6, colours[i % 3 === 0 ? 0 : 1]);
          if (into) into.add(dot);
          scene.tweens.add({ targets: dot, x: x + Math.cos(a) * reach, y: y + Math.sin(a) * reach, scale: 0.4, duration: ms, ease: 'Cubic.easeOut', onComplete: () => dot.destroy() });
          scene.tweens.add({ targets: dot, alpha: 0, delay: ms * 0.45, duration: ms * 0.55 });
        }
      });
    }

    /** Who is playing changed. */
    setProfile(profile) { this.profile = profile || null; this.paintName(); }

    /** The name beside the picture: only on a wide screen (on a phone it ran over the logo; the Account drawer has it there), and shortened to end before the logo. */
    paintName() {
      const scene = this.scene, p = this.profile, wide = (globalThis.innerWidth || 0) >= WIDE_PX || !!(globalThis.matchMedia && globalThis.matchMedia('(hover: hover) and (pointer: fine)').matches);   // a wide window, or a mouse (a computer or the Windows app) even in a narrow one
      const name = p && p.name ? String(p.name) : p && p.id ? GB.CONFIG.player.name : 'Guest';   // the same words as the Account drawer
      const show = wide && !!name;
      this.name.setText(name).setVisible(show);
      if (!show) return;
      const logo = this.avoid, edge = logo && logo.scene ? logo.x - logo.displayWidth / 2 : GB.CONFIG.width / 2;
      this.name.setScale(1);
      GB.ui.fit(scene, this.name, edge - this.name.x - 8);
    }

    /** The top row only: the picture and ring, and the help button beside the first of the right-hand column (what the logo is centred under). */
    get rowParts() { return [this.portrait, this.ring, ...this.help.parts]; }

    get parts() { return [this.portrait, this.ring, this.name, ...this.help.parts, ...this.settings.parts, ...this.themes.parts, ...this.leaderboard.parts]; }
  }

  GB.MenuTopBar = MenuTopBar;
})(globalThis.GBlinko = globalThis.GBlinko || {});
