/**
 * A full-screen panel opened from the home screen (settings, leaderboard, profile notice).
 * Subclasses fill it in build(); this class owns opening, closing and the BACK button, and the entrance every menu screen shares with the help
 * guide: the title pops, and the things on the page glide in from the right one after another (sweep()).
 */
(function (GB) {
  'use strict';

  // The same numbers the help guide uses: the title grows from 0.6 in 320 ms with a small overshoot; each piece glides 40 units in 260 ms, the next one 80 ms later.
  const POP_MS = 320, POP_FROM = 0.6, GLIDE_MS = 260, GLIDE_PX = 40, FIRST_MS = 60, GAP_MS = 80;
  const clamp01 = v => Math.min(1, Math.max(0, v));
  const quadOut = t => t * (2 - t), backOut = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);

  class OverlayScreen {
    constructor(scene, { onClose }) {
      this.scene = scene;
      this.onClose = onClose;
      this.isOpen = false;
      this.layer = scene.add.container(0, 0).setDepth(12).setVisible(false);
    }

    text(x, y, message, style) {
      return GB.ui.text(this.scene, x, y, message, { color: '#ffffff', align: 'center', ...style }).setOrigin(0.5);
    }

    /** Subclasses return the pieces (besides the background and BACK button) to show. */
    build(_theme) { return []; }

    open(theme) {
      const { width } = GB.CONFIG;
      this.theme = theme;
      this.stopSweep();
      this.layer.removeAll(true);
      const back = new GB.Button(this.scene, { x: width / 2, y: 604, label: 'BACK', variant: 'primary', tint: theme.colors.menuButton, onClick: () => this.close() });
      this.back = back.label;
      const parts = [GB.ui.coverRect(this.scene, theme.colors.menuDim, 0.97), ...this.build(theme), ...back.parts];
      parts.forEach(p => this.layer.add(p));
      this.layer.setY(GB.View.shift()).setVisible(true);
      this.isOpen = true;
    }

    /**
     * The entrance. `title` pops; each of `groups` (a list of pieces that move together, like a row) glides in from the right (dir 1) or the left (dir -1).
     * `gap` = ms between one group and the next; `titleAt` and `from` = when the title and the groups started (a screen that is rebuilt part way carries on).
     * With Motion effects off everything is simply there.
     */
    sweep({ title = null, groups = [], dir = 1, gap = GAP_MS, from = Date.now(), titleAt = from } = {}) {
      const scene = this.scene;
      this.stopSweep();
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const run = this.sweeping = { t: 0, title, scale: title ? title.scaleX : 1, items: [] };
      groups.forEach((g, i) => g.filter(Boolean).forEach(o => run.items.push({ o, x: o.x, alpha: o.alpha, at: from + FIRST_MS + i * gap })));
      run.pose = now => {
        if (title && title.scene) title.setScale(run.scale * (POP_FROM + (1 - POP_FROM) * backOut(clamp01((now - titleAt) / POP_MS))));
        run.items.forEach(({ o, x, alpha, at }) => { if (o.scene) { const k = quadOut(clamp01((now - at) / GLIDE_MS)); o.x = x + dir * GLIDE_PX * (1 - k); o.setAlpha(alpha * k); } });
      };
      const now = Date.now(), end = Math.max(titleAt + POP_MS, ...run.items.map(i => i.at + GLIDE_MS));
      if (end <= now) { this.stopSweep(); return; }
      run.pose(now);
      scene.tweens.add({ targets: run, t: 1, duration: end - now + 20, onUpdate: () => { if (this.sweeping === run) run.pose(Date.now()); }, onComplete: () => { if (this.sweeping === run) this.stopSweep(); } });
    }

    /** Put everything in its place at once (the entrance has ended, or something is about to happen to the pieces). */
    stopSweep() {
      const run = this.sweeping;
      if (!run) return;
      this.sweeping = null;
      if (this.scene.tweens) this.scene.tweens.killTweensOf(run);
      run.pose && run.pose(Infinity);
    }

    close() {
      this.stopSweep();
      this.layer.setVisible(false);
      this.isOpen = false;
      if (this.onClose) this.onClose();
    }
  }

  GB.OverlayScreen = OverlayScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
