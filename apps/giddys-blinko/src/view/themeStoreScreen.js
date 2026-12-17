/**
 * The theme store, opened from the easel button on the home screen. It shows card back colour themes as preview tiles in two
 * categories (the Classic collection and the Liquidity UI Partner Palette from Trip Sheet). Blinko Original is the one in use;
 * every other tile is locked behind a padlock and says "Coming soon" until the host unlocks it (bridge.isThemeOwned, fed by the host's
 * `unlockedThemes` option, game.setThemes() or an iframe 'themes' message). Tapping an owned tile chooses it and tells the host
 * (onAction 'theme-selected'); tapping a locked one tells the host (onAction 'unlock-theme'), which may open its own screen.
 * Tiles come from GB.CONFIG.themeStore. Choosing a theme records the choice and every card back repaints in it (GB.CardBack.change, run from bridge.onThemeApplied).
 */
(function (GB) {
  'use strict';

  const TOAST_Y = 554;   // halfway between the last row of tiles and the BACK button
  const TILE_GAP_MS = 45;   // the tiles glide in a little closer together than rows do: there are nine of them
  const COLS = 3, TILE_W = 78, TILE_H = 109, GAP_X = 14, GAP_Y = 14, TOP = 215;   // TOP: the tiles start as far below the caption as the caption is below the tabs

  class ThemeStoreScreen extends GB.OverlayScreen {
    open(theme) {
      this.tab = 0;
      this.scene.bridge.onThemesChanged = () => this.refresh();
      super.open(theme);
      this.showTab(0);
      this.sweep({ title: this.titleText, groups: [this.tabs.flatMap(t => [t.bg, t.label]), [this.caption], ...this.pages[0].map(box => [box])], gap: TILE_GAP_MS });
    }

    /** Redraw after the host changed what the player owns or after a choice, staying on the same tab. */
    refresh() {
      if (!this.isOpen) return;
      const tab = this.tab;
      super.open(this.theme);
      this.showTab(tab);
    }

    build() {
      const { width } = GB.CONFIG, scene = this.scene, cols = GB.CONFIG.themeStore.collections;
      this.pages = [];
      this.tabs = [];
      this.titleText = this.text(width / 2, 44, 'Theme store', { fontSize: '32px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      const parts = [this.titleText];
      const tabW = 160, left = width / 2 - tabW / 2 - 6;
      cols.forEach((c, i) => {
        const x = left + i * (tabW + 12), y = 98;
        const bg = scene.add.image(x, y, 'ui/pill-dark').setDisplaySize(tabW, 46).setInteractive({ useHandCursor: true });
        const label = this.text(x, y, c.tab.join('\n'), { fontSize: c.tab.length > 1 ? '11px' : '14px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 2, lineSpacing: 1 });
        bg.on('pointerdown', () => { if (scene.sfx) scene.sfx.click(); this.turnTo(i); });
        this.tabs.push({ bg, label });
        parts.push(bg, label);
        const page = [];
        c.items.forEach((it, n) => page.push(...this.tile(c, it, n)));
        this.pages.push(page);
        parts.push(...page);
      });
      this.caption = this.text(width / 2, 148, '', { fontSize: '13px', color: '#f6e7a8', stroke: '#000000', strokeThickness: 2 });
      this.toast = this.text(width / 2, TOAST_Y, 'Coming soon', { fontSize: '18px', fontStyle: 'bold', color: '#f6e7a8', stroke: '#000000', strokeThickness: 3 }).setAlpha(0);
      parts.push(this.caption, this.toast);
      return parts;
    }

    /** One tile is a container (picture, frame, name strip, padlock), so it can lift, grow and shake as one piece. Returns [container]. */
    tile(c, it, n) {
      const scene = this.scene, { width } = GB.CONFIG;
      const x = width / 2 + ((n % COLS) - (COLS - 1) / 2) * (TILE_W + GAP_X);
      const y = TOP + Math.floor(n / COLS) * (TILE_H + GAP_Y) + TILE_H / 2 - 40;
      const bridge = scene.bridge, id = c.id + '/' + it.id, owned = bridge.isThemeOwned(id), used = bridge.selectedTheme() === id;
      const box = scene.add.container(x, y);
      const img = scene.add.image(0, 0, 'store/' + c.id + '/' + it.id).setDisplaySize(TILE_W, TILE_H).setAlpha(owned ? 1 : 0.55).setInteractive({ useHandCursor: true });
      const frame = scene.add.graphics();
      frame.lineStyle(used ? 3 : owned ? 2 : 1.5, used ? 0xf5c542 : 0xf6e7a8, used ? 1 : owned ? 0.8 : 0.45).strokeRoundedRect(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 7);
      const strip = scene.add.rectangle(0, TILE_H / 2 - 12, TILE_W - 2, 22, 0x120a24, 0.78);
      const name = this.text(0, TILE_H / 2 - 12, used ? 'IN USE' : it.name, { fontSize: '10px', fontStyle: 'bold', color: used ? '#ffd34d' : '#ffffff', align: 'center', wordWrap: { width: TILE_W - 6 } });
      [img, frame, strip, name].forEach(p => box.add(p));
      if (!owned) { box.add(scene.add.image(0, -8, 'ui/icon-bg').setDisplaySize(34, 34)); box.add(scene.add.image(0, -8, 'ui/lock').setDisplaySize(24, 24)); }
      box.home = { x, y };
      img.on('pointerdown', () => {
        this.stopSweep();   // a tile tapped while the page is still gliding in: everything is in its place first
        if (scene.sfx) scene.sfx.click();
        const data = { id, collection: c.id, name: it.name };
        if (!owned) { if (!bridge.action('unlock-theme', data)) this.soon(box); return; }
        if (used) { this.lift(box, false); return; }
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
      this.toast.setAlpha(1).setScale(1).setY(TOAST_Y);
      scene.tweens.add({ targets: this.toast, y: TOAST_Y - 10, scale: 1.2, duration: 160, ease: 'Quad.easeOut', yoyo: true, hold: 500 });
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
      this.tabs.forEach((t, k) => { t.bg.setTint(k === i ? 0xffffff : 0x8a7fa8).setAlpha(k === i ? 1 : 0.7); t.label.setAlpha(k === i ? 1 : 0.7); });
      const c = GB.CONFIG.themeStore.collections[i];
      this.caption.setText(i === 0 ? 'Card back colours  ·  more coming soon' : 'Colours from Trip Sheet  ·  coming soon');
    }
  }

  GB.ThemeStoreScreen = ThemeStoreScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
