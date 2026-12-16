/**
 * The slim strip along the top of the home screen: who is playing on the left, the leaderboard
 * and settings buttons on the right. Kept small so the character stays the focus.
 */
(function (GB) {
  'use strict';

  class MenuTopBar {
    /** profile = { id, name, avatarUrl } or null for a guest. */
    constructor(scene, { profile, onProfile, onLeaderboard, onSettings }) {
      const { width } = GB.CONFIG, y = 26;
      this.portrait = scene.add.image(26, y, 'ui/avatar-guest').setDisplaySize(32, 32).setInteractive({ useHandCursor: true });
      this.ring = scene.add.image(26, y, 'ui/ring').setDisplaySize(36, 36).setTint(0xf5c542);
      this.nameText = GB.ui.text(scene, 48, y, profile && profile.name ? profile.name : 'Guest', {
        fontFamily: 'sans-serif', fontSize: '14px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      this.portrait.on('pointerdown', () => onProfile && onProfile());
      this.nameText.on('pointerdown', () => onProfile && onProfile());
      this.leaderboard = new GB.IconButton(scene, { x: width - 70, y, icon: 'ui/icon-trophy', onClick: onLeaderboard });
      this.settings = new GB.IconButton(scene, { x: width - 22, y, icon: 'ui/icon-gear', onClick: onSettings });
    }

    get parts() { return [this.portrait, this.ring, this.nameText, ...this.leaderboard.parts, ...this.settings.parts]; }
  }

  GB.MenuTopBar = MenuTopBar;
})(globalThis.GB = globalThis.GB || {});
