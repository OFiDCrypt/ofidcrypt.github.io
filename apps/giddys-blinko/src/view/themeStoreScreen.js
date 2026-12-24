/**
 * The theme store, opened from the easel button on the home screen (Madden, Dec 24 2026: app looks and card backs apart, with a first screen).
 *
 *   First screen  two big cards: APP LOOK (how the menus, buttons and drawers look) and CARD BACKS (the back of every card in the game). Each shows
 *                 the one in use; a tap opens its section, and the arrow in the header comes back here.
 *   App look      Blinko's own look (blinko/legacy, the default, open to everyone) and Trip Sheet's look (trip-sheet/liquidity: the Liquidity UI,
 *                 coloured by the card back in use). Trip Sheet's look is open to players whose account is linked to Trip Sheet (it comes with the
 *                 Original gold card back), or unlocked with points; while it is locked a line under the tiles says so.
 *   Card backs    the CLASSIC and PARTNER tabs: the Classic collection and the Partner Palette from Trip Sheet. Blinko Original is open to everyone.
 *
 * Every locked tile shows a padlock (a tap makes it lift and shake) until the host unlocks it (bridge.isThemeOwned, fed by the host's
 * `unlockedThemes` option, game.setThemes() or an iframe 'themes' message). Tapping an owned tile chooses it and tells the host
 * (onAction 'theme-selected', with kind 'menu' for an app look); tapping a locked one tells the host (onAction 'unlock-theme'), which may open its
 * own screen. When the host unlocks a tile the player asked for, it goes straight into use and the unlock plays on it (celebrate, GB.UnlockFx).
 * Tiles come from GB.CONFIG.themeStore. Choosing a card back records the choice and every card back repaints in it (GB.CardBack.change, run from
 * bridge.onThemeApplied); choosing an app look repaints the menus (bridge.setMenuLook).
 */
