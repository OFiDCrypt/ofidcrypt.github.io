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

test('the emote and boost cards\' holo panel runs right up to the Material / Emotion box, past its rounded corners, square at the box (Madden, Dec 29)', () => {
  require(path.join('..', 'src', 'view', 'holoStrip.js'));
  for (const k of E.kinds.concat(GB.CONFIG.card.boosts.kinds)) {
    const p = GB.HoloStrip.panel(k);
    assert.ok(p.x + p.w >= 444 + 8, k.id + ': the light reaches the box and its corner curve');
    assert.ok(p.y >= 889 && p.y + p.h <= 954, k.id + ': inside the strip\'s hard edge lines, which stay the hard colour');
    assert.equal(p.square, true);
  }
  const hero = GB.HoloStrip.panel(GB.CONFIG.card.kinds[0]);
  assert.deepEqual([hero.x, hero.y, hero.w, hero.h, hero.square], [152, GB.CONFIG.card.kinds[0].holoY, 276, 65, false], 'hero and challenger cards keep their panel');
  const viewer = fs.readFileSync(path.join(__dirname, '..', 'src', 'view', 'cardViewer.js'), 'utf8');
  assert.ok(!/kind\.holoY/.test(viewer) && /GB\.HoloStrip\.panel\(/.test(viewer), 'the big view lights the kind\'s own panel');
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
