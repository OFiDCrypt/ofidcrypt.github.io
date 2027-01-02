'use strict';
// Bouncy emote cards, looks only (build 111): a page in the card book that collects nothing, counts nothing and never drops from a chest.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');
['view/emotePage.js', 'view/cardBook.js', 'core/cardFaces.js'].forEach(f => require(path.join('..', 'src', f)));
const E = GB.CONFIG.card.emotes;

test('all 100 Series 1 cards are in the book, six to a page in number order, then the boost page last', () => {
  const pages = GB.cardPages({}), looks = pages.filter(p => p.looksOnly || p.comingSoon);
  assert.equal(looks.length, 22);   // 17 emote pages, Pixel Giddy and Giddy Geezers two each (Jan 2 2027), boosts
  const emotes = looks.filter(p => p.id === 'bouncy');
  assert.deepEqual(emotes.map(p => !!p.looksOnly), [true, ...Array(16).fill(false)], 'before launch only the first page is face up (Madden, Dec 29)');
  assert.ok(emotes.slice(1).every(p => p.comingSoon), 'the rest are placeholders, marked Coming soon');
  assert.equal(emotes.length, 17); assert.equal(emotes[16].kinds.length, 4);
  assert.deepEqual(emotes.flatMap(p => p.kinds.map(k => k.num)), Array.from({ length: 100 }, (_, i) => i + 1));
  assert.equal(pages[pages.length - 1].id, 'boosts');
  const by = r => E.kinds.filter(k => k.rarity === r).length;
  assert.deepEqual([by('common'), by('uncommon'), by('rare'), by('epic'), by('legendary')], [60, 25, 10, 4, 1], 'the approved rarity ladder');
  assert.equal(E.kinds.find(k => k.num === 6).rarity, 'legendary');
});

test('emote cards never drop from chests and never count in CARDS', () => {
  const ids = E.kinds.map(k => k.id);
  assert.ok(!GB.CONFIG.card.kinds.some(k => ids.includes(k.id)), 'not in the drop table');
  const all = {}; ids.forEach(id => { all[id] = 3; });
  assert.deepEqual(GB.cardCount(all), GB.cardCount({}), 'holding them would change nothing in the count');
});

test('each switch hides its cards, and both off leave the book exactly as before', () => {
  const B = GB.CONFIG.card.boosts;
  E.enabled = false;
  try { assert.ok(!GB.cardPages({}).some(p => p.id === 'bouncy')); assert.ok(GB.cardPages({}).some(p => p.boosts)); } finally { E.enabled = true; }
  B.enabled = false;
  try { assert.ok(!GB.cardPages({}).some(p => p.boosts)); } finally { B.enabled = true; }
  const S = GB.CONFIG.card.series;
  E.enabled = false; B.enabled = false; S.forEach(sr => { sr.enabled = false; });
  try { assert.ok(!GB.cardPages({}).some(p => p.looksOnly)); assert.deepEqual(GB.EmotePage.kinds(), []); } finally { E.enabled = true; B.enabled = true; S.forEach(sr => { sr.enabled = true; }); }
});

