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

    get parts() { return [this.portrait, this.ring, this.nameText, ...this.help.parts, ...this.themes.parts, ...this.leaderboard.parts, ...this.settings.parts]; }
  }

  GB.MenuTopBar = MenuTopBar;
})(globalThis.GBlinko = globalThis.GBlinko || {});
