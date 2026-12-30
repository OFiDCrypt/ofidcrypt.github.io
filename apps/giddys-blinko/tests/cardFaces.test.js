'use strict';
// One card lookup for every card type (src/core/cardFaces.js; Tokin, Dec 30: "Backs and custom themes should work there too").
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
['src/config.js', 'src/core/cardFaces.js'].forEach(f => vm.runInThisContext(read(f), { filename: f }));
const GB = globalThis.GBlinko, F = GB.CardFaces, c = GB.CONFIG.card;

test('every card type has its face and half-size face, and the files are there', () => {
  const ids = [c.kinds[0].id, c.walletKinds[0].id, c.emotes.kinds[0].id, c.emotes.kinds[99].id, c.boosts.kinds[0].id];
  ids.forEach(id => {
    const full = F.face(id), small = F.small(id);
    assert.ok(full && fs.existsSync(path.join(root, full)), `${id} face ${full}`);
    assert.ok(small && fs.existsSync(path.join(root, small)), `${id} small ${small}`);
  });
  assert.equal(F.face('no-such-card'), null);
  assert.equal(F.small(undefined), null);
});

test('the back shown follows the chosen card back theme; the Originals keep their own; unknown themes get Blinko\u2019s back', () => {
  assert.equal(F.back('classic/original'), 'assets/cards/back.webp');
  assert.equal(F.back('classic/candy'), 'assets/cards/collections/thumbs/classic-candy.webp');
  assert.equal(F.back('trip-sheet/ocean'), 'assets/cards/collections/thumbs/trip-sheet-ocean.webp');
  assert.equal(F.back('nope/nope'), 'assets/cards/back.webp');
  assert.equal(F.back('classic/candy', c.walletKinds[0].id), 'assets/cards/originals/originals-back.webp');
  GB.CONFIG.themeStore.collections.filter(x => x.section === 'cards').forEach(col => col.items.forEach(it => {
    const b = F.back(`${col.id}/${it.theme || it.id}`);
    assert.ok(fs.existsSync(path.join(root, b)), b);
  }));
});

test('wired in: the game and the Plinko page load it after config, the gift reveal and the Plinko results use it, the board takes the chosen back', () => {
  const html = read('index.html'), pk = read('plinko/index.html'), app = read('plinko/js/app.js'), bonus = read('src/plinkoBonus.js');
  assert.ok(html.indexOf('src/core/cardFaces.js') > html.indexOf('src/config.js') && html.indexOf('src/core/cardFaces.js') < html.indexOf('src/cardGifts.js'));
  assert.ok(pk.indexOf('../src/core/cardFaces.js') > pk.indexOf('../src/config.js') && pk.indexOf('../src/core/cardFaces.js') < pk.indexOf('js/app.js'));
  assert.match(read('src/cardGifts.js'), /GB\.CardFaces \? GB\.CardFaces\.face\(gift\.card\) : null/);
  assert.match(app, /full = F \? F\.small\(d\.card\.id\) : null/);
  assert.match(bonus, /tell\(\{ plan, final: true, back: backNow\(\) \}\)/);
  assert.match(app, /e\.data\.back === 'string' && \/\^assets\\\/cards\\\//, 'only a picture in the game\u2019s own card folder');
});
