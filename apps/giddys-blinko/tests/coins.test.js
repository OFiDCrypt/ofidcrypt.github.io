const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
require('../src/themes/default.js');
const { recordEvents, emptyLevel, run } = require('./helpers.js');

test('gold and silver coins keep their labels and pay their own points', () => {
  const { world, events } = recordEvents(emptyLevel());
  world.reset(1);
  const [cadg, giddy] = GB.CONFIG.coin.kinds;
  [cadg, cadg, giddy].forEach(k => world.spawnCoin(300, 500, 0, 0, k));
  run(world, 20);
  assert.equal(world.coinCount, 3);
  assert.deepEqual(world.coinsByKind, { CADG: 2, GIDDY: 1 });
  assert.equal(world.coinPoints(), 2 * 500 + 50, 'gold 500, silver 50');
  const first = events.find(e => e.type === 'coin_collected');
  assert.equal(first.data.symbol, 'CADG');
  assert.equal(first.data.points, 500);
});

test('weighted coin art pick is deterministic and covers all kinds', () => {
  const counts = seed => {
    const { world } = recordEvents(emptyLevel());
    world.reset(seed);
    const c = {};
    for (let i = 0; i < 600; i++) { const s = world.pickCoinKind().symbol; c[s] = (c[s] || 0) + 1; }
    return c;
  };
  assert.deepEqual(counts(7), counts(7));
  const c = counts(7);
  assert.ok(c.GIDDY > c.CADG && c.CADG > 0, JSON.stringify(c));
});

test('time bonus is paid on a win only and added to the points', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  world.coinCount = 3; world.coinsByKind.CADG = 3;
  world.status = 'won'; world.elapsed = 20;
  assert.equal(world.timeBonus(), 400);
  assert.equal(world.points(), 1900);
  world.elapsed = 90;
  assert.equal(world.timeBonus(), 0);
  world.status = 'lost'; world.elapsed = 5;
  assert.equal(world.timeBonus(), 0);
  assert.equal(world.points(), 1500);
});

test('replay rejects an inflated points claim', () => {
  const level = GB.levels.level1;
  const { world } = recordEvents(level);
  world.reset(3);
  for (let i = 0; i < 120 * 30 && world.status === 'playing'; i++) {
    if (i % 90 === 0) world.drop(100 + (i % 7) * 30, 40);
    world.step(GB.CONFIG.step);
  }
  const s = world.summary();
  assert.ok(GB.Replay.verify(level, s.replay, s).ok);
  assert.equal(GB.Replay.verify(level, s.replay, Object.assign({}, s, { points: s.points + 100 })).ok, false);
});

test('an opened chest comes back after the respawn time, in the same place', () => {
  const { world, events } = recordEvents(GB.levels.level1);
  world.reset(5);
  const chest = world.chests[0];
  const { x, y } = chest;
  world.openChest(chest);
  const dt = GB.CONFIG.step;
  for (let i = 0; i < Math.ceil(1 / dt); i++) world.step(dt);
  assert.ok(!world.chests.includes(chest));
  assert.equal(world.respawns.length, 1);
  for (let i = 0; i < Math.ceil((GB.CONFIG.chest.respawnSeconds + 0.5) / dt); i++) world.step(dt);
  const back = world.chests.find(c => c.x === x && c.y === y);
  assert.ok(back && back !== chest && back.state === 'closed');
  assert.equal(events.filter(e => e.type === 'chest_respawned').length, 1);
});

test('a chest never respawns on an armoured sheep: it uses a free spare spot, or waits if there is none', () => {
  const level = JSON.parse(JSON.stringify(GB.levels.level1));
  const run = (lvl) => {
    const { world, events } = recordEvents(lvl);
    world.reset(5);
    const chest = world.chests[0], dt = GB.CONFIG.step;
    world.openChest(chest);
    const sheep = world.spawnSheep(chest);
    Object.assign(sheep, { kind: GB.CONFIG.sheep.kinds.find(k => k.pops), x: chest.x });
    sheep.update = () => {};   // hold the armoured sheep still on the chest's home spot
    for (let i = 0; i < Math.ceil((GB.CONFIG.chest.respawnSeconds + 1.5) / dt); i++) world.step(dt);
    return { world, events, chest, sheep, dt };
  };
  // With a spare spot on the lower shelf the chest still comes back on time, there.
  const a = run(level);
  const back = a.world.chests.find(c => c.id !== a.chest.id && c.def === level.spareChests[0]);
  assert.ok(back, 'the chest came back on the spare spot');
  assert.equal(a.events.find(e => e.type === 'chest_respawned').data.spare, true);
  assert.equal(back.home, a.chest.home, 'its home is still the original spot');
  // Without a spare it waits, then returns home once the sheep leaves.
  const noSpare = JSON.parse(JSON.stringify(level)); delete noSpare.spareChests;
  const b = run(noSpare);
  assert.equal(b.world.chests.some(c => c.home === b.chest.home), false, 'still waiting');
  b.world.removeSheep(b.sheep);
  b.world.step(b.dt);
  assert.equal(b.world.chests.some(c => c.def === b.chest.home), true, 'comes back home once clear');
});

