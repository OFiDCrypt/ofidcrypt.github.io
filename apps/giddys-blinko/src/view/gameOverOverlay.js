/**
 * The game-over panel shown over the zoomed-in character. It is drawn at the middle of the
 * (zoomed) camera and shrunk by the zoom, so the text is the normal size and crisp on screen
 * while the character stays big behind it. This is a mock-up layout: adjust LAYOUT to taste.
 */
(function (GB) {
  'use strict';

  // Positions are in normal screen units, measured from the top-left of the 360 x 640 screen.
  const LAYOUT = { titleY: 78, pointsY: 150, detailY: 196, promptY: 604 };

  class GameOverOverlay {
    constructor(scene) {
      this.scene = scene;
      this.layer = null;
      this.visible = false;
    }

    /** focus = { x, y, zoom } of the zoomed camera centre. stats = { points, caught, lost, coins, elapsed }. */
    show(focus, stats) {
      const { width, height } = GB.CONFIG, scene = this.scene;
      this.hide();
      const k = 1 / focus.zoom;
      const text = (x, y, msg, style) => GB.ui.text(scene, x - width / 2, y - height / 2, msg, {
        fontFamily: 'sans-serif', color: '#ffffff', align: 'center', stroke: '#000000', strokeThickness: 4, ...style,
      }).setOrigin(0.5);

      const parts = [
        text(width / 2, LAYOUT.titleY, 'GAME OVER', { fontSize: '44px', fontStyle: 'bold', strokeThickness: 6 }),
        text(width / 2, LAYOUT.pointsY, `${stats.points} pts`, { fontSize: '34px', fontStyle: 'bold', color: '#ffe9a8' }),
        text(width / 2, LAYOUT.detailY, `${stats.caught} caught  ·  ${stats.coins} collected  ·  ${stats.elapsed.toFixed(1)}s`, { fontSize: '16px', strokeThickness: 3 }),
        text(width / 2, LAYOUT.promptY, 'Tap to continue', { fontSize: '18px', strokeThickness: 3 }),
      ];
      this.layer = scene.add.container(focus.x, focus.y, parts).setDepth(10).setScale(k).setAlpha(0);
      scene.tweens.add({ targets: this.layer, alpha: 1, duration: 450, ease: 'Quad.easeOut' });
      this.visible = true;
    }

    /** Fade out over `ms`, then remove. */
    fadeOut(ms = 300) {
      if (!this.layer) return;
      const layer = this.layer;
      this.scene.tweens.add({ targets: layer, alpha: 0, duration: ms, onComplete: () => { if (this.layer === layer) this.hide(); } });
    }

    hide() {
      if (this.layer) { this.scene.tweens.killTweensOf(this.layer); this.layer.destroy(); this.layer = null; }
      this.visible = false;
    }
  }

  GB.GameOverOverlay = GameOverOverlay;
})(globalThis.GB = globalThis.GB || {});
