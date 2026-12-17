/**
 * The card collection screen, opened from the main menu. Cards the player owns show their
 * face and a count; the rest show a dark card back. Tap an owned card to see it large.
 * What a card is for is still to be decided; for now each one just scores its points.
 */
(function (GB) {
  'use strict';

  const CARD_W = 103, CARD_H = 144, COLS = 3, TOP = 175, ROW_GAP = 215;

  class CardBook {
    constructor(scene, { onClose }) {
      this.scene = scene;
      this.onClose = onClose;
      this.isOpen = false;
      this.theme = null;
      this.layer = scene.add.container(0, 0).setDepth(12).setVisible(false);
      this.detail = [];
      this.strips = [];   // the light passes on the small cards' holographic panels
    }

    text(x, y, message, style) {
      return GB.ui.text(this.scene, x, y, message, { color: '#ffffff', align: 'center', ...style }).setOrigin(0.5);
    }

    /** owned = { cardId: count }. Rebuilds the screen each time it opens so counts are current. */
    show(theme, owned) {
      const { width, height } = GB.CONFIG;
      const kinds = GB.CONFIG.card.kinds;
      const key = slot => GB.texKey(theme, slot);
      this.theme = theme;
      this.closeDetail();
      this.releaseStrips();
      this.layer.removeAll(true);

      const have = kinds.filter(k => owned[k.id] > 0).length;
      const parts = [
        GB.ui.coverRect(this.scene, theme.colors.menuDim, 0.97),
        this.text(width / 2, 44, 'Card collection', { fontSize: '30px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 }),
        this.text(width / 2, 80, `${have} / ${kinds.length} collected`, { fontSize: '16px' }),
        this.text(width / 2, 108, 'Cards drop from chests. Tap one you own to look closer.', { fontSize: '12px', wordWrap: { width: 300 } }),
      ];

      const tiles = {};
      kinds.forEach((kind, i) => {
        const col = i % COLS, row = Math.floor(i / COLS);
        const x = width / (COLS * 2) + col * (width / COLS), y = TOP + row * ROW_GAP + CARD_H / 2;
        const count = owned[kind.id] || 0;
        const card = this.scene.add.image(x, y, key(count ? kind.slot : 'cardBack')).setDisplaySize(CARD_W, CARD_H);
        if (!count) card.setTint(0x555555);
        else card.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.pressCard(card, kind, count));
        parts.push(card);
        if (count) tiles[kind.id] = card;
        parts.push(this.text(x, y + CARD_H / 2 + 16, count ? kind.name : '???', { fontSize: '13px', fontStyle: 'bold' }));
        parts.push(this.text(x, y + CARD_H / 2 + 34, count ? `${kind.rarityLabel}${count > 1 ? `  ·  x${count}` : ''}` : 'Not found yet', { fontSize: '12px', fontStyle: count ? 'bold' : 'normal', color: count ? GB.CONFIG.card.rarity[kind.rarity].color : '#ffffff' }));
      });

      const back = new GB.Button(this.scene, { x: width / 2, y: 604, label: 'BACK', variant: 'primary', tint: theme.colors.menuButton, onClick: () => this.hide() });
      this.back = back.label;
      parts.push(...back.parts);

      parts.forEach(p => this.layer.add(p));
      // Each owned card's holographic panel gets the back's light pass, every one on its own beat.
      let n = 0;
      kinds.forEach((kind, i) => { const t = tiles[kind.id]; if (t) this.strips.push(GB.HoloStrip.attach(this.scene, t, this.layer, { phase: (n++ * 0.37) % 1, y: kind.holoY })); });
      this.layer.setY(GB.View.shift()).setVisible(true);
      this.isOpen = true;
    }

    /** One card large, in the card viewer (view/cardViewer.js): its back waits with a countdown, then it turns over; spread two fingers for full screen. */
    /** A tapped tile dips like a pressed button, then the card grows out of it to the middle of the screen. */
    pressCard(tile, kind, count) {
      if (this.viewer || this.pressing) return;
      const scene = this.scene, origin = { x: tile.x, y: tile.y + this.layer.y, w: tile.displayWidth, h: tile.displayHeight, tile };
      if (!GB.Motion.on(scene)) { this.showDetail(kind, count); return; }
      this.pressing = true;
      const sx = tile.scaleX, sy = tile.scaleY;
      scene.tweens.add({ targets: tile, scaleX: sx * 0.9, scaleY: sy * 0.9, duration: 100, ease: 'Sine.easeOut', onComplete: () => {
        this.pressing = false;
        if (!this.isOpen || !tile.scene) return;
        scene.tweens.add({ targets: tile, scaleX: sx, scaleY: sy, duration: 140, ease: 'Back.easeOut' });
        this.showDetail(kind, count, origin);
      } });
    }

    showDetail(kind, count, origin) {
      this.closeDetail();
      this.viewer = new GB.CardViewer(this.scene, this.theme, kind, count, { origin, onClose: () => { this.detail = []; this.viewer = null; } });
      this.detail = this.viewer.open();
    }

    closeDetail() {
      if (this.viewer) { const v = this.viewer; this.viewer = null; v.onClose = null; v.close(); }
      this.detail.forEach(o => { this.scene.tweens.killTweensOf(o); o.destroy(); });
      this.detail = [];
    }

    releaseStrips() { this.strips.forEach(s => s.release()); this.strips = []; }

    hide() {
      this.closeDetail();
      this.releaseStrips();
      this.layer.setVisible(false);
      this.isOpen = false;
      if (this.onClose) this.onClose();
    }
  }

  GB.CardBook = CardBook;
})(globalThis.GBlinko = globalThis.GBlinko || {});