test('a spare spot that already holds a chest is not used twice', () => {
  const level = JSON.parse(JSON.stringify(GB.levels.level1));
  level.spareChests = [{ platform: 1, offsetX: 5 }];   // the same spot as chest #2, which is closed and sitting there
  const { world } = recordEvents(level);
  world.reset(5);
  assert.equal(world.spotTaken(level.spareChests[0]), true);
});

test('all three characters are valid themes and their art files exist', () => {
  const fs = require('fs'), path = require('path');
  ['buster', 'rex', 'giddy'].forEach(id => {
    require(`../src/themes/${id}.js`);
    const t = GB.themes[id];
    assert.deepEqual(GB.validate.theme(t), [], id);
    Object.values(t.images).filter(Boolean).forEach(f => assert.ok(fs.existsSync(path.join(__dirname, '..', f)), `${id}: ${f}`));
  });
  const rexSheet = GB.themes.rex.animations.hero.path;
  assert.ok(fs.existsSync(path.join(__dirname, '..', rexSheet)), 'Rex has his animated hero (turntable included)');
});

test('a coin tossed along the ground rolls, turns as it travels, then settles', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  const coin = world.spawnCoin(200, 586, 120, 0, GB.CONFIG.coin.kinds[0]);
  const dt = GB.CONFIG.step;
  const step = () => coin.update(dt);   // the coin alone, so the hero cannot pick it up
  for (let i = 0; i < 60; i++) step();
  assert.ok(coin.x > 230, 'it keeps rolling forward');
  assert.ok(Math.abs(coin.spin - coin.vx / GB.CONFIG.coin.radius) < 1e-9, 'turning rate matches its travel');
  const angle = coin.angle;
  for (let i = 0; i < 120 * 12; i++) step();
  assert.equal(coin.vx, 0);
  assert.ok(coin.angle > angle);
});

test('collecting a card scores its points and flips it', () => {
  const { world, events } = recordEvents(emptyLevel());
  world.reset(1);
  const [bahbreh, armoured] = GB.CONFIG.card.kinds;
  world.spawnCard(300, 500, 0, 0, bahbreh);
  world.spawnCard(300, 500, 0, 0, armoured);
  run(world, 20);
  assert.deepEqual(world.cardsCollected.slice().sort(), ['armoured', 'bahbreh']);
  assert.equal(world.cardPoints(), (450 + 375) + (900 + 750));
  assert.equal(world.points(), 2475);
  const e = events.find(x => x.type === 'card_collected');
  assert.ok(e.data.name && e.data.points > 0);
});

test('coins and cards pushed together do not stack on one spot', () => {
  const { world } = recordEvents(emptyLevel());
  world.reset(1);
  const [c0, c1, c2] = GB.CONFIG.coin.kinds;
  [c0, c1, c2, c0].forEach(k => world.spawnCoin(100, 400, 0, 0, k));   // all born at exactly the same point
  world.spawnCard(100, 400, 0, 0, GB.CONFIG.card.kinds[0]);
  const all = world.coins.concat(world.cards);
  for (let i = 0; i < 120 * 3; i++) {   // the items alone, so the hero cannot pick them up
    all.forEach(item => item.update(GB.CONFIG.step));
    GB.separateCollectibles(all);
  }
  assert.equal(all.length, 5);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const d = GB.len(all[i].x - all[j].x, all[i].y - all[j].y);
    assert.ok(d >= (all[i].cfg.radius + all[j].cfg.radius) * 0.95, `items ${i} and ${j} overlap (${d.toFixed(1)})`);
  }
});

test('in the game the coin kinds are called gold coins and silver coins', () => {
  const names = GB.CONFIG.coin.kinds.map(k => k.plural);
  assert.deepEqual(names, ['Gold coins', 'Silver coins']);
});

