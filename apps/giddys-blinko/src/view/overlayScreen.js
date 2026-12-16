/**
 * A full-screen panel opened from the home screen (settings, leaderboard, profile notice).
 * Subclasses fill it in build(); this class owns opening, closing and the BACK button.
 */
(function (GB) {
  'use strict';

  class OverlayScreen {
    constructor(scene, { onClose }) {
      this.scene = scene;
      this.onClose = onClose;
      this.isOpen = false;
      this.layer = scene.add.container(0, 0).setDepth(12).setVisible(false);
    }

    text(x, y, message, style) {
      return GB.ui.text(this.scene, x, y, message, { fontFamily: 'sans-serif', color: '#ffffff', align: 'center', ...style }).setOrigin(0.5);
    }

    /** Subclasses return the pieces (besides the background and BACK button) to show. */
    build(_theme) { return []; }

    open(theme) {
      const { width, height } = GB.CONFIG;
      this.theme = theme;
      this.layer.removeAll(true);
      const back = new GB.Button(this.scene, { x: width / 2, y: 604, label: 'BACK', variant: 'primary', tint: theme.colors.menuButton, onClick: () => this.close() });
      this.back = back.label;
      const parts = [this.scene.add.rectangle(width / 2, height / 2, width, height, theme.colors.menuDim, 0.97), ...this.build(theme), ...back.parts];
      parts.forEach(p => this.layer.add(p));
      this.layer.setVisible(true);
      this.isOpen = true;
    }

    close() {
      this.layer.setVisible(false);
      this.isOpen = false;
      if (this.onClose) this.onClose();
    }
  }

  GB.OverlayScreen = OverlayScreen;
})(globalThis.GB = globalThis.GB || {});