(function (GB) {
  'use strict';

  const TILE_GAP_MS = 45;   // the tiles glide in a little closer together than rows do: there are nine of them
  const COLS = 3, RATIO = 109 / 78;   // a tile is as tall as a card back
  const BURST_IN = ['classic', 'looks'];   // the pop when a tile is chosen plays for Classic card backs and app looks only
  const HOME_PIC_PX = 104;   // the height of the picture on each first-screen card

  const sectionOf = c => c.section || 'cards';

  class ThemeStoreScreen extends GB.OverlayScreen {
    get title() { return 'Theme store'; }
    get icon() { return 'ui/icon-easel'; }

    begin(theme) {
      this.view = 'home';   // every visit starts on the first screen
      this.tab = 0;         // the card back tab (CLASSIC)
      this.openedFrom = typeof this.drawer.returnTo === 'string' ? this.drawer.returnTo : null;   // the store opened from another screen of this drawer (Account): its arrow, on the first screen
      this.scene.bridge.onThemesChanged = () => this.refresh();
      super.begin(theme);
    }

    /** Redraw after the host changed what the player owns or after a choice, staying where the player is. Held back while an unlock is playing (it would wipe the tile mid-show), then done once. */
    refresh() {
      if (!this.isOpen) return;
      if (this.celebrating) { this.stale = true; return; }
      this.render();
    }

    /** The collections of one section ('look' or 'cards'), each with its index in the config. */
    sectionCols(section) { return GB.CONFIG.themeStore.collections.map((c, i) => ({ c, i })).filter(({ c }) => sectionOf(c) === section); }

    cardCols() { return this.sectionCols('cards'); }

    /** Open a section ('look' or 'cards', with the card back tab to show), or the first screen ('home'). Its pieces glide in from the side it is on. */
    show(view, tab) {
      if (view === this.view && (tab === undefined || tab === this.tab)) return;
      this.stopSweep();
      const dir = view === 'home' ? -1 : 1;
      this.view = view;
      if (tab !== undefined) this.tab = tab;
      this.render();
      if (typeof this.drawer.scroll === 'number') { this.drawer.scroll = 0; this.drawer.contentChanged(); }   // a new page starts at the top
      this.sweep({ groups: this.glideGroups(), dir, gap: TILE_GAP_MS });
    }

    goHome() { this.show('home'); }

    /** What glides in when a page opens: the caption, then the cards or tiles one after another. */
    glideGroups() {
      if (this.view === 'home') return [[this.caption], ...(this.homeCards || [])];
      const tiles = this.view === 'cards' ? this.pages[this.cardCols()[this.tab].i] : this.pages.flat();
      return [[this.caption], ...tiles.map(box => [box]), [this.lookNote]];
    }

    /**
     * The host has just unlocked a card back (or app look) the player asked for: the store turns to its section and tab and the unlock plays on its tile
     * (GB.UnlockFx: the padlock pops, the tile comes forward and slams back with a shake and sparks). The tile already shows IN USE: the unlock put it on.
     */
    celebrate(id) {
      if (!this.isOpen) return false;
      const found = this.findItem(id);
      if (!found) return false;
      const ci = GB.CONFIG.themeStore.collections.indexOf(found.c), section = sectionOf(found.c);
      const tab = section === 'cards' ? this.cardCols().findIndex(x => x.i === ci) : undefined;
      if (section !== this.view || (tab !== undefined && tab !== this.tab)) { this.view = section; if (tab !== undefined) this.tab = tab; this.render(); }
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
      this.pages = cols.map(() => []);
      this.tabs = [];
      this.homeCards = null;
      this.lookNote = null;
      this.gap = u(10);
      this.tw = (cw - 2 * this.gap) / COLS;
      this.th = this.tw * RATIO;
      // The header's arrow: back to the first screen from a section; on the first screen, back to the screen the store was opened from (if any).
      if (this.drawer.screen === this && this.drawer.setReturn) this.drawer.setReturn(this.view === 'home' ? this.openedFrom : () => this.goHome());
      const parts = [];
      let capY = 0, top = u(24);
      if (this.view === 'cards') {   // the CLASSIC and PARTNER tabs
        const cards = this.cardCols(), tabGap = u(8), tabW = (cw - tabGap * (cards.length - 1)) / cards.length, tabH = u(44);
        cards.forEach(({ c }, k) => {
          const chip = this.chip(tabW / 2 + k * (tabW + tabGap), tabH / 2, tabW, tabH, c.tab.join('\n'), { size: c.tab.length > 1 ? 11 : 14, onClick: () => this.turnTo(k) });
          this.tabs.push(chip);
          parts.push(...chip.parts);
        });
        capY = tabH + u(12); top = tabH + u(36);
      }
      // The line at the top, in Trip Sheet's section-label style: a small bold upper-case label in muted gold, a bullet, then the note in --ink.
      this.capLabel = this.say(0, 0, '', { size: 11, bold: true, color: this.tk.legacy ? this.tk.gzs : 'mut', upper: true });
      this.capDot = this.say(0, 0, '\u2022', { size: 11, bold: true, color: this.tk.legacy ? this.tk.gzs : 'mut' });
      this.capNote = this.say(0, 0, '', { size: 11, bold: true, color: 'ink' });
      this.caption = scene.add.container(0, capY, [this.capLabel, this.capDot, this.capNote]);
      parts.push(this.caption);

      if (this.view === 'home') {
        const home = GB.CONFIG.themeStore.home || {};
        this.setCaption(home.label || 'Choose', home.note || '');
        const built = this.buildHome(top);
        parts.push(...built.parts);
        this.contentH = built.bottom;
        return parts;
      }

      const list = this.sectionCols(this.view);
      list.forEach(({ c, i }) => { c.items.forEach((it, n) => this.pages[i].push(...this.tile(c, it, n, top))); parts.push(...this.pages[i]); });
      const rows = Math.ceil(Math.max(...list.map(({ c }) => c.items.length)) / COLS);
      let bottom = top + rows * this.th + (rows - 1) * this.gap;
      if (this.view === 'look') {
        const lc = list[0] && list[0].c;
        this.setCaption(lc ? lc.label : 'App look', lc ? lc.note : '');
        // While Trip Sheet's look is locked, say how to get it for free.
        const lockedFree = list.some(({ c }) => c.items.some(it => it.linkedFree && !scene.bridge.isThemeOwned(GB.ThemeIds.storeId(c, it))));
        if (lockedFree && GB.CONFIG.themeStore.lookNote) {
          this.lookNote = this.say(0, bottom + u(14), GB.CONFIG.themeStore.lookNote, { size: 13, color: 'mut', wrap: cw, spacing: 3 });
          parts.push(this.lookNote);
          bottom += u(14) + this.textH(this.lookNote, u(18));
        }
      } else this.showTab(this.tab);
      this.contentH = bottom;
      return parts;
    }

    /**
     * The first screen: one big card per section, full width, the picture of what is in use on the left, then the section's name, a line on what it
     * changes, and what is in use now; an arrow on the right. The whole card is one button. Returns { parts, bottom }.
     */
    buildHome(top) {
      const scene = this.scene, cw = this.cw, u = px => this.u(px), tk = this.tk, cfg = GB.CONFIG.themeStore, bridge = scene.bridge;
      const sec = cfg.sections || {}, pad = u(12), ph = u(HOME_PIC_PX), pw = ph / RATIO, ch = ph + 2 * pad, gapY = u(14);
      const parts = [], groups = [];
      const rows = [
        { view: 'look', title: (sec.look && sec.look.title) || 'App look', body: (sec.look && sec.look.body) || '', used: this.findItem(GB.ThemeIds.lookId(bridge.menuLook())) },
        { view: 'cards', title: (sec.cards && sec.cards.title) || 'Card backs', body: (sec.cards && sec.cards.body) || '', used: this.findItem(bridge.selectedTheme()) },
      ];
      let y = top;
      rows.forEach(r => {
        const box = scene.add.container(0, y), bg = this.card(0, 0, cw, ch);
        const hit = scene.add.rectangle(cw / 2, ch / 2, cw, ch, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
        box.add([bg, hit]);
        if (r.used) {
          const pic = scene.add.image(pad + pw / 2, pad + ph / 2, 'store/' + r.used.c.id + '/' + r.used.it.id).setDisplaySize(pw, ph);
          const fr = scene.add.graphics().lineStyle(u(2), GB.Tokens.num(tk.line), 0.9).strokeRoundedRect(pad, pad, pw, ph, u(6));
          box.add([pic, fr]);
        }
        const tx = pad + pw + u(14), tw = cw - tx - u(34);
        const head = this.say(tx, 0, r.title, { size: 18, bold: true, wrap: tw });
        const body = this.say(tx, 0, r.body, { size: 13, color: 'mut', wrap: tw, spacing: 2 });
        const inUse = this.say(tx, 0, (cfg.inUse || 'In use').toUpperCase() + '  \u2022  ' + (r.used ? r.used.it.name : ''), { size: 11, bold: true, color: tk.legacy ? tk.gz : 'acc', wrap: tw });
        const hh = this.textH(head, u(22)), bh = this.textH(body, u(16)), ih = this.textH(inUse, u(14)), gap1 = u(4), gap2 = u(10);
        let ty = Math.max(pad, (ch - (hh + gap1 + bh + gap2 + ih)) / 2);
        head.setY(ty); ty += hh + gap1; body.setY(ty); ty += bh + gap2; inUse.setY(ty);
        const arrow = scene.add.graphics(), ax = cw - u(18), ay = ch / 2, s = u(7);
        arrow.lineStyle(u(3), GB.Tokens.num(tk.legacy ? tk.line : tk.acc), 1).beginPath().moveTo(ax - s / 2, ay - s).lineTo(ax + s / 2, ay).lineTo(ax - s / 2, ay + s).strokePath();
        box.add([head, body, inUse, arrow]);
        box.view = r.view;
        box.hit = hit;
        box.texts = { head, body, inUse };
        this.onTap([hit], () => { this.stopSweep(); if (scene.sfx) scene.sfx.click(); this.show(r.view); });
        parts.push(box); groups.push([box]);
        y += ch + gapY;
      });
      this.homeCards = groups;
      return { parts, bottom: y - gapY };
    }

    /** The collection and item with this id, or null. */
    findItem(id) {
      for (const c of GB.CONFIG.themeStore.collections) for (const it of c.items) if (GB.ThemeIds.storeId(c, it) === id) return { c, it };
      return null;
    }

    /** One tile is a container (picture, frame, name strip, padlock), so it can lift, grow and shake as one piece. Returns [container]. */
    tile(c, it, n, top) {
      const scene = this.scene, TILE_W = this.tw, TILE_H = this.th, tk = this.tk, n0 = GB.Tokens.num;
      const x = TILE_W / 2 + (n % COLS) * (TILE_W + this.gap);
      const y = top + Math.floor(n / COLS) * (TILE_H + this.gap) + TILE_H / 2;
      const bridge = scene.bridge, id = GB.ThemeIds.storeId(c, it), owned = bridge.isThemeOwned(id), menu = c.kind === 'menu';
      const used = menu ? bridge.menuLook() === it.look : bridge.selectedTheme() === id;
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
        const data = { id, collection: c.id, name: it.title || it.name };
        if (menu) data.kind = 'menu';
        if (!owned) { this.soon(box); const ask = () => bridge.action('unlock-theme', data); if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, ask); else ask(); return; }   // the reject plays first, then the host may offer to unlock
        if (used) { this.lift(box, false); return; }
        if (menu) {   // an app look: it goes into use (one look is always in use, so there is nothing to switch off)
          bridge.setMenuLook(it.look);
          bridge.action('theme-selected', { ...data, selected: true });
          this.pop(id, c.id); scene.pendingIconPop = true;   // the four top buttons pop too, once the drawer has slid away and they can be seen
          return;
        }
        bridge.setThemes({ selected: id });
        bridge.action('theme-selected', data);
        this.pop(id, c.id);
      });
      return [box];
    }

    /** A tile was just chosen: once the store has redrawn (a choice redraws every tile, maybe more than once), the tile now in use pops. Classic card backs and app looks only. */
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

    /** A tap on a card back tab: its tiles glide in from the side it is on, like turning a page of the help guide. */
    turnTo(k) {
      const before = this.tab;
      if (k === before || this.view !== 'cards') return;
      this.stopSweep();
      this.showTab(k);
      this.sweep({ groups: [[this.caption], ...this.pages[this.cardCols()[k].i].map(box => [box])], dir: k > before ? 1 : -1, gap: TILE_GAP_MS });
    }

    /** Show one card back tab (0 = CLASSIC, 1 = PARTNER): its tiles, its chip lit, its caption. */
    showTab(k) {
      const cards = this.cardCols();
      k = Math.max(0, Math.min(cards.length - 1, k));
      this.tab = k;
      cards.forEach(({ i }, n) => this.pages[i].forEach(o => o.setVisible(n === k)));
      this.tabs.forEach((t, n) => t.setOn(n === k));
      const c = cards[k].c;
      this.setCaption(c.label || 'Card backs', c.note || '');
    }

    /** The line at the top: LABEL • note. A long note shrinks a little rather than run off the edge. */
    setCaption(label, note) {
      this.capLabel.setText(String(label).toUpperCase());
      this.capNote.setText(note);   // sentence case, as written
      const w = typeof this.capLabel.width === 'number' ? this.capLabel.width : 0;
      const gap = this.u(7), dw = typeof this.capDot.width === 'number' ? this.capDot.width : 0;   // the same gap each side of the bullet
      this.capDot.setX(w + gap);
      if (this.capDot.setVisible) this.capDot.setVisible(!!note);
      this.capNote.setX(w + gap + dw + gap);
      const room = this.cw - (w + 2 * gap + dw), nw = typeof this.capNote.width === 'number' ? this.capNote.width : 0;
      if (this.capNote.setFontSize) this.capNote.setFontSize(this.u(11) * (nw > room && room > 0 ? room / nw : 1) + 'px');
    }
  }

  GB.ThemeStoreScreen = ThemeStoreScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
