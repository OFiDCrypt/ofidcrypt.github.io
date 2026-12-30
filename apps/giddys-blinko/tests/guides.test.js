'use strict';
// Blinko's player guides (tools/guides.js) and the rules sheet behind them (tools/blinko-rules.js): the pages must be what the game says now,
// and the win rule must read as catches, never points (Dec 29: Ask Giddy said otherwise). When this fails, run: node tools/guides.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const guides = require('../tools/guides.js');
const { loadGame } = require('../tools/giddy-facts.js');
const { rulesFrom } = require('../tools/blinko-rules.js');

test('both guide pages are up to date with the game (run node tools/guides.js after any rule change, and with each build)', () => {
  for (const [file, html] of Object.entries(guides.pages())) assert.equal(fs.readFileSync(path.join(guides.DIR, file), 'utf8'), html, file);
});

test('the guides and the rules sheet say the win is catches, with the numbers from config', () => {
  const { GB } = loadGame(), R = GB.CONFIG.rules, rules = rulesFrom(GB);
  const all = rules.sections.flatMap(s => s.lines).join('\n');
  assert.match(all, new RegExp(`catch ${R.ballsToWin} balls\\. It is a number of catches, not points`));
  assert.match(all, new RegExp(`when ${R.maxLost} balls have been popped`));
  const pages = Object.values(guides.pages()).join('\n');
  assert.match(pages, new RegExp(`${R.ballsToWin} balls</b> to win\\. It's catches, not points`));
  assert.doesNotMatch(pages, new RegExp(`${R.ballsToWin} points to win`));
  assert.ok(fs.existsSync(path.join(guides.DIR, 'img/home.jpg')) && fs.existsSync(path.join(guides.DIR, 'img/round.jpg')), 'the two pictures the five-minute guide shows');
});

test('the rules sheet covers every part of the game a player asks about', () => {
  const { GB } = loadGame();
  assert.deepEqual(rulesFrom(GB).sections.map(s => s.id), ['goal', 'play', 'crates', 'points', 'cards', 'plinko', 'saving']);
});
