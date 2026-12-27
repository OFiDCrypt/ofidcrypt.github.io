'use strict';
// Bouncy emote cards, looks only (build 111): a page in the card book that collects nothing, counts nothing and never drops from a chest.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');
['view/emotePage.js', 'view/cardBook.js'].forEach(f => require(path.join('..', 'src', f)));
const E = GB.CONFIG.card.emotes;

test('the emote page is last in the book, looks only, with six Series 1 cards', () => {
  const pages = GB.cardPages({});
  const last = pages[pages.length - 1];
  assert.equal(last.id, 'bouncy'); assert.equal(last.looksOnly, true);
  assert.deepEqual(last.kinds.map(k => k.num), [1, 2, 3, 7, 5, 6]);
});

test('emote cards never drop from chests and never count in CARDS', () => {
  const ids = E.kinds.map(k => k.id);
  assert.ok(!GB.CONFIG.card.kinds.some(k => ids.includes(k.id)), 'not in the drop table');
  const all = {}; ids.forEach(id => { all[id] = 3; });
  assert.deepEqual(GB.cardCount(all), GB.cardCount({}), 'holding them would change nothing in the count');
});

test('switching the page off leaves the book exactly as before', () => {
  E.enabled = false;
  try { assert.ok(!GB.cardPages({}).some(p => p.looksOnly)); } finally { E.enabled = true; }
});

test('every emote card has its full and half-size art, a rarity row and a label colour', () => {
  for (const k of E.kinds) {
    const full = GB.sharedImages[k.slot];
    assert.ok(fs.existsSync(path.join(__dirname, '..', full)), full);
    assert.ok(fs.existsSync(path.join(__dirname, '..', full.replace('assets/cards/', 'assets/cards/small/'))), 'small copy of ' + full);
    assert.ok(GB.CONFIG.card.rarities[k.rarity], k.id + ' rarity row');
    assert.match(GB.EmotePage.tileLabel(k).color, /^#[0-9a-f]{6}$/);
    assert.match(GB.EmotePage.infoLine(k), /Coming soon$/);
  }
});
