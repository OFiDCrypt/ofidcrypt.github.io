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
 * The series' state comes from the admin panel's one switch per series (admin.giddys.ca, Testing > Cards and series; the points engine's
 * GET /v1/series, fetched by src/engineHost.js and handed in with setSeries). Until it answers (offline, or no engine) CONFIG.card.emotes.live
 * decides: false = preview, true = live.
 *   preview: only the first page (CONFIG.card.emotes.previewPages) shows face up, a first look; the rest show like cards not found yet, marked
 *            "Coming soon" (Madden, Dec 29: "only have the first page preview").
 *   live:    every emote page is an ordinary page, each card shown like any card not found yet (dark back, "???") until it is found.
 *   hidden:  no emote pages at all.
 * The other looks-only series (CONFIG.card.series: Pixel Giddy and Giddy Geezers, Tokin Jan 2 2027: "the same status as the emotes") work the
 * same way, each with its own engine switch (engineSeries), a page of its own (perPage cards) and its own header and tile lines.
 * To remove: set CONFIG.card.emotes.enabled and CONFIG.card.boosts.enabled to false (and each series' enabled), or delete this file (and its script tag), the emotes
 * and boosts blocks in src/config.js and their art folders. The book and the viewer go back to exactly what they did before.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.emotes) || null;
  const boostCfg = () => (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.boosts) || null;
  const live = c => !!(c && c.enabled && Array.isArray(c.kinds) && c.kinds.length);
  const STATES = ['preview', 'live', 'hidden'];
  const seriesCfg = () => ((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.series) || []).filter(live);
  /** A looks-only series' state now: the engine's (under any of its engineSeries ids), else its `live` fallback. */
  const stateOf = sr => {
    const got = engineStates && (sr.engineSeries || []).map(id => engineStates[id]).find(v => STATES.includes(v));
    return got || (sr.live ? 'live' : 'preview');
  };
  let engineStates = null;   // { <series id>: state } from the points engine (setSeries), null until it answers

  GB.EmotePage = {
    /** Are the emote cards switched on? */
    on() { return live(cfg()); },

    /** The points engine's series states, as GET /v1/series gives them ({ <id>: 'preview' | 'live' | 'hidden' }); null or {} forgets them. */
    setSeries(states) { engineStates = states && typeof states === 'object' ? { ...states } : null; },

    /** Series 1's state now: the engine's (under any of CONFIG.card.emotes.engineSeries, the new id first), else CONFIG.card.emotes.live. */
    seriesState() {
      const e = cfg() || {}, ids = e.engineSeries || [];
      const got = engineStates && ids.map(id => engineStates[id]).find(v => STATES.includes(v));
      return got || (e.live ? 'live' : 'preview');
    },

    /** Has the emote series gone live (no longer a preview)? Then its pages show like any collection, every card not found yet. */
    seriesLive() { return GB.EmotePage.seriesState() === 'live'; },

    /** A looks-only series' state (CONFIG.card.series entry or its id): 'preview', 'live' or 'hidden'. */
    seriesStateOf(sr) { const s = typeof sr === 'string' ? seriesCfg().find(x => x.id === sr) : sr; return s ? stateOf(s) : 'hidden'; },

    /** Are the boost cards switched on? */
    boostsOn() { return live(boostCfg()); },

    /**
     * The looks-only book pages: [{ id, name, kinds, looksOnly, comingSoon, part, parts }], [] when all are off.
     * Order (Tokin, Jan 2 2027: "the emotes aren't followed by the newer ones"): every series' face-up pages first, in series order (the
     * Bouncy emotes, then CONFIG.card.series as listed: Pixel Giddy, Giddy Geezers), then every series' "Coming soon" pages in the same
     * order, then the boost page last (one swipe back from the first page). A new series slots in by its place in CONFIG.card.series.
     */
    pages() {
      const blocks = [GB.EmotePage.emoteBlock(), ...seriesCfg().map(sr => GB.EmotePage.seriesBlock(sr))];
      const out = blocks.flatMap(b => b.front).concat(blocks.flatMap(b => b.soon));
      if (GB.EmotePage.boostsOn()) { const b = boostCfg(); out.push({ ...(b.collection || { id: 'boosts', name: 'Boost cards' }), kinds: b.kinds, looksOnly: true, boosts: true, part: 1, parts: 1 }); }
      return out;
    },

    /** The Bouncy emote pages, perPage cards each, split into { front, soon }: face-up (or live) pages, and "Coming soon" pages. */
    emoteBlock() {
      const state = GB.EmotePage.seriesState();
      if (!GB.EmotePage.on() || state === 'hidden') return { front: [], soon: [] };
      const e = cfg(), per = e.perPage || 6, parts = Math.ceil(e.kinds.length / per), preview = state === 'preview';
      const faceUp = e.previewPages === undefined ? 1 : e.previewPages;   // preview: this many pages face up, the rest placeholders
      const pages = Array.from({ length: parts }, (_, i) => ({ ...(e.collection || { id: 'bouncy', name: 'Bouncy emotes' }),
        kinds: e.kinds.slice(i * per, (i + 1) * per), emote: true, looksOnly: preview && i < faceUp, comingSoon: preview && i >= faceUp, part: i + 1, parts }));
      return { front: pages.filter(p => !p.comingSoon), soon: pages.filter(p => p.comingSoon) };
    },

    /**
     * One looks-only series' pages (Pixel Giddy, Giddy Geezers), split into { front, soon } like emoteBlock. Preview: the series' `preview`
     * cards face up on a page of their own, every other card after them as "Coming soon". Live: every card in number order, each shown like
     * any card not found yet.
     */
    seriesBlock(sr) {
      const state = stateOf(sr);
      if (state === 'hidden') return { front: [], soon: [] };
      const per = sr.perPage || 6, preview = state === 'preview';
      const chunk = list => Array.from({ length: Math.ceil(list.length / per) }, (_, i) => list.slice(i * per, (i + 1) * per));
      const first = preview && Array.isArray(sr.preview) ? sr.preview.map(id => sr.kinds.find(k => k.id === id)).filter(Boolean) : [];
      const groups = first.length ? [first, ...chunk(sr.kinds.filter(k => !first.includes(k)))] : chunk(sr.kinds);
      const faceUp = first.length ? 1 : (sr.previewPages === undefined ? 1 : sr.previewPages);
      const pages = groups.map((kinds, i) => ({ ...(sr.collection || { id: sr.id, name: sr.id }), kinds, looksSeries: sr.id,
        looksOnly: preview && i < faceUp, comingSoon: preview && i >= faceUp, part: i + 1, parts: groups.length }));
      return { front: pages.filter(p => !p.comingSoon), soon: pages.filter(p => p.comingSoon) };
    },

    /** The first emote page (kept for older callers), or null when off. */
    page() { return GB.EmotePage.pages().find(p => !p.boosts) || null; },

    /** Every looks-only card's kind, for the card art loader and the theme check ([] when switched off). */
    kinds() { return (GB.EmotePage.on() ? cfg().kinds : []).concat(GB.EmotePage.boostsOn() ? boostCfg().kinds : [], ...seriesCfg().map(sr => sr.kinds)); },

    /** The page's header lines, the same three every page has (view/cardBook.js header): { series, page, hint }. `hint` is the book's own
     *  line about cards dropping from chests, used once the series is live. */
    header(pg, { hint = '' } = {}) {
      const page = `Page ${pg.part || 1} of ${pg.parts || 1}`, soon = 'Coming soon. Tap a card to look closer.';
      if (pg.boosts) return { series: `${pg.name}  \u00b7  Coming soon`, page, hint: soon };
      const sr = pg.looksSeries && seriesCfg().find(x => x.id === pg.looksSeries);
      const e = sr || cfg(), series = String(e.series || 'S1').replace(/^S/, '');
      return { series: `${pg.name}  \u00b7  Series ${series}`, page,
        hint: pg.looksOnly ? soon : pg.comingSoon ? 'Coming soon. These cards show when the series launches.' : hint };
    },

    /** The line under a tile: an emote card's rarity and number, a boost card's rarity and "Boost", each in its rarity's colour (one short
     *  line that fits its column). A preview placeholder (faceUp false) says only "Coming soon". */
    tileLabel(kind, { faceUp = true } = {}) {
      const e = cfg(), colors = (e && e.colors) || {}, color = colors[kind.rarity] || '#ffffff';
      if (!faceUp) return { text: 'Coming soon', color: '#c8c0dc' };
      if (kind.boost) return { text: `${kind.rarityLabel}  \u00b7  Boost`, color };
      if (kind.looks && kind.edition) return { text: `Holo  \u00b7  #${String(kind.num).padStart(4, '0')}`, color: kind.editionColor || color };
      return { text: `${kind.rarityLabel}  \u00b7  #${String(kind.num).padStart(4, '0')}`, color };
    },

    /** The card viewer's second line for a looks-only card. */
    infoLine(kind) {
      if (kind.boost) return `Boost card  \u00b7  ${kind.rarityLabel}  \u00b7  Coming soon`;
      if (kind.looks) {
        const sr = seriesCfg().find(x => x.id === kind.looks) || {}, name = (sr.collection && sr.collection.name) || '';
        return `${kind.edition || kind.rarityLabel}  \u00b7  ${name} ${(sr.series || 'S1')}  \u00b7  Coming soon`;
      }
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