test('every emote and boost card has its full and half-size art, a rarity row and a label colour', () => {
  for (const k of E.kinds.concat(GB.CONFIG.card.boosts.kinds)) {
    const full = GB.sharedImages[k.slot];
    assert.ok(fs.existsSync(path.join(__dirname, '..', full)), full);
    assert.ok(fs.existsSync(path.join(__dirname, '..', full.replace('assets/cards/', 'assets/cards/small/'))), 'small copy of ' + full);
    assert.ok(GB.CONFIG.card.rarities[k.rarity], k.id + ' rarity row');
    assert.match(GB.EmotePage.tileLabel(k).color, /^#[0-9a-f]{6}$/);
    assert.match(GB.EmotePage.infoLine(k), /Coming soon$/);
  }
});

test('the emote and boost cards\' light covers the whole holo strip round the Material / Emotion box and never the box itself (Madden, Dec 29)', () => {
  require(path.join('..', 'src', 'view', 'holoStrip.js'));
  const HS = GB.HoloStrip;
  for (const k of E.kinds.concat(GB.CONFIG.card.boosts.kinds)) {
    const p = HS.panel(k), C = p.cut;
    assert.ok(C, k.id + ': the box is cut out');
    assert.ok(p.y >= 889 && p.y + p.h <= 954, k.id + ': inside the strip\'s hard edge lines');
    assert.ok(p.x + p.w >= C.x + C.w + 2, k.id + ': the light reaches past the box\'s right end (the thin holo line wraps round it)');
    // the shine's pieces cover every strip point that is not on the box, and none that is
    const parts = HS.pieces(p), on = (x, y) => parts.some(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h && !(q.curve && !HS.lit(p, x, y)));
    assert.ok(on(300, 920) && on(441, 920) && on(460, 889.5) && on(460, 953) && on(679, 920), k.id + ': left of the box, the lines above and below, past its end');
    assert.ok(on(443, 891), k.id + ': the notch outside the box\'s top left curve');
    assert.ok(on(670, 889.5) && !on(679.5, 889.5), k.id + ': the strip\'s rounded right end is followed, nothing past its corner');
    assert.ok(!on(672, 920) && !on(675, 895), k.id + ': nothing on the box\'s right end or its corner');
    assert.ok(!on(444, 920) && !on(560, 920) && !on(450, 896), k.id + ': nothing on the box, its left edge or inside its corner curve');
    for (const q of parts) assert.ok((q.cols + 1) * (q.rows + 1) <= 255, 'fits cardTilt\'s grid');
  }
  assert.equal(HS.inCut({ x: 0, y: 0, w: 100, h: 40, r: 10 }, 1, 1), false, 'outside the rounded corner');
  assert.equal(HS.inCut({ x: 0, y: 0, w: 100, h: 40, r: 10 }, 5, 5), true);
  const hero = HS.panel(GB.CONFIG.card.kinds[0]);
  assert.deepEqual([hero.x, hero.y, hero.w, hero.h, hero.square, hero.cut], [152, GB.CONFIG.card.kinds[0].holoY, 276, 65, false, null], 'hero and challenger cards keep their panel');
  assert.equal(HS.pieces(hero).length, 1);
  const viewer = fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'cardViewer.js'), 'utf8');
  assert.ok(!/kind\.holoY/.test(viewer) && /GB\.HoloStrip\.panel\(/.test(viewer), 'the big view lights the kind\'s own panel');
  const tilt = fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'cardTilt.js'), 'utf8');
  assert.match(tilt, /HS\.pieces\(P\)/, 'the tilt shine draws the pieces, not one rectangle');
});

test('preview cards start face up: a tile still loading shows a blank face edged in its rarity colour, never the card back (Madden, Dec 29)', () => {
  const made = [];
  const scene = { add: { rectangle: (x, y, w, h, fill, alpha) => { const r = { x, y, w, h, fill, alpha, setStrokeStyle(width, color) { r.stroke = { width, color }; return r; } }; made.push(r); return r; } } };
  const kind = E.kinds.find(k => k.rarity === 'legendary');
  const face = GB.EmotePage.blankFace(scene, 10, 20, 103, 144, kind);
  assert.equal(face.w, 103); assert.equal(face.h, 144);
  assert.equal(face.stroke.color, parseInt(E.colors.legendary.slice(1), 16));
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'cardBook.js'), 'utf8');
  assert.match(src, /looks && !ready\s*\?\s*GB\.EmotePage\.blankFace/, 'the book uses the blank face while a looks-only picture loads');
  assert.match(src, /GB\.EmotePage\.warm\(this\.scene, \[side\(-1\), side\(1\)\]\)/, 'the pages either side (wrapping round) are fetched ahead');
});

