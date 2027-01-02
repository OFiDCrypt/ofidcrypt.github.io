/**
 * CARD FACES AND BACKS, one lookup for every card type (Tokin, Dec 30: "Backs and custom themes should work there too"). Hero, challenger,
 * Originals, the Bouncy emote cards and the boost cards are kept in different lists in CONFIG.card (kinds, walletKinds, emotes.kinds,
 * boosts.kinds); this finds a card in any of them, so a screen that shows a card it was handed (the gift reveal, the Plinko results) never
 * falls back to the back only because the card sits in another list. Reads config only: needs src/config.js, nothing else, so the Plinko page
 * (plinko/index.html) loads it too.
 *
 *   GB.CardFaces.kindOf(id)       -> the card's kind, or null
 *   GB.CardFaces.face(id)         -> its full-size picture ('assets/cards/...'), or null
 *   GB.CardFaces.small(id)        -> its half-size picture (assets/cards/small/...), or null
 *   GB.CardFaces.back(themeId, id) -> the small back to show for that card: the Originals' own back, else the chosen card back theme's
 *                                     (the theme store's 214 x 300 tile picture), else Blinko's back
 */
(function (GB) {
  'use strict';

  const lists = () => {
    const c = (GB.CONFIG && GB.CONFIG.card) || {};
    return [].concat(c.kinds || [], c.walletKinds || [], (c.emotes && c.emotes.kinds) || [], (c.boosts && c.boosts.kinds) || [], ...(c.series || []).map(sr => sr.kinds || []));
  };
  const kindOf = id => (id ? lists().find(k => k.id === id) || null : null);
  const face = id => { const k = kindOf(id); return (k && k.slot && GB.sharedImages && GB.sharedImages[k.slot]) || null; };
  const small = id => { const f = face(id); return f && /^assets\/cards\//.test(f) ? f.replace(/^assets\/cards\//, 'assets/cards/small/') : null; };

  /** The theme store tile picture for a card back theme id ('classic/candy'), or null for Blinko's own back or an unknown id. */
  function themeBack(themeId) {
    if (!themeId || themeId === 'classic/original') return null;
    const [coll, slug] = String(themeId).split('/');
    const store = (GB.CONFIG && GB.CONFIG.themeStore) || {}, c = (store.collections || []).find(x => x.id === coll);
    const it = c && (c.items || []).find(i => (i.theme || i.id) === slug);
    return it && it.thumb ? 'assets/cards/' + it.thumb : null;
  }
  function back(themeId, id) {
    const k = kindOf(id);
    if (k && k.collection === 'originals') return 'assets/cards/originals/originals-back.webp';
    return themeBack(themeId) || (GB.sharedImages && GB.sharedImages.cardBack) || 'assets/cards/back.webp';
  }

  GB.CardFaces = { kindOf, face, small, back, themeBack };
})(globalThis.GBlinko = globalThis.GBlinko || {});
