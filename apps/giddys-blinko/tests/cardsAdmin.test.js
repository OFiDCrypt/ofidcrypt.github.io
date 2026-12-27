'use strict';
// The card distribution test panel (cards-admin/, build 115; Tokin, Dec 27: "add a switch and control panel to control series distribution"):
// its maths, that it stays a hidden plug-in that changes nothing in the game, and the Plinko rare cup's card preview.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { GB } = require('./helpers');
const D = require('../cards-admin/js/distribution.js');

const root = path.join(__dirname, '..');
const list = D.cards(GB);
const memory = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };

test('the panel sees all 100 Series 1 cards and the 5 boost cards from the game config', () => {
  assert.equal(list.emotes.length, 100); assert.equal(list.boosts.length, 5); assert.deepEqual(list.series, ['S1']);
});

test('starting settings make every emote card equally likely, and every source adds up to one', () => {
  const s = D.defaults(list);
  assert.deepEqual(s.series.S1.shares, { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 });
  D.SOURCES.forEach(src => { const ch = D.chances(s, list, src.id); assert.ok(Math.abs(Object.values(ch).reduce((a, b) => a + b, 0) - 1) < 1e-9, src.id); });
  const ch = D.chances(s, list, 'chests');
  assert.ok(Math.abs(ch['emote-0001'] - ch['emote-0006']) < 1e-12, 'a common and the legendary are equally likely at the start');
  assert.equal(ch['boost-hot-streak'], undefined, 'boosts are off for chests at the start');
  assert.ok(Math.abs(D.chances(s, list, 'plinko')['boost-hot-streak'] - 0.02) < 1e-12, 'boosts take 10% of Plinko pulls, split five ways');
});

test('shares, switches and sources change the pulls', () => {
  const s = D.defaults(list);
  s.series.S1.shares = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 1 };
  s.boosts.on = false;
  for (let i = 0; i < 50; i++) assert.equal(D.pick(s, list, 'packs', i / 50).id, 'emote-0006', 'only the legendary');
  s.series.S1.sources.packs = false;
  assert.equal(D.pick(s, list, 'packs', 0.5), null, 'nothing can come from a source that is off');
  s.boosts.on = true; s.boosts.sources.packs = true;
  assert.ok(D.pick(s, list, 'packs', 0.5).boost, 'only boosts left');
});

test('settings stay on the device: saved, loaded back, and reset', () => {
  const store = memory(), s = D.defaults(list);
  s.series.S1.shares.legendary = 0.5; s.boosts.share = 25;
  D.save(s, store);
  const back = D.load(list, store);
  assert.equal(back.series.S1.shares.legendary, 0.5); assert.equal(back.boosts.share, 25);
  D.clear(store);
  assert.deepEqual(D.load(list, store), D.defaults(list));
  store.setItem(D.KEY, '{not json'); assert.deepEqual(D.load(list, store), D.defaults(list), 'unreadable settings fall back to the start');
});

test('the panel is a hidden plug-in: kept out of search, not loaded by the game, and it sends nothing', () => {
  const page = fs.readFileSync(path.join(root, 'cards-admin/index.html'), 'utf8');
  assert.ok(page.includes('noindex'));
  assert.ok(!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('cards-admin/'), 'the game page never loads it');
  const code = ['distribution.js', 'panel.js'].map(f => fs.readFileSync(path.join(root, 'cards-admin/js', f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|src\/sim/.test(code), 'nothing sent anywhere, no game rules');
  assert.ok(/img\.classList\.add\('ca-in'\)/.test(code) && /\.ca-cards img \{[^}]*opacity: 0/.test(fs.readFileSync(path.join(root, 'cards-admin/admin.css'), 'utf8')), 'card pictures fade in');
});

test('the Plinko page reads the panel for its rare cup card, and still works without it', () => {
  const page = fs.readFileSync(path.join(root, 'plinko/index.html'), 'utf8');
  assert.ok(page.indexOf('../cards-admin/js/distribution.js') < page.indexOf('js/app.js'));
  const app = fs.readFileSync(path.join(root, 'plinko/js/app.js'), 'utf8');
  assert.ok(/D\.pick\(D\.load\(cardList\), cardList, 'plinko'/.test(app));
  assert.ok(/cardPrize\(round\.prizeRand\(\)\) \|\| picked/.test(app), 'falls back to "A card"');
});
