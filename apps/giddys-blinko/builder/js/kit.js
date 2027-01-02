/**
 * LEVEL BUILDER KIT: the looks the builder offers (Tokin's "Build with it", Dec 27, on the first build kit in the asset sheets, page 27).
 * Data only, plus one helper that turns a palette into a theme object the game already understands. The game draws these pictures through
 * the slots every theme has (background, ground, platform, bar, spike), so a palette changes the look and never how a round plays.
 *
 *   BlinkoBuilderKit.palettes            the themes (three of today's worlds, six new), each with its default shelf, spinner and spike
 *   BlinkoBuilderKit.spinners/spikes/shelves   the looks a player may swap in: every one in the asset sheets (ids match the sheets)
 *   BlinkoBuilderKit.theme(GB, palId, swap)    a theme object for GiddysBlinko.mount(); swap = { shelf, spinner, spike } ids to override
 *
 * Paths are relative to the game folder (mount's assetBase), so the same files work from builder/index.html.
 */
(function (root) {
  'use strict';

  const ART = 'builder/assets/';

  // Every look drawn in the asset sheets (147, Tokin Dec 30: "include all proposed designs instead of only the ones I selected"), built from
  // id lists so each picture's file name follows from its id. null today = the look the game draws today (brushed steel in code), so the
  // three original worlds stay exactly as they are.
  const SPIN = [['01', 'steel', 'Steel'], ['02', 'gold', 'Gold'], ['03', 'chrome', 'Mirror chrome'], ['04', 'copper', 'Rose copper'],
    ['05', 'wood', 'Turned wood'], ['06', 'candy', 'Candy stripe'], ['07', 'neon', 'Neon tube'], ['08', 'glass', 'Lilac glass'],
    ['09', 'galaxy', 'Galaxy fill'], ['10', 'pink', 'Pink glow (Giddy)'], ['11', 'lilac', 'Lilac glow (Buster)'], ['12', 'bronze', 'Riveted bronze (Rex)'],
    ['13', 'carbon', 'Carbon weave'], ['14', 'marble', 'Marble'], ['15', 'holo', 'Holo foil'], ['16', 'ice', 'Ice']];
  // Shape E (Crystal cluster) left the kit on Jan 2 (Tokin: "Remove the unsymmetrical spikes from the library (one row)"): its points were
  // lopsided, the one shape that wasn't even all round. The letters stay as on the asset sheet, so E is simply missing.
  const SHAPES = [['A', 'Four-point star'], ['B', 'Six-point star'], ['C', 'Saw blade'], ['D', 'Mace'], ['F', 'Urchin'],
    ['G', 'Spiky cog'], ['H', 'Shuriken']];
  const COLOURS = [['ST', 'steel'], ['GD', 'gold'], ['RD', 'crimson'], ['GR', 'green'], ['IC', 'ice'], ['VI', 'violet'], ['MG', 'magma'], ['OB', 'obsidian']];
  const SHELF = [['04', 'glass', 'Lilac glass'], ['05', 'wood', 'Wood plank'], ['06', 'candy', 'Candy stripe'], ['07', 'neon', 'Neon outline'],
    ['08', 'stone', 'Stone blocks'], ['09', 'grate', 'Steel grate'], ['10', 'cloud', 'Cloud puff'], ['11', 'ice', 'Ice'], ['12', 'gold', 'Gold bar'],
    ['13', 'galaxy', 'Galaxy'], ['14', 'mint', 'Mint jelly'], ['15', 'emerald', 'Emerald facets'], ['16', 'sunset', 'Sunset gloss']];

  const spinners = {};
  SPIN.forEach(([n, file, name]) => { spinners['SP-' + n] = { name, path: ART + `sp-${n}-${file}.webp` }; });
  spinners['SP-01'].today = null;
  const spikes = {};   // shape by shape, each in the eight colours (7 x 8: the asset sheet's grid without shape E)
  SHAPES.forEach(([k, shape]) => COLOURS.forEach(([c, colour]) => { spikes[`SK-${k}-${c}`] = { name: `${shape}, ${colour}`, path: ART + `sk-${k}-${c}.webp`.toLowerCase() }; }));
  spikes['SK-A-ST'].today = null;
  const shelves = {
    'PL-01': { name: 'Pink glow (Giddy)', path: 'assets/themes/giddy/platform.webp' },
    'PL-02': { name: 'Lilac steel (Buster)', path: 'assets/themes/buster/platform.webp' },
    'PL-03': { name: 'Riveted bronze (Rex)', path: 'assets/themes/rex/platform.webp' },
  };
  SHELF.forEach(([n, file, name]) => { shelves['PL-' + n] = { name, path: ART + `pl-${n}-${file}.webp` }; });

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
    { id: 'PAL-06', name: 'Emerald', base: 'giddy', shelf: 'PL-15', spinner: 'SP-02', spike: 'SK-G-GD',
      background: ART + 'wp-03-emerald-spiral.webp', ground: ART + 'gr-06.webp',
      colors: { background: '#04200f', skyZone: 0x5fe08f, skyZoneLine: 0xb9f5cf, ground: 0x06240f, solid: 0x06240f, menuDim: 0x02140a, menuButton: '#1f9e5a', hintText: '#d8fbe6' } },
    { id: 'PAL-07', name: 'Deep sea', base: 'giddy', shelf: 'PL-04', spinner: 'SP-03', spike: 'SK-F-VI',
      background: ART + 'wp-04-deep-sea.webp', ground: ART + 'gr-07.webp',
      colors: { background: '#0f4c7d', skyZone: 0x8fdcff, skyZoneLine: 0xd2f1ff, ground: 0x061a3a, solid: 0x061a3a, menuDim: 0x04122a, menuButton: '#2f86c9', hintText: '#dff4ff' } },
    { id: 'PAL-08', name: 'Candy night', base: 'giddy', shelf: 'PL-06', spinner: 'SP-06', spike: 'SK-B-IC',
      background: ART + 'wp-05-candy-night.webp', ground: ART + 'gr-08.webp',
      colors: { background: '#3b1a63', skyZone: 0xff8fcf, skyZoneLine: 0xffd0ea, ground: 0x2a1450, solid: 0x2a1450, menuDim: 0x221040, menuButton: '#d81b9a', hintText: '#ffe0f5' } },
    // the asset sheets' ninth palette (page 12, Tokin Jan 2 2027: "just put them all in there")
    { id: 'PAL-09', name: 'Ringed planet', base: 'giddy', shelf: 'PL-12', spinner: 'SP-15', spike: 'SK-G-GD',
      background: ART + 'wp-06-ringed-planet.webp', ground: ART + 'gr-09.webp',
      colors: { background: '#0a0f2e', skyZone: 0x5f8cff, skyZoneLine: 0xc3d4ff, ground: 0x0a0f2e, solid: 0x0a0f2e, menuDim: 0x060920, menuButton: '#3f6fe0', hintText: '#e3ebff' } },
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
