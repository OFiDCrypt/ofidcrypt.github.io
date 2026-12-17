'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
const { recordEvents } = require('./helpers.js');

const dt = GB.CONFIG.step;
const bahteh = GB.CONFIG.sheep.kinds.find(k => k.id === 'bahteh');
const level = () => JSON.parse(JSON.stringify(GB.levels.level1));

test('sheep kinds are classified: Bahbreh and Armoured are walkers, the Bahteh is a hopper and is never drawn from the random mix', () => {
  const cats = Object.fromEntries(GB.CONFIG.sheep.kinds.map(k => [k.id, k.category]));
  assert.deepEqual(cats, { sheep: 'walker', iron: 'walker', bahteh: 'hopper' });
  const { world } = recordEvents(level());
  world.reset(3);
  const chest = world.chests[0];
  for (let i = 0; i < 40; i++) assert.notEqual(world.spawnSheep(chest).kind.id, 'bahteh');
});

function bahtehRun(seed, seconds, prepare) {
  const lv = level();
  const { world, events } = recordEvents(lv);
  world.reset(seed);
  world.chests.length = 0;   // keep the platforms clear so the hops are easy to see
  const spare = lv.spareChests[0];
  const b = world.spawnSheep(new GB.Chest(99, world.platforms[spare.platform], spare));
  if (prepare) prepare(world, b);
  const trail = [], platforms = new Set();
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    world.sheep.forEach(s => s.update(dt, world.rng, world));
    world.sheep.forEach(s => { if (s.event) { events.push({ type: s.event, id: s.id }); s.event = null; } });
    trail.push([Math.round(b.x), Math.round(b.y), b.state]);
    platforms.add(world.platforms.indexOf(b.platform));
  }
  return { world, b, events, trail, platforms };
}

test('a Bahteh glides along its platform, vibrates, then hops to another platform or straight up and down: no wings, a replay is identical', () => {
  const a = bahtehRun(11, 120), again = bahtehRun(11, 120);
  assert.deepEqual(a.trail, again.trail, 'same seed, same hops');
  assert.ok(a.b instanceof GB.Bahteh);
  assert.ok(a.platforms.size >= 2, 'it visited more than one platform');
  const states = new Set(a.trail.map(t => t[2]));
  ['glide', 'shake', 'hop'].forEach(st => assert.ok(states.has(st), st));
  const shakes = a.events.filter(e => e.type === 'sheep_shaking').length, hops = a.events.filter(e => e.type === 'sheep_hopped').length;
  assert.ok(shakes >= 5 && Math.abs(shakes - hops) <= 1, 'every hop is preceded by a vibration');
  const { layout } = GB.CONFIG;
  assert.ok(Math.min(...a.trail.map(t => t[1])) > layout.skyHeight, 'never into the sky zone');
  assert.ok(a.trail.every(t => t[0] > 0 && t[0] < GB.CONFIG.width), 'stays on screen');
});

test('a Bahteh hops only to a free platform; when none is free it goes straight up and down', () => {
  const r = bahtehRun(5, 90, (world, b) => {
    world.platforms.forEach(p => { if (p !== b.platform) { const w = new GB.Sheep(world.nextId++, p, p.x, GB.CONFIG.sheep.kinds[0], world.rng); w.update = () => {}; world.sheep.push(w); } });
  });
  assert.equal(r.platforms.size, 1, 'never left its platform');
  const bx = r.trail.map(t => t[0]);
  assert.ok(r.events.filter(e => e.type === 'sheep_hopped').length >= 3, 'it still hops, up and down');
  assert.ok(Math.min(...r.trail.map(t => t[1])) < r.b.platform.top - 60, 'a real jump, not a twitch');
  assert.ok(bx.every(x => x >= r.b.platform.x - r.b.platform.w / 2 && x <= r.b.platform.x + r.b.platform.w / 2));
});

test('the lower spare spot is only a backup: it is used when the home spot is blocked, and its chest releases a Bahteh', () => {
  const lv = level();
  const { world, events } = recordEvents(lv);
  world.reset(5);
  const chest = world.chests[0];
  world.openChest(chest);
  const walker = world.spawnSheep(chest);   // a regular Bahbreh now stands on that platform
  walker.update = () => {};
  for (let i = 0; i < Math.ceil((GB.CONFIG.chest.respawnSeconds + 1) / dt); i++) world.step(dt);
  const back = world.chests.find(c => c.def === lv.spareChests[0]);
  assert.ok(back, 'any walking Bahbreh on the platform sends the chest to the backup spot');
  assert.equal(events.filter(e => e.type === 'chest_respawned').pop().data.spare, true);
  const keep = GB.CONFIG.chest.outcomes.map(o => o.weight);
  GB.CONFIG.chest.outcomes.forEach(o => { o.weight = o.id === 'sheep' ? 1 : 0; });
  try {
    world.openChest(back);
    for (let i = 0; i < 400 && world.chests.includes(back); i++) world.step(dt);
  } finally { GB.CONFIG.chest.outcomes.forEach((o, i) => { o.weight = keep[i]; }); }
  assert.ok(world.sheep.some(s => s instanceof GB.Bahteh), 'a Bahteh flew out');
});

test('the first touch of a Bahteh costs once like a Bahbreh, and a spot on its platform is taken while it is there', () => {
  const lv = level();
  const { world, events } = recordEvents(lv);
  world.reset(5);
  const b = new GB.Bahteh(50, world.platforms[2], 100, 400, bahteh, world.rng);
  b.update = () => {};
  world.sheep.push(b);
  assert.equal(world.spotTaken(lv.spareChests[0]), true, 'a Bahteh on the platform means no chest there');
  world.spawnBall(b.x, b.y - 20, 0, 120, 'test');
  for (let i = 0; i < 200; i++) world.step(dt);
  const hits = events.filter(e => e.type === 'bahbreh_hit');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].data.toWin, 2, 'a Bahteh costs two steps, twice a Bahbreh');
  assert.equal(hits[0].data.lives, -2);
});

test('with hopToChestPlatforms off, a Bahteh never hops onto a platform that has a chest', () => {
  const keep = bahteh.hopToChestPlatforms;
  bahteh.hopToChestPlatforms = false;
  try {
    const lv = level();
    const { world } = recordEvents(lv);
    world.reset(5);   // chests sit on platforms 0 and 1; the Bahteh starts on the chest-free platform 2
    const spare = lv.spareChests[0];
    const b = world.spawnSheep(new GB.Chest(99, world.platforms[spare.platform], spare));
    const seen = new Set();
    for (let i = 0; i < 120 * 90; i++) { b.update(dt, world.rng, world); seen.add(world.platforms.indexOf(b.platform)); }
    assert.deepEqual([...seen], [2]);
  } finally { bahteh.hopToChestPlatforms = keep; }
});
