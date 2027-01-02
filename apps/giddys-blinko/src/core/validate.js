/** Checks theme and level files before the game uses them. Each returns a list of problems (empty = valid). */
(function (GB) {
  'use strict';

  // Every image slot a theme may fill. The card faces come from CONFIG.card.kinds (one slot per card), so a new card series needs no change here.
  const cardSlots = ((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.kinds) || [])
    .concat(
      (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.walletKinds) || [],
      (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.emotes && GB.CONFIG.card.emotes.kinds) || [],
      (GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.boosts && GB.CONFIG.card.boosts.kinds) || [],
      ...((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.series) || []).map(sr => sr.kinds || [])
    )
    .map(k => k.slot)
    .filter(Boolean);
  const SLOTS = [
    'background',
    'skyZone',
    'ground',
    'stage',
    'hero',
    'avatar',
    'heroBase',
    'ball',
    'bar',
    'platform',
    'spike',
    'coinCadg',
    'coinGiddy',
    ...cardSlots,
    'cardBack',
    'sheep',
    'ironSheep',
    'chest',
    'shadow',
  ];
  const COLOR_KEYS = ['background', 'skyZone', 'skyZoneLine', 'ground', 'solid', 'hero', 'hudText', 'hintText', 'menuDim', 'menuButton'];
  const IMAGE_PATH = /^[\w][\w./-]*\.(png|jpe?g|webp|svg)$/i;

  const num = v => typeof v === 'number' && Number.isFinite(v);

  function level(lv) {
    const e = [];
    const { width, height, layout } = GB.CONFIG;
    if (!lv || typeof lv !== 'object') return ['level must be an object'];
    if (typeof lv.id !== 'string' || !lv.id) e.push('level.id must be a non-empty string');

    const list = (key, check) => {
      if (!Array.isArray(lv[key])) { e.push(`level.${key} must be an array`); return; }
      lv[key].forEach((item, i) => check(item, `${key}[${i}]`));
    };

    list('platforms', (p, at) => {
      if (![p && p.x, p && p.y, p && p.w, p && p.h].every(num)) { e.push(`${at}: x, y, w, h must be numbers`); return; }
      if (p.w <= 0 || p.h <= 0) e.push(`${at}: w and h must be positive`);
      if (p.x - p.w / 2 < 0 || p.x + p.w / 2 > width) e.push(`${at}: extends past the screen sides`);
      if (p.y - p.h / 2 < layout.skyHeight || p.y + p.h / 2 > height - layout.groundHeight) e.push(`${at}: must sit between the sky zone and the ground`);
    });

    const chestSpot = (c, at) => {
      const plat = Array.isArray(lv.platforms) ? lv.platforms[c && c.platform] : null;
      if (!plat) { e.push(`${at}: platform index does not exist`); return; }
      if (!num(c.offsetX) || Math.abs(c.offsetX) > plat.w / 2) e.push(`${at}: offsetX must be a number within the platform width`);
    };
    list('chests', chestSpot);
    if (lv.spareChests !== undefined) list('spareChests', chestSpot);   // optional: extra spots a chest can come back at

    list('bars', (b, at) => { if (![b && b.x, b && b.y, b && b.spin].every(num)) e.push(`${at}: x, y, spin must be numbers`); });
    list('spikes', (s, at) => { if (![s && s.x, s && s.y, s && s.speed].every(num)) e.push(`${at}: x, y, speed must be numbers`); });
    return e;
  }

  function theme(t) {
    const e = [];
    if (!t || typeof t !== 'object') return ['theme must be an object'];
    if (typeof t.id !== 'string' || !t.id) e.push('theme.id must be a non-empty string');
    if (typeof t.title !== 'string') e.push('theme.title must be a string');

    if (t.music !== undefined && t.music !== null && (typeof t.music !== 'string' || !t.music)) e.push('theme.music must be null or a file path');   // reserved: music is not played yet
    if (t.ballPlural !== undefined && (typeof t.ballPlural !== 'string' || !t.ballPlural)) e.push('theme.ballPlural must be a non-empty string');
    if (t.ballName !== undefined && !/^[a-z]+$/.test(t.ballName)) e.push('theme.ballName must be one lowercase word');
    if (t.character !== undefined && (!t.character || typeof t.character.name !== 'string')) e.push('theme.character.name must be a string');
    if (t.animations !== undefined) {
      const a = t.animations && t.animations.hero;
      if (!a || typeof a.path !== 'string' || !IMAGE_PATH.test(a.path) || a.path.includes('..')) e.push('theme.animations.hero.path must be a relative image path');
      else {
        ['frameWidth', 'frameHeight', 'displaySize'].forEach(k => { if (!(typeof a[k] === 'number' && a[k] > 0)) e.push(`theme.animations.hero.${k} must be a positive number`); });
        if (a.hand !== undefined && !(Number.isFinite(a.hand.x) && Number.isFinite(a.hand.y))) e.push('theme.animations.hero.hand needs numeric x and y');
        if (!a.clips || !a.clips.idle) e.push('theme.animations.hero.clips.idle is required');
        else Object.keys(a.clips).forEach(n => {
          const c = a.clips[n];
          if (!['idle', 'move', 'reach', 'turnOut', 'turnIn'].includes(n)) e.push(`theme.animations.hero.clips.${n} is not a known clip`);
          else if (!c || !Number.isInteger(c.start) || !Number.isInteger(c.end) || c.end < c.start || !(c.fps > 0)) e.push(`theme.animations.hero.clips.${n} needs start, end and fps`);
        });
      }
    }
    if (!t.colors || typeof t.colors !== 'object') e.push('theme.colors is missing');
    else COLOR_KEYS.forEach(k => { if (t.colors[k] === undefined) e.push(`theme.colors.${k} is missing`); });

    if (!t.images || typeof t.images !== 'object') e.push('theme.images is missing');
    else {
      Object.keys(t.images).forEach(slot => {
        if (!SLOTS.includes(slot)) { e.push(`theme.images.${slot} is not a known slot`); return; }
        const path = t.images[slot];
        if (path !== null && (typeof path !== 'string' || !IMAGE_PATH.test(path) || path.includes('..'))) {
          e.push(`theme.images.${slot} must be null or a relative image path`);
        }
      });
    }
    return e;
  }

  GB.validate = { level, theme, SLOTS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
