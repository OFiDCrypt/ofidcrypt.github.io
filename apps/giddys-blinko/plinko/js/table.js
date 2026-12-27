/**
 * PLINKO TEST: the board layout and the prize table (asset sheets pages 20 and 21, approved as drawn, Dec 27).
 * Data only. Each cup is a prize TIER. Since build 113 the table also sets how often each tier comes up (`odds`): the cup is picked from
 * the round's seed first, and the ball is guided there (js/physics.js), so the odds are the table's wherever the player taps. Inside a
 * tier, the cup is picked by a fair board's weights and the prize by weight from `prizes`. Nothing here is counted: the test page shows
 * what a player would win, and no card, coin or point goes anywhere. In the real round the table would live with the points engine (open question).
 */
(function (root) {
  'use strict';

  const TABLE = {
    enabled: true,          // false shows a "turned off" note on the page instead of the board
    version: 'test-1',
    rows: 12,
    // one entry per cup, left to right; kept mirror-symmetric so the board looks fair
    cups: ['rare', 'rare', 'good', 'empty', 'small', 'empty', 'small', 'empty', 'small', 'empty', 'good', 'rare', 'rare'],
    tiers: {
      rare:  { label: 'Rare',  color: '#ffc928' },
      good:  { label: 'Good',  color: '#b48cff' },
      small: { label: '10',    color: '#ff80d5' },
      empty: { label: '\u2013', color: '#6a6080' },
    },
    // shares within a tier (they need not add up to 100: each is weight / sum)
    prizes: {
      // which card the rare tier's "A card" gives: the card distribution panel's settings (cards-admin/), Plinko source
      rare:  [{ id: 'card', name: 'A card', icon: 'card', weight: 40 }, { id: 'gold', name: 'Gold coin', icon: 'gold', weight: 60 }],
      good:  [{ id: 'powerup', name: 'Power-up card', icon: 'powerup', weight: 50 }, { id: 'silver2', name: 'Two silver coins', icon: 'silver', weight: 50 }],
      small: [{ id: 'points10', name: '10 points', icon: null, weight: 85 }, { id: 'silver1', name: 'One silver coin', icon: 'silver', weight: 15 }],
      empty: [{ id: 'none', name: 'So close!', icon: null, weight: 100 }],
    },
    // how often each tier comes up, in percent (they need not add up to 100: each is share / sum). Defaults: a fair 12-row board.
    odds: { rare: 0.6, good: 3.2, small: 46.7, empty: 49.4 },
    ballsPerRound: 3,
  };

  /** Pick a prize in this tier with r in [0, 1). */
  function pick(table, tier, r) {
    const list = table.prizes[tier] || [], sum = list.reduce((n, p) => n + Math.max(0, +p.weight || 0), 0);
    if (!list.length || sum <= 0) return null;
    let x = r * sum;
    for (const p of list) { x -= Math.max(0, +p.weight || 0); if (x < 0) return p; }
    return list[list.length - 1];
  }

  /** The chance of each cup on a perfectly fair board (a ball goes left or right at each of `rows` pegs): C(rows, k) / 2^rows. */
  function fairOdds(rows) {
    const out = [], n = 2 ** rows;
    let c = 1;
    for (let k = 0; k <= rows; k++) { out.push(c / n); c = c * (rows - k) / (k + 1); }
    return out;
  }

  /** Pick the cup for a drop with r in [0, 1): first the tier by `odds`, then one of that tier's cups by a fair board's weights. */
  function pickCup(table, r) {
    const fair = fairOdds(table.rows), cups = table.cups, w = cups.map((t, k) => {
      const tierFair = cups.reduce((a, u, j) => a + (u === t ? fair[j] : 0), 0);
      return Math.max(0, +table.odds[t] || 0) * (tierFair ? fair[k] / tierFair : 0);
    });
    const sum = w.reduce((a, b) => a + b, 0);
    if (!(sum > 0)) return Math.floor(cups.length / 2);
    let x = r * sum;
    for (let k = 0; k < w.length; k++) { x -= w[k]; if (x < 0) return k; }
    return w.length - 1;
  }

  /** The chance of each tier with this table, in [0, 1]. */
  function tierShares(table) {
    const tiers = [...new Set(table.cups)], sum = tiers.reduce((a, t) => a + Math.max(0, +table.odds[t] || 0), 0) || 1;
    return Object.fromEntries(tiers.map(t => [t, Math.max(0, +table.odds[t] || 0) / sum]));
  }

  const api = { TABLE, pick, pickCup, tierShares, fairOdds };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlinkoTable = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
