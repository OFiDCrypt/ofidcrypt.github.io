/**
 * LEVEL BUILDER KIT: the looks the builder offers (Tokin's "Build with it", Dec 27, on the first build kit in the asset sheets, page 27).
 * Data only, plus one helper that turns a palette into a theme object the game already understands. The game draws these pictures through
 * the slots every theme has (background, ground, platform, bar, spike), so a palette changes the look and never how a round plays.
 *
 *   BlinkoBuilderKit.palettes            the six themes (three of today's worlds, three new), each with its default shelf, spinner and spike
 *   BlinkoBuilderKit.spinners/spikes/shelves   the looks a player may swap in (ids match the asset sheets)
 *   BlinkoBuilderKit.theme(GB, palId, swap)    a theme object for GiddysBlinko.mount(); swap = { shelf, spinner, spike } ids to override
 *
 * Paths are relative to the game folder (mount's assetBase), so the same files work from builder/index.html.
 */
(function (root) {
  'use strict';

  const ART = 'builder/assets/';

  // null = the look the game draws today (brushed steel in code), so the three original worlds stay exactly as they are
  const spinners = {
    'SP-01': { name: 'Steel', path: ART + 'sp-01-steel.webp', today: null },
    'SP-02': { name: 'Gold', path: ART + 'sp-02-gold.webp' },
    'SP-04': { name: 'Rose copper', path: ART + 'sp-04-copper.webp' },
    'SP-06': { name: 'Candy stripe', path: ART + 'sp-06-candy.webp' },
    'SP-07': { name: 'Neon tube', path: ART + 'sp-07-neon.webp' },
    'SP-16': { name: 'Ice', path: ART + 'sp-16-ice.webp' },
  };
  const spikes = {
    'SK-A-ST': { name: 'Four-point star, steel', path: ART + 'sk-a-st.webp', today: null },
    'SK-B-VI': { name: 'Six-point star, violet', path: ART + 'sk-b-vi.webp' },
    'SK-D-GD': { name: 'Mace, gold', path: ART + 'sk-d-gd.webp' },
    'SK-E-IC': { name: 'Crystal cluster, ice', path: ART + 'sk-e-ic.webp' },
    'SK-C-RD': { name: 'Saw blade, crimson', path: ART + 'sk-c-rd.webp' },
    'SK-H-MG': { name: 'Shuriken, magma', path: ART + 'sk-h-mg.webp' },
  };
  const shelves = {
    'PL-01': { name: 'Pink glow (Giddy)', path: 'assets/themes/giddy/platform.webp' },
    'PL-02': { name: 'Lilac steel (Buster)', path: 'assets/themes/buster/platform.webp' },
    'PL-03': { name: 'Riveted bronze (Rex)', path: 'assets/themes/rex/platform.webp' },
    'PL-06': { name: 'Candy stripe', path: ART + 'pl-06-candy.webp' },
    'PL-11': { name: 'Ice', path: ART + 'pl-11-ice.webp' },
    'PL-16': { name: 'Sunset gloss', path: ART + 'pl-16-sunset.webp' },
  };

  const palettes = [
    { id: 'PAL-01', name: 'Giddy (today)', base: 'giddy', shelf: 'PL-01', spinner: 'SP-01', spike: 'SK-A-ST', today: true },
    { id: 'PAL-02', name: 'Buster (today)', base: 'buster', shelf: 'PL-02', spinner: 'SP-01', spike: 'SK-A-ST', today: true },
    { id: 'PAL-03', name: 'Rex (today)', base: 'rex', shelf: 'PL-03', spinner: 'SP-01', spike: 'SK-A-ST', today: true },
    { id: 'PAL-04', name: 'Aurora', base: 'giddy', shelf: 'PL-11', spinner: 'SP-16', spike: 'SK-B-VI',
      background: ART + 'wp-01-aurora-galaxy.webp', ground: ART + 'gr-04.webp',
      colors: { background: '#061f2e', skyZone: 0x3fe0c8, skyZoneLine: 0xa9f5e8, ground: 0x0a2a33, solid: 0x0a2a33, menuDim: 0x04141c, menuButton: '#1fa89a', hintText: '#cffaf3' } },
    { id: 'PAL-05', name: 'Sunset', base: 'giddy', shelf: 'PL-16', spinner: 'SP-04', spike: 'SK-D-GD',
      background: ART + 'wp-02-sunset-nebula.webp', ground: ART + 'gr-05.webp',
      colors: { background: '#2a0a3a', skyZone: 0xff8a5c, skyZoneLine: 0xffc7a8, ground: 0x2a0a2a, solid: 0x2a0a2a, menuDim: 0x1a0624, menuButton: '#e2486e', hintText: '#ffe3c7' } },
    { id: 'PAL-08', name: 'Candy night', base: 'giddy', shelf: 'PL-06', spinner: 'SP-06', spike: 'SK-E-IC',
      background: ART + 'wp-05-candy-night.webp', ground: ART + 'gr-08.webp',
      colors: { background: '#3b1a63', skyZone: 0xff8fcf, skyZoneLine: 0xffd0ea, ground: 0x2a1450, solid: 0x2a1450, menuDim: 0x221040, menuButton: '#d81b9a', hintText: '#ffe0f5' } },
  ];

  const clone = o => JSON.parse(JSON.stringify(o));
  const byId = id => palettes.find(p => p.id === id) || palettes[0];

  /** The look to use for one slot: a today palette keeps the game's own drawing for its default; anything picked loads its picture. */
  function pick(table, id, fallbackId, keepToday) {
    const item = table[id] || table[fallbackId];
    if (keepToday && id === fallbackId && item && 'today' in item) return item.today;
    return item ? item.path : null;
  }

  /** A theme object for this palette, with any looks the player swapped in. */
  function theme(GB, palId, swap) {
    const p = byId(palId), s = swap || {};
    const base = GB.themes && GB.themes[p.base];
    if (!base) throw new Error('level builder: theme ' + p.base + ' is not loaded');
    const t = clone(base);
    t.id = 'builder-' + p.id.toLowerCase();
    delete t.locked; delete t.lockedInFile;   // a test level opens every character
    t.images = Object.assign({}, t.images);
    if (p.background) t.images.background = p.background;
    if (p.ground) t.images.ground = p.ground;
    t.images.platform = pick(shelves, s.shelf || p.shelf, p.shelf, false);
    t.images.bar = pick(spinners, s.spinner || p.spinner, p.spinner, !!p.today);
    t.images.spike = pick(spikes, s.spike || p.spike, p.spike, !!p.today);
    if (p.colors) t.colors = Object.assign({}, t.colors, p.colors);
    return t;
  }

  const kit = { ART, palettes, spinners, spikes, shelves, theme, byId };
  root.BlinkoBuilderKit = kit;
  if (typeof module === 'object' && module.exports) module.exports = kit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
