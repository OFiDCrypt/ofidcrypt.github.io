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
  // the opening line itself says what is left out; "Solana Link" is only the name of a Pulse box row
  const all = JSON.stringify(Object.assign({}, f, { about: '' })).replace(/Solana Link/g, '');
  assert.doesNotMatch(all, /\$|price|CADG|\bGIDDY\b|token|solana|wallet|\bbuy/, 'no prices, token names or money talk');
});

test('the Originals, locked characters and Pulse box names match the game', () => {
  const f = facts.build();
  assert.equal(JSON.stringify(f.originals.cards), '["Golden Giddy"]');   // arrays from the game's sandbox: compare as text
  assert.equal(f.characters.playable.filter(c => c.startsLocked).map(c => c.name).join(','), 'Buster,Rex');
  const screen = fs.readFileSync(require('path').join(__dirname, '../src/view/accountScreen.js'), 'utf8');
  for (const r of f.pulse.rows) assert.ok(screen.includes(`name: '${r.name}'`), `the account screen still has a Pulse row named ${r.name}`);
});

test('the rules sheet is in the facts (Ask Giddy answers rule questions from it), and the win reads as catches, not points', () => {
  const f = facts.build();
  assert.ok(f.rules.length >= 6 && f.rules.every(s => s.title && s.lines.length));
  assert.match(f.round.win, /^Catch \d+ balls to win \(catches, not points\)\.$/);
  assert.match(f.rules[0].lines[0], /not points/);
});