test('warm fetches only the looks-only pictures that are missing, and nothing for other pages', () => {
  const asked = [];
  const saved = GB.ThemeAssets;
  GB.ThemeAssets = { fetch: (scene, items, done) => { asked.push(items); done(true); } };
  try {
    const scene = { textures: { exists: () => false } };
    const pages = GB.cardPages({}), first = pages.find(p => p.id === 'bouncy');
    GB.EmotePage.warm(scene, [pages[0], first, undefined]);
    assert.equal(asked.length, 1); assert.equal(asked[0].length, first.kinds.length);
    asked.length = 0;
    GB.EmotePage.warm({ textures: { exists: () => true } }, [first]);
    assert.equal(asked.length, 0, 'nothing when every picture is there');
  } finally { GB.ThemeAssets = saved; }
});

test('live: the emote pages show like any collection, each card not found yet; preview again when switched back', () => {
  E.live = true;
  try {
    const em = GB.cardPages({}).filter(p => p.id === 'bouncy');
    assert.equal(em.length, 17); assert.ok(em.every(p => !p.looksOnly && !p.comingSoon), 'ordinary pages');
    assert.ok(GB.cardPages({}).find(p => p.boosts).looksOnly, 'the boost page stays a preview');
  } finally { E.live = false; }
  const back = GB.cardPages({}).filter(p => p.id === 'bouncy');
  assert.ok(back[0].looksOnly && back.slice(1).every(p => p.comingSoon));
});

test('the admin panel\'s one switch decides (points engine GET /v1/series), under the new id or the old one; the config only until it answers', () => {
  const pages = () => GB.cardPages({}).filter(p => p.id === 'bouncy');
  try {
    GB.EmotePage.setSeries({ 'bouncy-s1': 'live' });
    assert.equal(GB.EmotePage.seriesState(), 'live'); assert.ok(pages().every(p => !p.looksOnly && !p.comingSoon), 'live on the old id');
    GB.EmotePage.setSeries({ 'emotes-s1': 'hidden', 'bouncy-s1': 'hidden' });
    assert.equal(pages().length, 0, 'hidden: no emote pages'); assert.ok(GB.cardPages({}).some(p => p.boosts), 'the boost page stays');
    GB.EmotePage.setSeries({ 'emotes-s1': 'preview', 'bouncy-s1': 'live' });
    assert.equal(GB.EmotePage.seriesState(), 'preview', 'the new id wins (team 2\'s series-merge keeps bouncy-s1 as an alias of it)');
    GB.EmotePage.setSeries({ 'emotes-s1': 'nonsense' });
    assert.equal(GB.EmotePage.seriesState(), 'preview', 'an unknown answer falls back to the config');
    GB.EmotePage.setSeries(null); E.live = true;
    assert.equal(GB.EmotePage.seriesState(), 'live', 'no answer yet: CONFIG.card.emotes.live');
  } finally { GB.EmotePage.setSeries(null); E.live = false; }
});

test('header and tile labels: one short line each, the same rows on every emote and boost page', () => {
  const pages = GB.cardPages({}), p1 = pages.find(p => p.emote && p.part === 1), p2 = pages.find(p => p.emote && p.part === 2), boost = pages.find(p => p.boosts);
  assert.deepEqual(GB.EmotePage.header(p1), { series: 'Bouncy emotes  \u00b7  Series 1', page: 'Page 1 of 17', hint: 'Coming soon. Tap a card to look closer.' });
  assert.equal(GB.EmotePage.header(p2).page, 'Page 2 of 17');
  assert.match(GB.EmotePage.header(p2).hint, /^Coming soon\./);
  assert.deepEqual(GB.EmotePage.header(boost), { series: 'Boost cards  \u00b7  Coming soon', page: 'Page 1 of 1', hint: 'Coming soon. Tap a card to look closer.' });
  const B = GB.CONFIG.card.boosts.kinds;
  assert.deepEqual(B.map(k => GB.EmotePage.tileLabel(k).text), ['Rare  \u00b7  Boost', 'Uncommon  \u00b7  Boost', 'Common  \u00b7  Boost', 'Epic  \u00b7  Boost', 'Legendary  \u00b7  Boost'], 'the rarity printed on each card');
  assert.deepEqual(GB.EmotePage.tileLabel(E.kinds[0], { faceUp: false }).text, 'Coming soon');
  for (const k of B) assert.ok(GB.EmotePage.tileLabel(k).text.length <= 'Legendary  \u00b7  #0006'.length, k.id + ' no longer than the longest emote label, which fits');
});