test('a chest of coins mixes gold and silver, and gold stays the rarer one', () => {
  const GB2 = require('../src/sim/node.js');
  const w = new GB2.World(GB2.levels.level1); w.reset(21);
  let gold = 0, silver = 0, mixed = 0;
  for (let i = 0; i < 400; i++) {
    const kinds = []; for (let c = 0; c < GB2.CONFIG.chest.coinCount; c++) kinds.push(w.pickCoinKind().id);
    gold += kinds.filter(k => k === 'cadg').length; silver += kinds.filter(k => k === 'giddy').length;
    if (kinds.includes('cadg') && kinds.includes('giddy')) mixed++;
  }
  assert.ok(gold > 0 && silver > gold * 3, `gold is rare (${gold} gold, ${silver} silver)`);
  assert.ok(mixed > 20, 'one chest can give both');
});

test('the gold chance rises when the player is behind, falls when ahead, and stays within its limits', () => {
  const GB2 = require('../src/sim/node.js'), m = GB2.CONFIG.coin.mix;
  const w = new GB2.World(GB2.levels.level1); w.reset(1);
  const base = w.goldChance();
  w.lost = GB2.CONFIG.rules.maxLost - 1; w.caught = 0; const behind = w.goldChance();
  w.lost = 0; w.caught = GB2.CONFIG.rules.ballsToWin - 1; const ahead = w.goldChance();
  assert.ok(behind > base && ahead < base);
  assert.ok(behind <= m.goldMax && ahead >= m.goldMin);
});

test('a card is worth its power and defense added together, and cards are the biggest prizes', () => {
  GB.CONFIG.card.kinds.forEach(k => assert.equal(k.points, k.power + k.defense));
  assert.deepEqual(GB.CONFIG.card.kinds.map(k => k.points), [825, 1650, 2000, 2000, 1650, 1500, 950, 825]);   // the same numbers as the points engine catalog
  const gold = GB.CONFIG.coin.kinds.find(k => k.rare).points;
  assert.ok(GB.CONFIG.card.kinds.every(k => k.points > gold), 'every card pays more than a gold coin');
});

test('cards are labelled common, uncommon and rare, in step with how often they drop', () => {
  const kinds = GB.CONFIG.card.kinds;
  assert.deepEqual(kinds.map(k => [k.id, k.rarityLabel, k.points]), [['bahbreh', 'Common', 825], ['armoured', 'Uncommon', 1650], ['laine', 'Rare', 2000],
    ['hero-giddy', 'Rare', 2000], ['hero-buster', 'Uncommon', 1650], ['hero-rex', 'Uncommon', 1500], ['hero-grampa', 'Common', 950], ['hero-tokin-junior', 'Common', 825]]);
  const weight = { common: 5, uncommon: 2, rare: 1 };   // every card of a rarity drops as often as the others of that rarity (5 : 2 : 1)
  kinds.forEach(k => assert.equal(k.weight, weight[k.rarity], k.id));
});

test('rarity styles: every card kind has a style, and the rarer the card the bigger, longer and fancier its reveal', () => {
  const st = GB.CONFIG.card.rarity, order = ['common', 'uncommon', 'rare'];
  GB.CONFIG.card.kinds.forEach(k => assert.ok(st[k.rarity], `${k.id} has a style`));
  for (let i = 1; i < order.length; i++) {
    const lo = st[order[i - 1]], hi = st[order[i]];
    ['scale', 'hold', 'tagSize', 'sparkles', 'confetti'].forEach(key => assert.ok(hi[key] >= lo[key], `${order[i]} ${key}`));
  }
  assert.equal(st.rare.aura, 'rainbow');
  assert.ok(st.rare.confetti > 0 && st.common.confetti === 0);
});

test('card points slam: common is silver (the rarity word colour), and the rarer the card the bigger the number, the longer it falls and the harder it shakes', () => {
  const r = GB.CONFIG.card.rarity;
  assert.equal(r.common.pts, '#d9dce6');
  assert.ok(r.common.slam.size < r.uncommon.slam.size && r.uncommon.slam.size < r.rare.slam.size);
  assert.ok(r.common.slam.from < r.uncommon.slam.from && r.uncommon.slam.from < r.rare.slam.from);
  assert.ok(r.common.slam.shake === 0 && r.uncommon.slam.shake > 0 && r.rare.slam.shake > r.uncommon.slam.shake);
});
