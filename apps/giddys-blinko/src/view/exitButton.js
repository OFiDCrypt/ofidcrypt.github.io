/**
 * The way out of a round: a small round button (a door with an arrow) on the left, under the points, while playing, and an "are you sure?" box. While the box is up the
 * round is paused (the scene checks `open`). "Leave round" fades back to the home screen; nothing is scored and no result is sent, so the round simply ends
 * unfinished. "Keep playing" closes the box and play carries on.
 */
(function (GB) {
  'use strict';

  const DEPTH = 60, SIZE = 30;

  class ExitButton {
    constructor(scene, { onLeave } = {}) {
      this.scene = scene; this.onLeave = onLeave; this.open = false; this.shown = false;
      const { width } = GB.CONFIG;
      this.x = 22;   // the left edge, under the points: the top right belongs to the timer and the card tray
      this.bg = scene.add.image(0, 0, 'ui/icon-bg').setDisplaySize(SIZE, SIZE).setDepth(DEPTH - 20).setVisible(false).setInteractive({ useHandCursor: true });
      this.icon = scene.add.image(0, 0, 'ui/icon-exit').setDisplaySize(SIZE, SIZE).setDepth(DEPTH - 19.9).setVisible(false);
      this.bg.on('pointerdown', () => this.ask());
      // the box
      const cx = width / 2;
      this.dim = scene.add.rectangle(cx, 320, width + 600, 2400, 0x0b0618, 0.72).setDepth(DEPTH).setVisible(false).setInteractive();
      this.panel = scene.add.graphics().setDepth(DEPTH + 1).setVisible(false);
      this.title = GB.ui.text(scene, cx, 0, 'Leave this round?', { fontSize: '24px', fontStyle: 'bold', color: '#ffd34d', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5).setDepth(DEPTH + 2).setVisible(false);
      this.body = GB.ui.text(scene, cx, 0, 'Your score for this round will not be kept.', { fontSize: '15px', color: '#ffffff', align: 'center', wordWrap: { width: 250 } }).setOrigin(0.5).setDepth(DEPTH + 2).setVisible(false);
      this.keep = new GB.Button(scene, { x: cx, y: 0, label: 'Keep playing', variant: 'secondary', onClick: () => this.close() });
      this.leave = new GB.Button(scene, { x: cx, y: 0, label: 'Leave round', variant: 'secondary', onClick: () => this.confirm() });
      this.buttons = [this.keep, this.leave];
      this.buttons.forEach(b => b.parts.forEach((o, i) => o.setDepth(DEPTH + 2 + i * 0.1).setVisible(false)));
      this.place();
    }

    /** Put the button under the timer (below the notch) and centre the box on the screen. */
    place() {
      const top = GB.View.top();
      this.y = top + 84;
      [this.bg, this.icon].forEach(o => o.setPosition(this.x, this.y));
      const cy = top + 250;
      this.panel.clear().fillStyle(0x1a0f33, 0.96).fillRoundedRect(GB.CONFIG.width / 2 - 140, cy - 100, 280, 218, 18).lineStyle(3, 0xf5c542, 1).strokeRoundedRect(GB.CONFIG.width / 2 - 140, cy - 100, 280, 218, 18);
      this.title.setY(cy - 66); this.body.setY(cy - 30);
      this.keep.parts.forEach(o => o.setY(cy + 22)); this.leave.parts.forEach(o => o.setY(cy + 78));
      if (this.keep.icon) this.keep.icon.setY(cy + 22);
    }

    /** Show the button while a round is being played, hide it otherwise (called every frame by the scene). */
    setShown(on) {
      on = !!on;
      if (on !== this.shown) { this.shown = on; this.bg.setVisible(on); this.icon.setVisible(on); if (!on && this.open) this.close(); if (on) this.place(); }
    }

    /** True when a tap at game point (x, y) is on the button: the scene then does not also drop a ball. */
    hit(x, y) {
      return this.shown && Math.abs(x - this.x) <= SIZE / 2 + 4 && Math.abs(y - this.y) <= SIZE / 2 + 4;
    }

    ask() {
      if (!this.shown || this.open) return;
      this.open = true; this.place();
      [this.dim, this.panel, this.title, this.body].forEach(o => o.setVisible(true));
      this.buttons.forEach(b => b.parts.forEach(o => o.setVisible(true)));
    }

    close() {
      this.open = false;
      [this.dim, this.panel, this.title, this.body].forEach(o => o.setVisible(false));
      this.buttons.forEach(b => b.parts.forEach(o => o.setVisible(false)));
    }

    confirm() { this.close(); this.setShown(false); if (this.onLeave) this.onLeave(); }
  }

  GB.ExitButton = ExitButton;
})(globalThis.GBlinko = globalThis.GBlinko || {});
