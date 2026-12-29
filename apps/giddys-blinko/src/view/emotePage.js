/**
 * Looks-only cards in the card book: the hundred Bouncy emote cards of Series 1 and the five boost cards (Tokin, Dec 27: "Looks only for
 * now", "add all of the 100 Cards ... and just add a switch", "And the boost cards").
 *
 * They show face up and marked "Coming soon": a first look, nothing to collect yet. They are not in CONFIG.card.kinds, so chests never drop
 * them, the CARDS count ignores them, and nothing about them reaches the points engine. The emote cards come six to a book page, in number
 * order; the boost cards have a page of their own. Their pictures load only when their page is opened, and fade in (the book does that).
 * Data and art paths live in CONFIG.card.emotes and CONFIG.card.boosts; the card book, the card viewer and the card art loader call the
 * helpers here when this file is loaded.
 * Face up from the first frame (Madden, Dec 29: they "appear face down and glitch face up"): the book fetches a page's pictures before the
 * player reaches it (warm, for the pages either side of the one showing), and a tile whose picture is still on its way shows a blank card
 * face in its rarity colour, never the card back, so nothing reads as a card turning over.
 * Going live: CONFIG.card.emotes.live (false while it is a preview) makes the emote pages ordinary pages, each card shown like any card not
 * found yet (dark back, "???"), until the drops that collect them exist. The admin panel's series switch is meant to set this one flag.
 * To remove: set CONFIG.card.emotes.enabled and CONFIG.card.boosts.enabled to false, or delete this file (and its script tag), the emotes
 * and boosts blocks in src/config.js and their art folders. The book and the viewer go back to exactly what they did before.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.emotes) || null;
  const boostCfg = () => (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.boosts) || null;
  const live = c => !!(c && c.enabled && Array.isArray(c.kinds) && c.kinds.length);

  GB.EmotePage = {
    /** Are the emote cards switched on? */
    on() { return live(cfg()); },

    /** Has the emote series gone live (no longer a preview)? Then its pages show like any collection, every card not found yet. */
    seriesLive() { const e = cfg(); return !!(e && e.live); },

    /** Are the boost cards switched on? */
    boostsOn() { return live(boostCfg()); },

    /** The emote cards' book pages, perPage cards each, then the boost page: [{ id, name, kinds, looksOnly, part, parts }]. [] when off. */
    pages() {
      const out = [];
      if (GB.EmotePage.on()) {
        const e = cfg(), per = e.perPage || 6, kinds = e.kinds, parts = Math.ceil(kinds.length / per);
        for (let i = 0; i < parts; i++) out.push({ ...(e.collection || { id: 'bouncy', name: 'Bouncy emotes' }), kinds: kinds.slice(i * per, (i + 1) * per), looksOnly: !GB.EmotePage.seriesLive(), part: i + 1, parts });
      }
      if (GB.EmotePage.boostsOn()) { const b = boostCfg(); out.push({ ...(b.collection || { id: 'boosts', name: 'Boost cards' }), kinds: b.kinds, looksOnly: true, boosts: true }); }
      return out;
    },

    /** The first emote page (kept for older callers), or null when off. */
    page() { return GB.EmotePage.pages().find(p => !p.boosts) || null; },

    /** Every looks-only card's kind, for the card art loader and the theme check ([] when switched off). */
    kinds() { return (GB.EmotePage.on() ? cfg().kinds : []).concat(GB.EmotePage.boostsOn() ? boostCfg().kinds : []); },

    /** The page's top lines: the count line, the page number (emote pages, build 120: Tokin, "add the 1 -17 as page numbers more clearly")
     *  and the hint under it. */
    header(pg) {
      if (pg.boosts) return { count: `${pg.name}  \u00b7  coming soon`, hint: `The ${pg.kinds.length} boost cards. What they do in a round comes later, and they can't be collected yet. Tap one to look closer.` };
      const e = cfg(), series = String(e.series || 'S1').replace(/^S/, '');
      return { count: `${pg.name}  \u00b7  Series ${series}`, page: `Page ${pg.part} of ${pg.parts}`,
        hint: "Coming soon. Tap a card to look closer." };
    },

    /** The line under a tile: rarity and the card's number in the colour of its rarity border, or "Boost" for a boost card. */
    tileLabel(kind) {
      if (kind.boost) return { text: 'Boost  \u00b7  coming soon', color: (boostCfg() && boostCfg().color) || '#ffffff' };
      const e = cfg(), colors = (e && e.colors) || {};
      return { text: `${kind.rarityLabel}  \u00b7  #${String(kind.num).padStart(4, '0')}`, color: colors[kind.rarity] || '#ffffff' };
    },

    /** The card viewer's second line for a looks-only card. */
    infoLine(kind) {
      if (kind.boost) return 'Boost card  \u00b7  Coming soon';
      const e = cfg();
      return `${kind.material}  \u00b7  ${kind.emotion}  \u00b7  ${(e && e.series) || 'S1'}  \u00b7  Coming soon`;
    },

    /** Fetch the looks-only pictures of these pages ahead of time (the pages either side of the one open), quietly; pages that need
     *  nothing, or are not looks-only, are skipped. */
    warm(scene, pages) {
      if (!GB.ThemeAssets || !GB.ThemeAssets.fetch) return;
      const want = (pages || []).filter(pg => pg && pg.looksOnly).flatMap(pg => GB.EmotePage.missingArt(scene, pg));
      if (want.length) GB.ThemeAssets.fetch(scene, want, () => {});
    },

    /** A blank card face for a tile whose picture is still loading: the card's shape in the dark of a card face, edged in its rarity
     *  colour (or the boost colour), so the tile already reads face up; the picture fades in over it. */
    blankFace(scene, x, y, w, h, kind) {
      const hex = GB.EmotePage.tileLabel(kind).color, edge = parseInt(String(hex).replace('#', ''), 16);
      return scene.add.rectangle(x, y, w, h, 0x1c1530, 1).setStrokeStyle(2, Number.isFinite(edge) ? edge : 0xffffff);
    },

    /** The half-size pictures a book page still needs: [{ key, path }] for GB.ThemeAssets.fetch. */
    missingArt(scene, pg) {
      const t = scene && scene.textures;
      return pg.kinds.map(k => GB.sharedImages && GB.sharedImages[k.slot]).filter(Boolean)
        .map(full => (GB.CardArt ? GB.CardArt.small(full) : full))
        .filter(path => !(t && t.exists && t.exists(path))).map(path => ({ key: path, path }));
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
