/**
 * The theme store, opened from the easel button on the home screen. It shows card back colour themes as preview tiles in two
 * categories (the Classic collection, the Liquidity UI Partner Palette from Trip Sheet, and Blinko's own menu looks: Blinko Legacy, id blinko/legacy, which changes how the drawers look; available to everyone for now). Blinko Original is the one in use;
 * every other tile is locked behind a padlock and says "Coming soon" until the host unlocks it (bridge.isThemeOwned, fed by the host's
 * `unlockedThemes` option, game.setThemes() or an iframe 'themes' message). Tapping an owned tile chooses it and tells the host
 * (onAction 'theme-selected'); tapping a locked one tells the host (onAction 'unlock-theme'), which may open its own screen.
 * Tiles come from GB.CONFIG.themeStore. Choosing a theme records the choice and every card back repaints in it (GB.CardBack.change, run from bridge.onThemeApplied).
 */
(function (GB) {
  'use strict';

  const TILE_GAP_MS = 45;   // the tiles glide in a little closer together than rows do: there are nine of them
  const COLS = 3, RATIO = 109 / 78;   // a tile is as tall as a card back

  class ThemeStoreScreen extends GB.OverlayScreen {
    get title() { return 'Theme store'; }

    begin(theme) {
      this.tab = 0;
      this.scene.bridge.onThemesChanged = () => this.refresh();
      super.begin(theme);
    }

    /** Redraw after the host changed what the player owns or after a choice, staying on the same tab. */
    refresh() { if (this.isOpen) this.render(); }

    build() {
      const cw = this.cw, scene = this.scene, cols = GB.CONFIG.themeStore.collections, u = px => this.u(px);
      this.pages = [];
      this.tabs = [];
      this.gap = u(10);
      this.tw = (cw - 2 * this.gap) / COLS;
      this.th = this.tw * RATIO;
      const parts = [], tabGap = u(8), tabW = (cw - tabGap * (cols.length - 1)) / cols.length, tabH = u(44);
      cols.forEach((c, i) => {
        const chip = this.chip(tabW / 2 + i * (tabW + tabGap), tabH / 2, tabW, tabH, c.tab.join('\n'), { size: c.tab.length > 1 ? 11 : 14, onClick: () => this.turnTo(i) });
        this.tabs.push(chip);
        parts.push(...chip.parts);
      });
      const top = tabH + u(36);
      this.caption = this.say(0, tabH + u(12), '', { size: 11, bold: true, color: 'mut', upper: true });
      parts.push(this.caption);
      cols.forEach(c => { const page = []; c.items.forEach((it, n) => page.push(...this.tile(c, it, n, top))); this.pages.push(page); parts.push(...page); });
      const rows = Math.ceil(Math.max(...cols.map(c => c.items.length)) / COLS), gridBottom = top + rows * this.th + (rows - 1) * this.gap;
      this.toastY = gridBottom + u(22);
      this.toast = this.say(cw / 2, this.toastY, 'Coming soon', { size: 17, bold: true, color: 'ink', ox: 0.5, oy: 0.5, align: 'center' }).setAlpha(0);
      parts.push(this.toast);
      this.contentH = gridBottom + u(44);
      this.showTab(this.tab);
      return parts;
    }

    /** One tile is a container (picture, frame, name strip, padlock), so it can lift, grow and shake as one piece. Returns [container]. */
    tile(c, it, n, top) {
      const scene = this.scene, TILE_W = this.tw, TILE_H = this.th, tk = this.tk, n0 = GB.Tokens.num;
      const x = TILE_W / 2 + (n % COLS) * (TILE_W + this.gap);
      const y = top + Math.floor(n / COLS) * (TILE_H + this.gap) + TILE_H / 2;
      const bridge = scene.bridge, id = c.id + '/' + it.id, owned = bridge.isThemeOwned(id), menu = c.kind === 'menu', used = menu ? bridge.menuLook() === it.id : bridge.selectedTheme() === id;
      const box = scene.add.container(x, y);
      const img = scene.add.image(0, 0, 'store/' + c.id + '/' + it.id).setDisplaySize(TILE_W, TILE_H).setAlpha(owned ? 1 : 0.55).setInteractive({ useHandCursor: true });
      const frame = scene.add.graphics();
      frame.lineStyle(used ? this.u(3.5) : this.u(2), used ? n0(tk.acc) : n0(tk.line), used ? 1 : owned ? 0.9 : 0.55).strokeRoundedRect(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 7);
      const strip = scene.add.rectangle(0, TILE_H / 2 - 12, TILE_W - 2, 22, 0x120a24, 0.78);
      const name = this.say(0, TILE_H / 2 - 12, used ? 'IN USE' : it.name, { size: 10, bold: true, color: used ? '#ffd34d' : '#ffffff', align: 'center', ox: 0.5, oy: 0.5, wrap: TILE_W - 6 });
      [img, frame, strip, name].forEach(p => box.add(p));
      if (!owned) { box.add(scene.add.image(0, -8, 'ui/icon-bg').setDisplaySize(34, 34)); box.add(scene.add.image(0, -8, 'ui/lock').setDisplaySize(24, 24)); }
      box.home = { x, y };
      box.pic = img;   // the tappable picture
      img.on('pointerdown', () => {
        this.stopSweep();   // a tile tapped while the page is still gliding in: everything is in its place first
        if (scene.sfx) scene.sfx.click();
        const data = { id, collection: c.id, name: it.name };
        if (!owned) { if (!bridge.action('unlock-theme', data)) this.soon(box); return; }
        if (used && !menu) { this.lift(box, false); return; }
        if (menu) {   // a menu look: tap to use it, tap again to go back to the Liquidity look
          const on = !used;
          bridge.setMenuLook(on ? it.id : 'liquidity');
          bridge.action('theme-selected', { ...data, kind: 'menu', selected: on });
          return;
        }
        bridge.setThemes({ selected: id });
        bridge.action('theme-selected', data);
      });
      return [box];
    }

    /** The tile rises toward the player, grows and settles back (a happy bounce for an owned tile, the first half of the "not yet" reply for a locked one). */
    lift(box, locked) {
      const scene = this.scene, { x, y } = box.home;
      scene.tweens.killTweensOf(box);
      box.setPosition(x, y).setScale(1);
      if (this.layer.bringToTop) this.layer.bringToTop(box);
      if (!GB.Motion.enabled(scene.settings)) return;
      const pic = box.list && box.list[0];   // a locked picture is dimmed; while it is lifted it shows clearly
      if (locked && pic) scene.tweens.add({ targets: pic, alpha: 1, duration: 170, yoyo: true, hold: 420 });
      scene.tweens.add({ targets: box, scale: 1.32, y: y - 14, duration: 170, ease: 'Quad.easeOut', yoyo: true, hold: locked ? 420 : 60, onComplete: () => box.setPosition(x, y).setScale(1) });
    }

    /** A tap on a locked tile: the "not yet" rattle, the tile lifts and grows, shakes sideways while it is up, and "Coming soon" shows for a moment. */
    soon(box) {
      const scene = this.scene, { x, y } = box.home;
      if (scene.sfx && scene.sfx.rattle) scene.sfx.rattle(0.35);
      this.lift(box, true);
      if (GB.Motion.enabled(scene.settings) && scene.tweens.addCounter) {
        const kf = [0, -6, 5, -4, 3, 0];
        scene.tweens.addCounter({ from: 0, to: 1, duration: 420, delay: 160, onUpdate: tw => {
          const i = tw.getValue() * (kf.length - 1), a = Math.min(kf.length - 2, Math.floor(i));
          box.x = x + kf[a] + (kf[a + 1] - kf[a]) * (i - a);
        }, onComplete: () => { box.x = x; } });
      }
      scene.tweens.killTweensOf(this.toast);
      this.toast.setAlpha(1).setScale(1).setY(this.toastY);
      scene.tweens.add({ targets: this.toast, y: this.toastY - 10, scale: 1.2, duration: 160, ease: 'Quad.easeOut', yoyo: true, hold: 500 });
      scene.tweens.add({ targets: this.toast, alpha: 0, delay: 1100, duration: 400 });
    }

    /** A tap on a tab: its tiles glide in from the side it is on, like turning a page of the help guide. */
    turnTo(i) {
      const before = this.tab;
      if (i === before) return;
      this.stopSweep();
      this.showTab(i);
      this.sweep({ groups: [[this.caption], ...this.pages[i].map(box => [box])], dir: i > before ? 1 : -1, gap: TILE_GAP_MS });
    }

    showTab(i) {
      this.tab = i;
      this.pages.forEach((p, k) => p.forEach(o => o.setVisible(k === i)));
      this.tabs.forEach((t, k) => t.setOn(k === i));
      this.caption.setText(i === 0 ? 'Card back colours \u00b7 more coming soon' : i === 1 ? 'Colours from Trip Sheet \u00b7 coming soon' : GB.CONFIG.themeStore.collections[i].caption);
    }
  }

  GB.ThemeStoreScreen = ThemeStoreScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
