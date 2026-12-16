/** Draws a placeholder texture for any theme slot that has no image file. */
(function (GB) {
  'use strict';

  /** Texture names: a slot with an image file is keyed by the file's path (shared files load once);
   * a slot without one gets a per-theme placeholder, so every character can be loaded at once and swapped instantly. */
  GB.heroAnimKey = theme => `${theme.id}/heroAnim`;
  GB.texKey = (theme, slot) => theme.images[slot] || (slot === 'shadow' ? GB.CONFIG.art.shadow.path : `${theme.id}/${slot}`);   // a real file is loaded once under its path, however many themes use it

  GB.TextureFactory = {
    ensure(scene, theme) {
      const c = theme.colors;
      const cfg = GB.CONFIG;

      const make = (slot, w, h, draw) => {
        const key = GB.texKey(theme, slot);
        if (scene.textures.exists(key)) return;
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        draw(g);
        g.generateTexture(key, w, h);
        g.destroy();
      };

      make('ball', 24, 24, g => g.fillStyle(0xffb300).fillCircle(12, 12, 12));

      make('hero', 60, 40, g => g
        .fillStyle(c.hero).fillRoundedRect(0, 10, 60, 30, 6)
        .fillStyle(0xffffff).fillCircle(18, 24, 4).fillCircle(42, 24, 4));

      make('bar', cfg.bar.length, cfg.bar.thickness, g => g
        .fillStyle(c.solid).fillRoundedRect(0, 0, cfg.bar.length, cfg.bar.thickness, cfg.bar.thickness / 2));

      make('spike', 32, 32, g => g
        .fillStyle(c.solid).fillRoundedRect(6, 6, 20, 20, 4)
        .fillTriangle(16, 0, 11, 7, 21, 7).fillTriangle(16, 32, 11, 25, 21, 25)
        .fillTriangle(0, 16, 7, 11, 7, 21).fillTriangle(32, 16, 25, 11, 25, 21)
        .fillStyle(0x555555).fillRoundedRect(11, 11, 10, 10, 2));

      const coinColors = { coinCadg: 0xffc107, coinGiddy: 0xcfd8dc };
      GB.CONFIG.coin.kinds.forEach(k => make(k.slot, 32, 32, g => g
        .fillStyle(coinColors[k.slot] || 0xffc107).fillCircle(16, 16, 16)
        .fillStyle(0xffffff, 0.45).fillCircle(16, 16, 11)
        .fillStyle(coinColors[k.slot] || 0xffc107).fillCircle(16, 16, 6)));

      // Card placeholders (used until a theme supplies the real card art) and the shared card back.
      const cardColors = { cardBahbreh: 0xf5e6c8, cardArmoured: 0x8d6e63, cardLaine: 0x3f51b5 };
      GB.CONFIG.card.kinds.forEach(k => make(k.slot, 60, 90, g => g
        .fillStyle(0x111111).fillRoundedRect(0, 0, 60, 90, 6)
        .fillStyle(cardColors[k.slot] || 0xcccccc).fillRoundedRect(6, 6, 48, 60, 4)));
      make('cardBack', 200, 300, g => g
        .fillStyle(0x111111).fillRoundedRect(0, 0, 200, 300, 16)
        .lineStyle(5, 0xd4af37, 1).strokeRoundedRect(10, 10, 180, 280, 12)
        .fillStyle(0xd4af37).fillCircle(100, 150, 42)
        .fillStyle(0x111111).fillCircle(100, 150, 32));

      make('sheep', 64, 64, g => g.fillStyle(0xf5e6c8).fillCircle(32, 32, 32).fillStyle(0x3e2723).fillCircle(32, 36, 17));
      make('ironSheep', 64, 64, g => g.fillStyle(0x78909c).fillCircle(32, 32, 32).fillStyle(0x263238).fillCircle(32, 36, 17));

      make('chest', 44, 35, g => g
        .fillStyle(0x8d5524).fillRoundedRect(0, 0, 44, 35, 5)
        .fillStyle(0xffc107).fillRect(0, 14, 44, 5).fillRect(19, 10, 6, 12));
    },
  };
})(globalThis.GB = globalThis.GB || {});
