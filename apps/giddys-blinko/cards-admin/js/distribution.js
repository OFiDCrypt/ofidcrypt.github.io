/**
 * CARD DISTRIBUTION (test, build 115; Tokin, Dec 27: "add a switch and control panel to control series distribution").
 * How cards would be shared out once they can drop: per series, an on/off and a share for each rarity, the sources it may come from, and
 * how often a boost card comes up instead. A pull picks the rarity by its share, then one card of that rarity at random.
 * Settings are kept on this device only (localStorage). Nothing here changes the game, a round or any account: the real table would live
 * with the points engine, versioned and replay-checked (an open question for Tokin). Read by the control panel (cards-admin/) and by the
 * Plinko test page's rare cup.
 */
(function (root) {
  'use strict';

  const KEY = 'blinko-card-distribution';
  const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const SOURCES = [{ id: 'chests', label: 'Chests in rounds' }, { id: 'plinko', label: 'Plinko rare cup' }, { id: 'packs', label: 'Packs' }];

  /** The cards from the game's config: emote cards by series, and the boost cards. */
  function cards(GB) {
    const c = (GB && GB.CONFIG && GB.CONFIG.card) || {};
    const emotes = ((c.emotes && c.emotes.kinds) || []).map(k => ({ id: k.id, num: k.num, name: k.name, rarity: k.rarity, series: k.series || 'S1', slot: k.slot }));
    const boosts = ((c.boosts && c.boosts.kinds) || []).map(k => ({ id: k.id, name: k.name, rarity: 'boost', boost: true, slot: k.slot }));
    return { emotes, boosts, series: [...new Set(emotes.map(k => k.series))] };
  }

  /** Starting settings: each card equally likely (shares follow the count per rarity), every source on, boosts 10% of pulls. */
  function defaults(list) {
    const series = {};
    list.series.forEach(s => {
      const of = r => list.emotes.filter(k => k.series === s && k.rarity === r).length;
      series[s] = { on: true, shares: Object.fromEntries(RARITIES.map(r => [r, of(r)])), sources: Object.fromEntries(SOURCES.map(x => [x.id, true])) };
    });
    return { version: 1, series, boosts: { on: true, share: 10, sources: Object.fromEntries(SOURCES.map(x => [x.id, x.id !== 'chests'])) } };
  }

  function load(list, store = root.localStorage) {
    const base = defaults(list);
    try {
      const s = JSON.parse((store && store.getItem(KEY)) || 'null');
      if (s && s.version === 1) {
        Object.keys(base.series).forEach(id => {
          if (s.series && s.series[id])
            base.series[id] = {
              ...base.series[id],
              ...s.series[id],
              shares: { ...base.series[id].shares, ...s.series[id].shares },
              sources: { ...base.series[id].sources, ...s.series[id].sources },
            };
        });
        if (s.boosts) base.boosts = { ...base.boosts, ...s.boosts, sources: { ...base.boosts.sources, ...s.boosts.sources } };
      }
    } catch (e) { /* nothing saved, or unreadable: defaults */ }
    return base;
  }

  function save(settings, store = root.localStorage) { try { store.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* private mode */ } }
  function clear(store = root.localStorage) { try { store.removeItem(KEY); } catch (e) { /* ignore */ } }

  /** The chance of each card for a source: { id: chance }, adding up to 1 (or empty when nothing can come from there). */
  function chances(settings, list, source) {
    const out = {}, pos = v => Math.max(0, +v || 0);
    const series = list.series.filter(s => settings.series[s] && settings.series[s].on && settings.series[s].sources[source]);
    const boostsIn = settings.boosts.on && settings.boosts.sources[source] && list.boosts.length;
    const boostShare = boostsIn ? Math.min(100, pos(settings.boosts.share)) / 100 : 0;
    const groups = [];
    series.forEach(s => RARITIES.forEach(r => {
      const cardsOf = list.emotes.filter(k => k.series === s && k.rarity === r);
      if (cardsOf.length && pos(settings.series[s].shares[r]) > 0) groups.push({ weight: pos(settings.series[s].shares[r]), cards: cardsOf });
    }));
    const total = groups.reduce((n, g) => n + g.weight, 0);
    const emoteShare = total > 0 ? (series.length ? 1 - boostShare : 0) : 0;
    groups.forEach(g => g.cards.forEach(k => { out[k.id] = (out[k.id] || 0) + emoteShare * (g.weight / total) / g.cards.length; }));
    if (boostsIn) { const share = total > 0 ? boostShare : 1; list.boosts.forEach(k => { out[k.id] = share / list.boosts.length; }); }
    return out;
  }

  /** One pull for a source with r in [0, 1): the card, or null when nothing can come from there. */
  function pick(settings, list, source, r) {
    const ch = chances(settings, list, source), all = list.emotes.concat(list.boosts);
    let x = r;
    for (const k of all) { const c = ch[k.id] || 0; if (!c) continue; x -= c; if (x < 0) return k; }
    const last = all.filter(k => ch[k.id] > 0).pop();
    return last || null;
  }

  const api = { KEY, RARITIES, SOURCES, cards, defaults, load, save, clear, chances, pick };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CardsDistribution = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
