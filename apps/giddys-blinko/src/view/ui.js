/**
 * Shared interface pieces: sharp text, the predetermined button styles and the Button class.
 * Every screen (menu, card collection, ...) builds its buttons from here so they always match.
 */
(function (GB) {
  'use strict';

  /** The predetermined styles. Change a look here and every button follows. */
  GB.UI = {
    buttons: {
      // Filled in the character's colour (START, BACK).
      primary: { w: 190, h: 52, font: '28px', color: '#ffffff', stroke: '#000000', strokeWidth: 3, texture: 'ui/pill-solid', tinted: true },
      // Dark with a gold edge (CARDS).
      // Small, for rows inside screens (ON / OFF switches).
      small: { w: 76, h: 36, font: '16px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      // Tabs and filter chips (leaderboard).
      tab: { w: 150, h: 34, font: '15px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      chip: { w: 96, h: 28, font: '13px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      secondary: { w: 230, h: 50, font: '21px', color: '#ffe9a8', stroke: '#2a1a00', strokeWidth: 3, texture: 'ui/pill-dark', tinted: false },
    },
    iconSize: { w: 24, h: 32 },
  };

  /**
   * A rectangle that covers the whole visible picture however tall the screen is (the playfield plus any extra height above it), even when the panel it belongs to is lifted to the middle of a tall picture.
   * Use it for dimmers and full-screen panels instead of a 360 x 640 rectangle.
   */
  function coverRect(scene, color, alpha) {
    const { width, height, view } = GB.CONFIG;
    return scene.add.rectangle(width / 2, height / 2, width, height + 2 * view.maxExtra, color, alpha);   // reaches past the top and bottom, so a panel lifted by GB.View.shift() still covers the picture
  }

  GB.ui = {
    coverRect,
    /** Text that stays sharp when the canvas is drawn at a higher resolution than the game's own units. Sans-serif unless the style says otherwise. */
    text(scene, x, y, message, style) {
      return scene.add.text(x, y, message, Object.assign({ resolution: GB.RES || 1, fontFamily: 'sans-serif' }, style));
    },

    /**
     * Page dots drawn as shapes, not as the text characters (the filled and hollow dot characters come from different fonts on iPhone and
     * Android and end up different sizes). The chosen page is a solid dot, the others are rings, all the same size on every device.
     * Returns { parts, set(index) }: add `parts` to a container, call set() when the page changes.
     */
    dots(scene, x, y, count, { radius = 6, gap = 20, color = 0xffffff } = {}) {
      // Pictures of a dot and a ring drawn big (128 px) and shrunk, like the portrait ring, so the edges stay smooth and sharp on any screen.
      const parts = [];
      for (let i = 0; i < count; i++) {
        parts.push(scene.add.image(x + (i - (count - 1) / 2) * gap, y, 'ui/dot-ring').setDisplaySize(radius * 2, radius * 2).setTint(color));
      }
      const set = index => parts.forEach((d, i) => d.setTexture(i === index ? 'ui/dot-solid' : 'ui/dot-ring'));
      set(0);
      return { parts, set };
    },

    /** '#d81b9a' -> 0xd81b9a */
    hex(color) { return typeof color === 'number' ? color : parseInt(String(color).replace('#', '').slice(0, 6), 16); },

    /** Draw the shared interface textures once (pills, card icon, portrait ring). */
    ensureTextures(scene) {
      if (scene.textures.exists('ui/pill-solid')) return;
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      g.lineStyle(8, 0xffffff, 1).strokeCircle(100, 100, 94);
      g.generateTexture('ui/ring', 200, 200);
      g.clear();
      // Pills are 460 x 100 so they stay sharp when shrunk. One flat colour: no darker lower half (no two-tone buttons).
      g.fillStyle(0xffffff, 1).fillRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(5, 0xffffff, 0.6).strokeRoundedRect(4, 4, 452, 92, 46);
      g.generateTexture('ui/pill-solid', 460, 100);
      g.clear();
      g.fillStyle(0x1a0f33, 0.82).fillRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(6, 0xf5c542, 1).strokeRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(2, 0xffffff, 0.25).strokeRoundedRect(12, 12, 436, 76, 38);
      g.generateTexture('ui/pill-dark', 460, 100);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(2, 2, 60, 84, 10);
      g.fillStyle(0x3a1f6e, 1).fillRoundedRect(10, 10, 44, 68, 6);
      g.fillStyle(0xf5c542, 1).fillCircle(32, 44, 12);
      g.generateTexture('ui/cardicon', 64, 88);
      g.clear();
      // Round icon buttons and their pictures (96 px, drawn big so they stay sharp)
      g.fillStyle(0x1a0f33, 0.82).fillCircle(48, 48, 44);
      g.lineStyle(5, 0xf5c542, 1).strokeCircle(48, 48, 44);
      g.generateTexture('ui/icon-bg', 96, 96);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillCircle(48, 48, 22);                       // gear: body, teeth, hole
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.fillCircle(48 + Math.cos(a) * 28, 48 + Math.sin(a) * 28, 8);
      }
      g.fillStyle(0x1a0f33, 1).fillCircle(48, 48, 10);
      g.generateTexture('ui/icon-gear', 96, 96);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(30, 22, 36, 34, { tl: 4, tr: 4, bl: 18, br: 18 });   // trophy: cup, handles, stem, base
      g.lineStyle(6, 0xf5c542, 1).strokeCircle(26, 34, 8).strokeCircle(70, 34, 8);
      g.fillRect(44, 54, 8, 14).fillRoundedRect(32, 68, 32, 8, 3);
      g.generateTexture('ui/icon-trophy', 96, 96);
      g.clear();
      // Padlock, the same outline style as Trip Sheet's locked colour themes: a cream (#f6e7a8) rounded body and an arched shackle, plus a keyhole dot.
      g.lineStyle(8, 0xf6e7a8, 1).strokeRoundedRect(20, 44, 56, 40, 8);
      g.beginPath(); g.moveTo(32, 44); g.lineTo(32, 30); g.arc(48, 30, 16, Math.PI, 0, false); g.lineTo(64, 44); g.strokePath();
      g.fillStyle(0xf6e7a8, 1).fillCircle(48, 64, 5);
      g.generateTexture('ui/lock', 96, 96);
      g.clear();
      // Easel for the theme store button: an A-frame with a canvas, a tray and a bright brush stroke
      g.lineStyle(7, 0xf5c542, 1);
      g.beginPath(); g.moveTo(48, 12); g.lineTo(26, 86); g.moveTo(48, 12); g.lineTo(70, 86); g.moveTo(48, 12); g.lineTo(48, 24); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(20, 24, 56, 40, 5);
      g.fillStyle(0x1a0f33, 1).fillRoundedRect(26, 30, 44, 28, 3);
      g.lineStyle(5, 0xff6aa8, 1).beginPath(); g.moveTo(31, 52); g.lineTo(44, 38); g.strokePath();
      g.lineStyle(5, 0x5dd8ff, 1).beginPath(); g.moveTo(42, 53); g.lineTo(56, 37); g.strokePath();
      g.lineStyle(5, 0x7dff9a, 1).beginPath(); g.moveTo(53, 53); g.lineTo(65, 40); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(30, 66, 36, 6, 3);
      g.generateTexture('ui/icon-easel', 96, 96);
      g.clear();
      // Question mark for the help button
      g.lineStyle(10, 0xf5c542, 1);
      g.beginPath(); g.arc(48, 36, 15, Math.PI, Math.PI * 0.22, false); g.lineTo(48, 56); g.lineTo(48, 60); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillCircle(48, 76, 6);
      g.generateTexture('ui/icon-help', 96, 96);
      g.clear();
      g.fillStyle(0xffffff, 1).fillCircle(64, 64, 56);                        // page dots: a solid one and a ring
      g.generateTexture('ui/dot-solid', 128, 128);
      g.clear();
      g.lineStyle(12, 0xffffff, 1).strokeCircle(64, 64, 52);
      g.generateTexture('ui/dot-ring', 128, 128);
      g.clear();
      g.fillStyle(0x3a2a66, 1).fillCircle(48, 48, 46);                       // guest portrait: head and shoulders
      g.fillStyle(0xb9a9e8, 1).fillCircle(48, 38, 16).fillEllipse(48, 88, 56, 40);
      g.generateTexture('ui/avatar-guest', 96, 96);
      g.destroy();
    },
  };

  /** A rounded pill button: background, optional icon, label. Tapping the pill or the label calls onClick. */
  class Button {
    /** variant: 'primary' | 'secondary' (see GB.UI.buttons). tint: character colour for primary buttons. */
    constructor(scene, { x, y, label, variant = 'primary', tint, icon, onClick, silent = false }) {
      const s = GB.UI.buttons[variant];
      this.style = s;
      this.pill = scene.add.image(x, y, s.texture).setDisplaySize(s.w, s.h).setInteractive({ useHandCursor: true });
      if (s.tinted && tint !== undefined) this.pill.setTint(GB.ui.hex(tint));
      this.icon = icon ? scene.add.image(x - s.w / 2 + 30, y, icon).setDisplaySize(GB.UI.iconSize.w, GB.UI.iconSize.h).setAngle(-8) : null;
      this.label = GB.ui.text(scene, x + (icon ? 14 : 0), y, label, {
        fontSize: s.font, fontStyle: 'bold', color: s.color, stroke: s.stroke, strokeThickness: s.strokeWidth,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const tap = () => { if (scene.sfx && !silent) scene.sfx.click(); if (onClick) onClick(); };   // silent: the caller decides whether a click is heard
      this.pill.on('pointerdown', tap);
      this.label.on('pointerdown', tap);
    }

    /** The pieces to add to a container, back to front. */
    get parts() { return [this.pill, this.icon, this.label].filter(Boolean); }

    setLabel(text) { this.label.setText(text); return this; }
    setTint(color) { if (this.style.tinted) this.pill.setTint(GB.ui.hex(color)); return this; }
  }

  /** A round button with a picture inside (settings gear, leaderboard trophy). */
  class IconButton {
    constructor(scene, { x, y, icon, size = 36, onClick }) {
      this.bg = scene.add.image(x, y, 'ui/icon-bg').setDisplaySize(size, size).setInteractive({ useHandCursor: true });
      this.icon = scene.add.image(x, y, icon).setDisplaySize(size, size);
      this.bg.on('pointerdown', () => { if (scene.sfx) scene.sfx.click(); if (onClick) onClick(); });
    }

    get parts() { return [this.bg, this.icon]; }
  }

  GB.Button = Button;
  GB.IconButton = IconButton;
})(globalThis.GBlinko = globalThis.GBlinko || {});
