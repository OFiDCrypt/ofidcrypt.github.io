'use strict';
// Bouncy emote cards, looks only (build 111): a page in the card book that collects nothing, counts nothing and never drops from a chest.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');
['view/emotePage.js', 'view/cardBook.js'].forEach(f => require(path.join('..', 'src', f)));
const E = GB.CONFIG.card.emotes;

test('all 100 Series 1 cards are in the book, six to a page in number order, then the boost page last', () => {
  const pages = GB.cardPages({}), looks = pages.filter(p => p.looksOnly);
  assert.equal(looks.length, 18);
  const emotes = looks.filter(p => p.id === 'bouncy');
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
  E.enabled = false; B.enabled = false;
  try { assert.ok(!GB.cardPages({}).some(p => p.looksOnly)); assert.deepEqual(GB.EmotePage.kinds(), []); } finally { E.enabled = true; B.enabled = true; }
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
  assert.match(src, /looks && !ready \? GB\.EmotePage\.blankFace/, 'the book uses the blank face while a looks-only picture loads');
  assert.match(src, /GB\.EmotePage\.warm\(this\.scene, \[this\.pages\[this\.page - 1\], this\.pages\[this\.page \+ 1\]\]\)/, 'the pages either side are fetched ahead');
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
    assert.equal(em.length, 17); assert.ok(em.every(p => !p.looksOnly), 'ordinary pages');
    assert.ok(GB.cardPages({}).find(p => p.boosts).looksOnly, 'the boost page stays a preview');
  } finally { E.live = false; }
  assert.ok(GB.cardPages({}).filter(p => p.id === 'bouncy').every(p => p.looksOnly));
});
