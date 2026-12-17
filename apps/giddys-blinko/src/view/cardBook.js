/**
 * The card collection screen, opened from the main menu. Cards the player owns show their
 * face and a count; the rest show a dark card back. Tap an owned card to see it large.
 * What a card is for is still to be decided; for now each one just scores its points.
 */
(function (GB) {
  'use strict';

  const CARD_W = 96, CARD_H = 144, COLS = 3, TOP = 175, ROW_GAP = 215;

  class CardBook {
    constructor(scene, { onClose }) {
      this.scene = scene;
      this.onClose = onClose;
      this.isOpen = false;
      this.theme = null;
      this.layer = scene.add.container(0, 0).setDepth(12).setVisible(false);
      this.detail = [];
    }

    text(x, y, message, style) {
      return GB.ui.text(this.scene, x, y, message, { fontFamily: 'sans-serif', color: '#ffffff', align: 'center', ...style }).setOrigin(0.5);
    }

    /** owned = { cardId: count }. Rebuilds the screen each time it opens so counts are current. */
    show(theme, owned) {
      const { width, height } = GB.CONFIG;
      const kinds = GB.CONFIG.card.kinds;
      const key = slot => GB.texKey(theme, slot);
      this.theme = theme;
      this.closeDetail();
      this.layer.removeAll(true);

      const have = kinds.filter(k => owned[k.id] > 0).length;
      const parts = [
        GB.ui.coverRect(this.scene, theme.colors.menuDim, 0.97),
        this.text(width / 2, 44, 'Card collection', { fontSize: '30px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 }),
        this.text(width / 2, 80, `${have} / ${kinds.length} collected`, { fontSize: '16px' }),
        this.text(width / 2, 108, 'Cards drop from chests. Tap one you own to look closer.', { fontSize: '12px', wordWrap: { width: 300 } }),
      ];

      kinds.forEach((kind, i) => {
        const col = i % COLS, row = Math.floor(i / COLS);
        const x = width / (COLS * 2) + col * (width / COLS), y = TOP + row * ROW_GAP + CARD_H / 2;
        const count = owned[kind.id] || 0;
        const card = this.scene.add.image(x, y, key(count ? kind.slot : 'cardBack')).setDisplaySize(CARD_W, CARD_H);
        if (!count) card.setTint(0x555555);
        else card.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.showDetail(kind, count));
        parts.push(card);
        parts.push(this.text(x, y + CARD_H / 2 + 16, count ? kind.name : '???', { fontSize: '13px', fontStyle: 'bold' }));
        parts.push(this.text(x, y + CARD_H / 2 + 34, count ? `${kind.rarityLabel}${count > 1 ? `  ·  x${count}` : ''}` : 'Not found yet', { fontSize: '12px', fontStyle: count ? 'bold' : 'normal', color: count ? GB.CONFIG.card.rarity[kind.rarity].color : '#ffffff' }));
      });

      const back = new GB.Button(this.scene, { x: width / 2, y: 604, label: 'BACK', variant: 'primary', tint: theme.colors.menuButton, onClick: () => this.hide() });
      this.back = back.label;
      parts.push(...back.parts);

      parts.forEach(p => this.layer.add(p));
      this.layer.setY(GB.View.shift()).setVisible(true);
      this.isOpen = true;
    }

    /** One card large: it flips face up and shows its numbers. Tap anywhere to put it back. */
    showDetail(kind, count) {
      const { width, height } = GB.CONFIG;
      const scene = this.scene, theme = this.theme, w = 200, h = 300, cx = width / 2, cy = 290 + GB.View.shift();
      this.closeDetail();
      if (scene.sfx) scene.sfx.flip();

      const shade = GB.ui.coverRect(scene, 0x000000, 0.8).setDepth(13).setInteractive();
      const card = scene.add.image(cx, cy, GB.texKey(theme, 'cardBack')).setDisplaySize(w, h).setDepth(14);
      const info = this.text(cx, cy + h / 2 + 34, `${kind.name}${count > 1 ? `  x${count}` : ''}\nPower ${kind.power}  ·  Defense ${kind.defense}  ·  ${kind.points} pts`, { fontSize: '15px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3 })
        .setDepth(14).setAlpha(0);
      const st = GB.CONFIG.card.rarity[kind.rarity];
      const tag = this.text(cx, cy - h / 2 - 24, st.tag, { fontSize: Math.round(st.tagSize * 1.2) + 'px', fontStyle: 'bold', color: st.color, stroke: st.stroke, strokeThickness: 4 }).setDepth(14).setAlpha(0);
      this.detail = [shade, card, info, tag];
      shade.on('pointerdown', () => this.closeDetail());

      scene.tweens.add({ targets: card, scaleX: 0, duration: 120, ease: 'Sine.easeIn', onComplete: () => {
        if (!card.scene) return;   // closed meanwhile
        card.setTexture(GB.texKey(theme, kind.slot)).setDisplaySize(w, h);
        const full = card.scaleX;
        card.scaleX = 0;
        info.setAlpha(1); tag.setAlpha(1);
        scene.tweens.add({ targets: card, scaleX: full, duration: 160, ease: 'Sine.easeOut' });
      } });
    }

    closeDetail() {
      this.detail.forEach(o => { this.scene.tweens.killTweensOf(o); o.destroy(); });
      this.detail = [];
    }

    hide() {
      this.closeDetail();
      this.layer.setVisible(false);
      this.isOpen = false;
      if (this.onClose) this.onClose();
    }
  }

  GB.CardBook = CardBook;
})(globalThis.GB = globalThis.GB || {});
