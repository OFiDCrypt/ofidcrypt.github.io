/**
 * Bouncy emote cards: a looks-only page in the card book (Tokin, Dec 27: "Looks only for now").
 *
 * Six of Series 1's hundred cards, shown face up and marked "Coming soon": a first look, nothing to collect yet. They are not in
 * CONFIG.card.kinds, so chests never drop them, the CARDS count ignores them, and nothing about them reaches the points engine.
 * The data and art paths live in CONFIG.card.emotes; the card book and the card viewer call the few helpers here when this file is loaded.
 * To remove: set CONFIG.card.emotes.enabled to false, or delete this file (and its script tag), the emotes block in src/config.js and
 * assets/cards/emotes/ and assets/cards/small/emotes/. The book and the viewer go back to exactly what they did before.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.emotes) || null;

  GB.EmotePage = {
    /** Is the page switched on? */
    on() { const e = cfg(); return !!(e && e.enabled && Array.isArray(e.kinds) && e.kinds.length); },

    /** The book page: { id, name, kinds, looksOnly }, or null when switched off. */
    page() {
      if (!GB.EmotePage.on()) return null;
      const e = cfg();
      return { ...(e.collection || { id: 'bouncy', name: 'Bouncy emotes' }), kinds: e.kinds, looksOnly: true };
    },

    /** The emote cards' kinds, for the art loader and the theme check ([] when switched off). */
    kinds() { return GB.EmotePage.on() ? cfg().kinds : []; },

    /** The page's top lines: the count line and the hint under it. */
    header(pg) {
      const e = cfg();
      return { count: `${pg.name}  \u00b7  Series ${String(e.series || 'S1').replace(/^S/, '')}  \u00b7  coming soon`,
        hint: `A first look at ${pg.kinds.length} of the ${e.total || 100} Series 1 cards. They can't be collected yet. Tap one to look closer.` };
    },

    /** The line under a tile: rarity and the card's number, in the colour of its rarity border. */
    tileLabel(kind) {
      const e = cfg(), colors = (e && e.colors) || {};
      return { text: `${kind.rarityLabel}  \u00b7  #${String(kind.num).padStart(4, '0')}`, color: colors[kind.rarity] || '#ffffff' };
    },

    /** The card viewer's second line for an emote card. */
    infoLine(kind) {
      const e = cfg();
      return `${kind.material}  \u00b7  ${kind.emotion}  \u00b7  ${e && e.series || 'S1'}  \u00b7  Coming soon`;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
