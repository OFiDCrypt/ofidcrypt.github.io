/**
 * The theme store, opened from the easel button on the home screen. It shows card back colour themes as preview tiles in two
 * categories (the Classic collection, the Liquidity UI Partner Palette from Trip Sheet, and Blinko's own menu looks: Blinko Legacy, id blinko/legacy, which changes how the drawers look; available to everyone for now). Blinko Original is the one in use;
 * every other tile is locked behind a padlock (a tap makes it lift and shake) until the host unlocks it (bridge.isThemeOwned, fed by the host's
 * `unlockedThemes` option, game.setThemes() or an iframe 'themes' message). Tapping an owned tile chooses it and tells the host
 * (onAction 'theme-selected'); tapping a locked one tells the host (onAction 'unlock-theme'), which may open its own screen.
 * When the host unlocks a tile the player asked for, it goes straight into use and the unlock plays on it (celebrate, GB.UnlockFx).
 * Tiles come from GB.CONFIG.themeStore. Choosing a theme records the choice and every card back repaints in it (GB.CardBack.change, run from bridge.onThemeApplied).
 */
(function (GB) {
  'use strict';

  const TILE_GAP_MS = 45;   // the tiles glide in a little closer together than rows do: there are nine of them
  const COLS = 3, RATIO = 109 / 78;   // a tile is as tall as a card back
  const BURST_IN = ['classic', 'blinko'];   // the pop when a tile is chosen plays in the Classic and Blinko tabs only

  class ThemeStoreScreen extends GB.OverlayScreen {
    get title() { return 'Theme store'; }
    get icon() { return 'ui/icon-easel'; }

    begin(theme) {
      this.tab = 0;
      this.scene.bridge.onThemesChanged = () => this.refresh();
      super.begin(theme);
    }

    /** Redraw after the host changed what the player owns or after a choice, staying on the same tab. Held back while an unlock is playing (it would wipe the tile mid-show), then done once. */
    refresh() {
      if (!this.isOpen) return;
      if (this.celebrating) { this.stale = true; return; }
      this.render();
    }

    /**
     * The host has just unlocked a card back (or look) the player asked for: the store turns to its tab and the unlock plays on its tile (GB.UnlockFx:
     * the padlock pops, the tile comes forward and slams back with a shake and sparks). The tile already shows IN USE: the unlock put it on.
     */
    celebrate(id) {
      if (!this.isOpen) return false;
      const cols = GB.CONFIG.themeStore.collections, tab = cols.findIndex(c => id.indexOf(c.id + '/') === 0);
      if (tab >= 0 && tab !== this.tab) this.showTab(tab);
      const box = this.pages.flat().find(b => b.tid === id);
      if (!box) return false;
      const scene = this.scene, lock = [scene.add.image(0, -8, 'ui/icon-bg').setDisplaySize(34, 34), scene.add.image(0, -8, 'ui/lock').setDisplaySize(24, 24)];
      lock.forEach(o => box.add(o));
      if (this.layer && this.layer.bringToTop) this.layer.bringToTop(box);
      this.celebrating = true;
      GB.UnlockFx.play(scene, { items: [box], lock, destroyLock: true, spark: { parent: box, x: 0, y: 0, w: this.tw, h: this.th }, onDone: () => {
        this.celebrating = false;
        if (this.stale) { this.stale = false; this.refresh(); }
      } });
      return true;
    }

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
      // The line under the tabs, in Trip Sheet's section-label style: a small bold upper-case label in muted gold, a bullet, then the note in --ink.
      this.capLabel = this.say(0, 0, '', { size: 11, bold: true, color: this.tk.legacy ? this.tk.gzs : 'mut', upper: true });
      this.capDot = this.say(0, 0, '\u2022', { size: 11, bold: true, color: this.tk.legacy ? this.tk.gzs : 'mut' });
      this.capNote = this.say(0, 0, '', { size: 11, bold: true, color: 'ink' });
      this.caption = scene.add.container(0, tabH + u(12), [this.capLabel, this.capDot, this.capNote]);
      parts.push(this.caption);
      cols.forEach(c => { const page = []; c.items.forEach((it, n) => page.push(...this.tile(c, it, n, top))); this.pages.push(page); parts.push(...page); });
      const rows = Math.ceil(Math.max(...cols.map(c => c.items.length)) / COLS), gridBottom = top + rows * this.th + (rows - 1) * this.gap;
      this.contentH = gridBottom;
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
      if (!owned) {
        box.add(scene.add.image(0, -8, 'ui/icon-bg').setDisplaySize(34, 34)); box.add(scene.add.image(0, -8, 'ui/lock').setDisplaySize(24, 24));
        const cost = bridge.themePrice ? bridge.themePrice(id) : null;   // the host's price for this one, in points
        if (cost) box.add(this.say(0, 18, cost.toLocaleString('en-US') + ' pts', { size: 11, bold: true, color: '#ffd34d', align: 'center', ox: 0.5, oy: 0.5, wrap: TILE_W - 6 }));
      }
      box.home = { x, y };
      box.pic = img;   // the tappable picture
      box.tid = id;
      this.onTap([img], () => {
        this.stopSweep();   // a tile tapped while the page is still gliding in: everything is in its place first
        if (scene.sfx) scene.sfx.click();
        const data = { id, collection: c.id, name: it.name };
        if (!owned) { this.soon(box); const ask = () => bridge.action('unlock-theme', data); if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, ask); else ask(); return; }   // the reject plays first, then the host may offer to unlock
        if (used && !menu) { this.lift(box, false); return; }
        if (menu) {   // a menu look: tap to use it, tap again to go back to the Liquidity look
          const on = !used;
          bridge.setMenuLook(on ? it.id : 'liquidity');
          bridge.action('theme-selected', { ...data, kind: 'menu', selected: on });
          if (on) { this.pop(id, c.id); scene.pendingIconPop = true; }   // the four top buttons pop too, once the drawer has slid away and they can be seen
          return;
        }
        bridge.setThemes({ selected: id });
        bridge.action('theme-selected', data);
        this.pop(id, c.id);
      });
      return [box];
    }

    /** A tile was just chosen: once the store has redrawn (a choice redraws every tile, maybe more than once), the tile now in use pops. Classic and Blinko tabs only. */
    pop(id, collection) {
      if (!BURST_IN.includes(collection)) return;
      const box = this.pages.flat().find(b => b.tid === id);
      if (box && box.pic) this.burst(box, this.tw, this.th);
    }

    /** The pop: a flash fills the chosen tile and a ring of sparks stops at its edge (shared with the unlock, GB.UnlockFx.burst). Skipped with Motion effects off. */
    burst(box, w, h) { GB.UnlockFx.burst(this.scene, box, 0, 0, w, h); }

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

    /** A tap on a locked tile: the "not yet" rattle, the tile lifts and grows and shakes sideways while it is up. */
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
      const c = GB.CONFIG.themeStore.collections[i], label = c.label || 'Card backs', note = c.note || '';
      this.capLabel.setText(label.toUpperCase());
      this.capNote.setText(note);   // sentence case, as written
      const w = typeof this.capLabel.width === 'number' ? this.capLabel.width : 0;
      const gap = this.u(7), dw = typeof this.capDot.width === 'number' ? this.capDot.width : 0;   // the same gap each side of the bullet
      this.capDot.setX(w + gap);
      this.capNote.setX(w + gap + dw + gap);
      const room = this.cw - (w + 2 * gap + dw), nw = typeof this.capNote.width === 'number' ? this.capNote.width : 0;   // a long note shrinks a little rather than run off the edge
      if (this.capNote.setFontSize) this.capNote.setFontSize(this.u(11) * (nw > room && room > 0 ? room / nw : 1) + 'px');
    }
  }

  GB.ThemeStoreScreen = ThemeStoreScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
