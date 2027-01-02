/**
 * LEVEL BUILDER RULES: the placement maths from the asset sheets (pages 16 to 18), with Tokin's Dec 27 answers:
 * spikes may pass spinners; a moving spinner's sweep may come closer than a ball to another spinner or a shelf (never touching);
 * shelves can float anywhere; a shelf under 60 long (a nub) touches a side wall (Jan 2 2027). Pure functions, no browser, so the tests run them in Node.
 *
 *   BlinkoBuilderRules.check(level, cfg)   -> [{ rule, text, items: [{ kind: 'platforms'|'bars'|'spikes'|'chests', index }] }]  (empty = all pass)
 *   BlinkoBuilderRules.numbers(cfg)        -> the distances in use (shown on the builder's rules panel)
 *
 * cfg is the game's CONFIG (width, height, layout, ball, bar, spike, hero). All distances are game pixels.
 */
(function (root) {
  'use strict';

  const MARGIN = 6;            // safety margin m
  const LIMITS = { bars: 5, spikes: 3, platformsMin: 1, platforms: 5, chestsMin: 1, chests: 3, moving: 7 };
  const CHARACTER_GAP = 52;
  // Nubs (Tokin, Jan 2 2027: "we should be able to make little nubs attached to the side"): shelves from NUB.min long, but one shorter than
  // NUB.shelf has to touch a side wall. A crate still needs a shelf at least 80 long.
  const NUB = { min: 40, shelf: 60 };    // nothing comes lower than this above the character line, so the character can always reach the bottom

  function numbers(cfg) {
    const r = cfg.ball.radius, d = r * 2;
    const R = cfg.bar.length / 2;
    const spikeHalf = cfg.spike.size / 2;
    return {
      width: cfg.width, height: cfg.height, sky: cfg.layout.skyHeight, groundTop: cfg.height - cfg.layout.groundHeight,
      r, d, m: MARGIN, R, spikeHalf, laneMin: cfg.spike.edgeMargin, laneMax: cfg.width - cfg.spike.edgeMargin,
      characterLine: cfg.hero.y, lowest: cfg.hero.y - CHARACTER_GAP,
    };
  }

  /** Distance from a point to a shelf (an axis-aligned box centred on x, y). */
  function boxDist(px, py, p) {
    const dx = Math.max(Math.abs(px - p.x) - p.w / 2, 0), dy = Math.max(Math.abs(py - p.y) - p.h / 2, 0);
    return Math.hypot(dx, dy);
  }
  const round1 = v => Math.round(v * 10) / 10;

  function check(level, cfg) {
    const n = numbers(cfg), out = [];
    const add = (rule, text, items) => out.push({ rule, text, items });
    const P = level.platforms || [], B = level.bars || [], S = level.spikes || [], C = level.chests || [];
    const label = (kind, i) => ({ platforms: 'Shelf', bars: 'Spinner', spikes: 'Spike', chests: 'Crate' }[kind]) + ' ' + (i + 1);

    // Limits (page 18)
    if (B.length > LIMITS.bars) add('limits', `At most ${LIMITS.bars} spinners (this level has ${B.length}).`, []);
    if (S.length > LIMITS.spikes) add('limits', `At most ${LIMITS.spikes} spikes (this level has ${S.length}).`, []);
    if (P.length < LIMITS.platformsMin) add('limits', 'At least one shelf, so a crate has somewhere to sit.', []);
    if (P.length > LIMITS.platforms) add('limits', `At most ${LIMITS.platforms} shelves (this level has ${P.length}).`, []);
    if (C.length < LIMITS.chestsMin) add('limits', 'At least one crate spot, so the level gives coins and cards.', []);
    if (C.length > LIMITS.chests) add('limits', `At most ${LIMITS.chests} crate spots (this level has ${C.length}).`, []);
    if (B.length + S.length > LIMITS.moving) add('limits', `At most ${LIMITS.moving} moving objects, spinners and spikes together.`, []);

    // Spinners (rules A, B, C, top and bottom)
    B.forEach((b, i) => {
      const moving = b.spin !== 0;
      const wallGap = n.R + n.d + n.m;
      if (b.x < wallGap || b.x > n.width - wallGap)
        add(
          'B',
          `${label('bars', i)} is too close to the side: keep its centre between ${round1(wallGap)} and ${round1(n.width - wallGap)}.`,
          [{ kind: 'bars', index: i }]
        );
      if (b.y < n.sky + n.d + n.R) add('top', `${label('bars', i)} reaches into the sky zone: move it down to y ${round1(n.sky + n.d + n.R)} or lower.`, [{ kind: 'bars', index: i }]);
      if (b.y + n.R > n.lowest) add('bottom', `${label('bars', i)} comes too close to the character: move it up to y ${round1(n.lowest - n.R)} or higher.`, [{ kind: 'bars', index: i }]);
      for (let j = i + 1; j < B.length; j++) {
        const dist = Math.hypot(b.x - B[j].x, b.y - B[j].y), need = n.R * 2 + 2;
        if (dist <= need)
          add(
            'A',
            `${label('bars', i)} and ${label('bars', j)} overlap when they turn (${round1(dist)} apart, more than ${round1(need)} needed).`,
            [
              { kind: 'bars', index: i },
              { kind: 'bars', index: j },
            ]
          );
      }
      P.forEach((p, k) => {
        const dist = boxDist(b.x, b.y, p), need = moving ? n.R + 2 : n.R + n.d + n.m;
        if (dist < need) add('C', moving
          ? `${label('bars', i)} hits ${label('platforms', k).toLowerCase()} as it turns (${round1(dist)} from it, more than ${round1(need)} needed).`
          : `${label('bars', i)} stands still, so it needs a ball's width from ${label('platforms', k).toLowerCase()} (${round1(dist)}, at least ${round1(need)}).`,
        [{ kind: 'bars', index: i }, { kind: 'platforms', index: k }]);
      });
    });

    // Spike lanes (rule D)
    S.forEach((s, i) => {
      if (s.y - n.spikeHalf < n.sky) add('D', `${label('spikes', i)} runs in the sky zone: move it down to y ${n.sky + n.spikeHalf} or lower.`, [{ kind: 'spikes', index: i }]);
      if (s.y + n.spikeHalf > n.lowest) add('bottom', `${label('spikes', i)} runs too close to the character: move it up to y ${n.lowest - n.spikeHalf} or higher.`, [{ kind: 'spikes', index: i }]);
      P.forEach((p, k) => {
        const overlapsX = p.x + p.w / 2 > n.laneMin - n.spikeHalf && p.x - p.w / 2 < n.laneMax + n.spikeHalf;
        if (!overlapsX) return;
        const gap = Math.abs(s.y - p.y);
        const touch = p.h / 2 + n.spikeHalf + 2, above = p.h / 2 + n.d + n.spikeHalf;
        if (gap < touch)
          add('D', `${label('spikes', i)} runs through ${label('platforms', k).toLowerCase()} (${gap} apart, at least ${touch} needed).`, [
            { kind: 'spikes', index: i },
            { kind: 'platforms', index: k },
          ]);
        else if (s.y < p.y && gap < above)
          add(
            'D',
            `${label('spikes', i)} runs just above ${label('platforms', k).toLowerCase()} and would pop a resting ball (${gap} apart, at least ${above} needed).`,
            [
              { kind: 'spikes', index: i },
              { kind: 'platforms', index: k },
            ]
          );
      });
      for (let j = i + 1; j < S.length; j++) {
        const gap = Math.abs(s.y - S[j].y), need = n.spikeHalf * 2 + n.d + n.m;
        if (gap < need)
          add('D', `${label('spikes', i)} and ${label('spikes', j)} run too close together (${gap} apart, at least ${need} needed).`, [
            { kind: 'spikes', index: i },
            { kind: 'spikes', index: j },
          ]);
      }
    });

    // Shelves (rule E, shelves float freely, character lane)
    P.forEach((p, i) => {
      const left = p.x - p.w / 2, right = p.x + p.w / 2, gap = n.d + n.m;
      if (left > 0.5 && left < gap) add('wall', `${label('platforms', i)} leaves a gap at the left edge a ball could wedge in: touch the edge or leave ${gap}.`, [{ kind: 'platforms', index: i }]);
      if (p.w < NUB.shelf && left > 0.5 && right < n.width - 0.5)
        add('nub', `${label('platforms', i)} is shorter than ${NUB.shelf}: a short shelf (a nub) has to touch a side wall.`, [
          { kind: 'platforms', index: i },
        ]);
      if (right < n.width - 0.5 && right > n.width - gap)
        add('wall', `${label('platforms', i)} leaves a gap at the right edge a ball could wedge in: touch the edge or leave ${gap}.`, [
          { kind: 'platforms', index: i },
        ]);
      if (p.y + p.h / 2 > n.lowest) add('bottom', `${label('platforms', i)} sits too close to the character: move it up to y ${n.lowest - p.h / 2} or higher.`, [{ kind: 'platforms', index: i }]);
      if (p.y - p.h / 2 < n.sky + n.d)
        add('top', `${label('platforms', i)} sits in or just under the sky zone: move it down to y ${n.sky + n.d + p.h / 2} or lower.`, [
          { kind: 'platforms', index: i },
        ]);
      for (let j = i + 1; j < P.length; j++) {
        const q = P[j];
        const xOverlap = Math.min(right, q.x + q.w / 2) - Math.max(left, q.x - q.w / 2);
        const yGap = Math.abs(p.y - q.y) - (p.h + q.h) / 2;
        const xGap = -xOverlap;
        if (xOverlap > 0 && yGap < 76)
          add(
            'E',
            `${label('platforms', i)} and ${label('platforms', j)} are stacked too close (${round1(Math.max(yGap, 0))} between them, at least 76 for a crate and two balls).`,
            [
              { kind: 'platforms', index: i },
              { kind: 'platforms', index: j },
            ]
          );
        else if (xOverlap <= 0 && yGap < 0 && xGap < gap)
          add(
            'E',
            `${label('platforms', i)} and ${label('platforms', j)} sit side by side with too small a gap (${round1(xGap)}, at least ${gap}).`,
            [
              { kind: 'platforms', index: i },
              { kind: 'platforms', index: j },
            ]
          );
      }
    });

    // Crates
    C.forEach((c, i) => {
      const p = P[c.platform];
      if (!p) { add('crate', `${label('chests', i)} has no shelf.`, [{ kind: 'chests', index: i }]); return; }
      if (p.w < 80)
        add('crate', `${label('chests', i)} needs a shelf at least 80 long (${label('platforms', c.platform).toLowerCase()} is ${p.w}).`, [
          { kind: 'chests', index: i },
          { kind: 'platforms', index: c.platform },
        ]);
      if (Math.abs(c.offsetX) > p.w / 2 - cfg.chest.width / 2) add('crate', `${label('chests', i)} hangs off the end of its shelf.`, [{ kind: 'chests', index: i }]);
    });

    // Final pocket check: grow shelves and walls by a ball's radius plus the margin on a 4 px grid and flood the open space from the sky.
    // Moving spinners and spikes clear their own paths, so only shelves and stationary spinners count.
    const pocket = pockets(level, n);
    if (pocket) add('pocket', `There is a closed-in spot near x ${pocket.x}, y ${pocket.y} where a ball could get stuck.`, []);
    return out;
  }

  function pockets(level, n) {
    const G = 4, grow = n.r + n.m;
    const cols = Math.ceil(n.width / G), rows = Math.ceil(n.groundTop / G);
    const blocked = new Uint8Array(cols * rows);
    const solid = (level.platforms || []).map(p => ({ x0: p.x - p.w / 2 - grow, x1: p.x + p.w / 2 + grow, y0: p.y - p.h / 2 - grow, y1: p.y + p.h / 2 + grow }));
    const still = (level.bars || []).filter(b => b.spin === 0);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * G + G / 2, y = row * G + G / 2;
        let b = x < n.r || x > n.width - n.r;
        for (let k = 0; !b && k < solid.length; k++) { const s = solid[k]; b = x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1; }
        for (let k = 0; !b && k < still.length; k++) b = Math.hypot(x - still[k].x, y - still[k].y) < n.R + grow;
        blocked[row * cols + col] = b ? 1 : 0;
      }
    }
    const seen = new Uint8Array(cols * rows), stack = [];
    for (let col = 0; col < cols; col++) if (!blocked[col]) { seen[col] = 1; stack.push(col); }
    while (stack.length) {
      const i = stack.pop(), row = Math.floor(i / cols), col = i % cols;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
        const c2 = col + dx, r2 = row + dy;
        if (c2 < 0 || c2 >= cols || r2 < 0 || r2 >= rows) return;
        const j = r2 * cols + c2;
        if (!blocked[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      });
    }
    for (let i = 0; i < cols * rows; i++) if (!blocked[i] && !seen[i]) return { x: (i % cols) * G + G / 2, y: Math.floor(i / cols) * G + G / 2 };
    return null;
  }

  const rules = { check, numbers, LIMITS, MARGIN, NUB };
  root.BlinkoBuilderRules = rules;
  if (typeof module === 'object' && module.exports) module.exports = rules;
})(typeof globalThis !== 'undefined' ? globalThis : this);
