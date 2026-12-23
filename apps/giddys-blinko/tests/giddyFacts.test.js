'use strict';
// Ask Giddy's facts file (tools/giddy-facts.js, a removable build step): giddy-facts.json must be what the game's own files say now, so the chat
// server never answers from an old copy. When this fails, run: node tools/giddy-facts.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const facts = require('../tools/giddy-facts.js');

test('giddy-facts.json is up to date with the game (run node tools/giddy-facts.js after any change, and with each build)', () => {
  assert.equal(fs.readFileSync(facts.OUT, 'utf8'), facts.text());
});

test('the facts name every playable character, all the cards, and nothing about prices or tokens', () => {
  const f = facts.build();
  assert.deepEqual(f.characters.playable.map(c => c.name), ['Giddy', 'Buster', 'Rex']);
  assert.equal(f.cards.list.length, 8);
  assert.ok(f.cards.list.every(c => ['common', 'uncommon', 'rare'].includes(c.rarity) && c.points === c.power + c.defense));
  assert.ok(f.help.length >= 4 && f.help.every(p => p.rows.length));
  const all = JSON.stringify(Object.assign({}, f, { about: '' }));   // the opening line itself says what is left out
  assert.doesNotMatch(all, /\$|price|CADG|\bGIDDY\b|token|solana|wallet|\bbuy/, 'no prices, token names or money talk');
});