test('Pixel Giddy and Giddy Geezers (Tokin, Jan 2 2027: "the same status as the emotes"): a page each, face up and Coming soon in preview, like any card not found yet once live, gone when hidden', () => {
  const S = GB.CONFIG.card.series;
  assert.deepEqual(S.map(sr => sr.id), ['pixel-giddy', 'giddy-geezers']);
  const pages = GB.cardPages({});
  S.forEach(sr => {
    const pg = pages.filter(p => p.looksSeries === sr.id);
    assert.deepEqual(pg[0].kinds.map(k => k.id), sr.preview, sr.id + ': the three previews on the first page');
    assert.ok(pg[0].looksOnly && !pg[0].comingSoon, sr.id + ': face up before launch');
    assert.ok(pg.slice(1).every(p => p.comingSoon && !p.looksOnly), sr.id + ': the rest Coming soon');
    assert.deepEqual(pg.flatMap(p => p.kinds).map(k => k.id).sort(), sr.kinds.map(k => k.id).sort(), sr.id + ': every card of the spec, once');
    const head = GB.EmotePage.header(pg[0]);
    assert.equal(head.series, `${sr.collection.name}  \u00b7  Series 1`);
    assert.match(head.hint, /^Coming soon/);
    sr.kinds.forEach(k => {
      assert.ok(!GB.CONFIG.card.kinds.some(x => x.id === k.id), k.id + ': never dropped');
      assert.equal(k.points, 0); assert.equal(k.looks, sr.id);
      const full = GB.sharedImages[k.slot];
      assert.ok(fs.existsSync(path.join(__dirname, '..', full)), full);
      assert.ok(fs.existsSync(path.join(__dirname, '..', full.replace('assets/cards/', 'assets/cards/small/'))), 'small copy of ' + full);
      assert.match(GB.EmotePage.infoLine(k), /Coming soon$/);
      assert.equal(GB.CardFaces.kindOf(k.id), k, k.id + ': the card picture lookup finds it (gift reveal, Plinko)');
    });
  });
  const all = {}; S.forEach(sr => sr.kinds.forEach(k => { all[k.id] = 2; }));
  assert.deepEqual(GB.cardCount(all), GB.cardCount({}), 'holding them changes nothing in CARDS');
  const cap = S[0].kinds.find(k => k.edition);
  assert.deepEqual(GB.EmotePage.tileLabel(cap), { text: 'Holo  \u00b7  #0007', color: '#5fd068' }, 'Captain Trench shows his edition in green');
  // the admin panel's switch, per series
  GB.EmotePage.setSeries({ 'pixel-s1': 'hidden', 'geezers-s1': 'live' });
  try {
    const p2 = GB.cardPages({});
    assert.ok(!p2.some(p => p.looksSeries === 'pixel-giddy'), 'hidden: no page');
    const gz = p2.filter(p => p.looksSeries === 'giddy-geezers');
    assert.ok(gz.length && gz.every(p => !p.looksOnly && !p.comingSoon), 'live: ordinary pages, every card not found yet');
    assert.deepEqual(gz.flatMap(p => p.kinds).map(k => k.num), [1, 2, 3, 4, 5, 6], 'live: in number order');
  } finally { GB.EmotePage.setSeries(null); }
});
