/**
 * The slim strip along the top of the home screen: who is playing on the left, help (?), the theme store (easel), leaderboard
 * and settings buttons on the right. Kept small so the character stays the focus.
 */
(function (GB) {
  'use strict';

  class MenuTopBar {
    /** profile = { id, name, avatarUrl } or null for a guest. */
    constructor(scene, { profile, onProfile, onLeaderboard, onSettings, onHelp, onThemes }) {
      const { width } = GB.CONFIG, y = 26;
      const pic = GB.CONFIG.player.avatar;   // the OFiDCrypt picture (falls back to the plain guest figure if it did not load)
      this.portrait = scene.add.image(26, y, scene.textures.exists(pic) ? pic : 'ui/avatar-guest').setDisplaySize(32, 32).setInteractive({ useHandCursor: true });
      this.ring = scene.add.image(26, y, 'ui/ring').setDisplaySize(36, 36).setTint(0xf5c542);
      this.nameText = GB.ui.text(scene, 48, y, profile && profile.name ? profile.name : GB.CONFIG.player.name, {
        fontSize: '14px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      this.portrait.on('pointerdown', () => onProfile && onProfile());
      this.nameText.on('pointerdown', () => onProfile && onProfile());
      this.help = new GB.IconButton(scene, { x: width - 166, y, icon: 'ui/icon-help', onClick: onHelp });   // ? : how to play
      this.themes = new GB.IconButton(scene, { x: width - 118, y, icon: 'ui/icon-easel', onClick: onThemes });   // easel: the theme store
      this.leaderboard = new GB.IconButton(scene, { x: width - 70, y, icon: 'ui/icon-trophy', onClick: onLeaderboard });
      this.settings = new GB.IconButton(scene, { x: width - 22, y, icon: 'ui/icon-gear', onClick: onSettings });
    }

    /**
     * The pop on the four round buttons (?, easel, trophy, gear), played when Blinko Legacy is switched on: a flash fills each button and a ring of gold and
     * white sparks flies outward, stopping inside the button's own edge and fading out there. `into` is the container the buttons live in (so the sparks
     * move with them); `scene` supplies tweens and the Motion setting. Nothing plays with Motion effects off.
     */
    pop(scene, into) {
      if (!GB.Motion.enabled(scene.settings)) return;
      const R = 18, REACH = 14, N = 10, ms = 460, colours = [0xffd34d, 0xffffff];
      [this.help, this.themes, this.leaderboard, this.settings].forEach(btn => {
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

    /** Who is playing changed: the name beside the picture. */
    setProfile(profile) { this.nameText.setText(profile && profile.name ? profile.name : GB.CONFIG.player.name); }

    get parts() { return [this.portrait, this.ring, this.nameText, ...this.help.parts, ...this.themes.parts, ...this.leaderboard.parts, ...this.settings.parts]; }
  }

  GB.MenuTopBar = MenuTopBar;
})(globalThis.GBlinko = globalThis.GBlinko || {});
