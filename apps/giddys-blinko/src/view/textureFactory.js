/** Draws a placeholder texture for any theme slot that has no image file. */
(function (GB) {
  'use strict';

  /** Texture names: a slot with an image file is keyed by the file's path (shared files load once);
   * a slot without one gets a per-theme placeholder, so every character can be loaded at once and swapped instantly. */
  GB.heroAnimKey = theme => `${theme.id}/heroAnim`;
  GB.texKey = (theme, slot) => {   // a real file is loaded once under its path, however many themes use it
    const key = (slot === 'cardBack' && GB.CardBack && GB.CardBack.smallKey) || theme.images[slot] || (slot === 'shadow' ? GB.CONFIG.art.shadow.path : `${theme.id}/${slot}`);
    return GB.CardArt ? GB.CardArt.key(key) : key;   // a card front: its full size once loaded, else its half-size copy (GB.CardArt)
  };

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

      // Bars and spikes are brushed metal (CONFIG.art.metal) so they stand out against any dark world: light steel with a bright top edge,
      // a darker underside and a thin dark outline. The spike's hub glows red as a danger cue.
      const m = GB.CONFIG.art.metal, L = cfg.bar.length, T = cfg.bar.thickness;
      make('bar', L, T, g => g
        .fillStyle(m.edge).fillRoundedRect(0, 0, L, T, T / 2)
        .fillStyle(m.shade).fillRoundedRect(1.5, 1.5, L - 3, T - 3, (T - 3) / 2)
        .fillStyle(m.body).fillRoundedRect(1.5, 1.5, L - 3, (T - 3) * 0.7, (T - 3) / 2)
        .fillStyle(m.light).fillRoundedRect(T / 2, 2.5, L - T, 2.5, 1)
        .fillStyle(m.edge).fillCircle(T / 2 + 1, T / 2, 1.6).fillCircle(L - T / 2 - 1, T / 2, 1.6));   // rivets

      make('spike', 32, 32, g => {
        const tips = [[16, 0, 10, 8, 22, 8], [16, 32, 10, 24, 22, 24], [0, 16, 8, 10, 8, 22], [32, 16, 24, 10, 24, 22]];
        g.fillStyle(m.edge);
        tips.forEach(t => g.fillTriangle(...t));
        g.fillRoundedRect(5, 5, 22, 22, 5);
        g.fillStyle(m.body);
        tips.forEach(t =>
          g.fillTriangle(
            t[0] + (16 - t[0]) * 0.12,
            t[1] + (16 - t[1]) * 0.12,
            t[2] + (16 - t[2]) * 0.05,
            t[3] + (16 - t[3]) * 0.05,
            t[4] + (16 - t[4]) * 0.05,
            t[5] + (16 - t[5]) * 0.05
          )
        );
        g.fillStyle(m.shade).fillRoundedRect(7, 7, 18, 18, 4);
        g.fillStyle(m.light).fillRoundedRect(8, 8, 16, 7, 3);
        g.fillStyle(m.danger).fillCircle(16, 17, 4.5);
        g.fillStyle(0xffffff, 0.7).fillCircle(14.5, 15.5, 1.4);
      });

      const coinColors = { coinCadg: 0xffc107, coinGiddy: 0xcfd8dc };
      GB.CONFIG.coin.kinds.forEach(k => make(k.slot, 32, 32, g => g
        .fillStyle(coinColors[k.slot] || 0xffc107).fillCircle(16, 16, 16)
        .fillStyle(0xffffff, 0.45).fillCircle(16, 16, 11)
        .fillStyle(coinColors[k.slot] || 0xffc107).fillCircle(16, 16, 6)));

      // Card placeholders (used until a theme supplies the real card art) and the shared card back.
      const cardColors = { cardBahbreh: 0xf5e6c8, cardArmoured: 0x8d6e63, cardLaine: 0x3f51b5 };
      GB.CONFIG.card.kinds.concat(GB.CONFIG.card.walletKinds || []).forEach(k => make(k.slot, 60, 90, g => g
        .fillStyle(0x111111).fillRoundedRect(0, 0, 60, 90, 6)
        .fillStyle(cardColors[k.slot] || 0xcccccc).fillRoundedRect(6, 6, 48, 60, 4)));
      make('cardBack', 214, 300, g => g
        .fillStyle(0x111111).fillRoundedRect(0, 0, 214, 300, 16)
        .lineStyle(5, 0xd4af37, 1).strokeRoundedRect(10, 10, 194, 280, 12)
        .fillStyle(0xd4af37).fillCircle(107, 150, 42)
        .fillStyle(0x111111).fillCircle(107, 150, 32));

      make('sheep', 64, 64, g => g.fillStyle(0xf5e6c8).fillCircle(32, 32, 32).fillStyle(0x3e2723).fillCircle(32, 36, 17));
      make('ironSheep', 64, 64, g => g.fillStyle(0x78909c).fillCircle(32, 32, 32).fillStyle(0x263238).fillCircle(32, 36, 17));

      make('chest', 44, 35, g => g
        .fillStyle(0x8d5524).fillRoundedRect(0, 0, 44, 35, 5)
        .fillStyle(0xffc107).fillRect(0, 14, 44, 5).fillRect(19, 10, 6, 12));
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
