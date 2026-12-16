'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GB, botRound } = require('./helpers');

const level = GB.levels.level1;

function finishedRound(seed) {
  const world = botRound(level, seed, { dropEvery: 60, maxSeconds: 120 });
  assert.notEqual(world.status, 'playing', 'the bot should finish a round');
  return world.summary();
}

test('a genuine round replays to exactly the same result', () => {
  for (const seed of [1, 7, 99, 12345]) {
    const summary = finishedRound(seed);
    const check = GB.Replay.verify(level, summary.replay, summary);
    assert.deepEqual(check.errors, [], `seed ${seed}`);
    assert.ok(check.ok);
  }
});

test('claiming a better result than the replay gives is caught', () => {
  const summary = finishedRound(7);
  const lie = { ...summary, caught: summary.caught + 3 };
  const check = GB.Replay.verify(level, summary.replay, lie);
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /caught/);
});

test('claiming a faster time (fewer ticks) is caught', () => {
  const summary = finishedRound(99);
  const check = GB.Replay.verify(level, summary.replay, { ...summary, ticks: Math.floor(summary.ticks / 2) });
  assert.equal(check.ok, false);
  assert.match(check.errors.join(' '), /ticks/);
});

test('editing the drop log changes the replay result', () => {
  const summary = finishedRound(12345);
  const edited = { ...summary.replay, drops: summary.replay.drops.map(d => ({ ...d, x: (d.x + 150) % 360 })) };
  const check = GB.Replay.verify(level, edited, summary);
  assert.equal(check.ok, false);
});

test('a malformed log is rejected before any simulation runs', () => {
  const base = finishedRound(1).replay;
  const cases = {
    'bad seed': { ...base, seed: -1 },
    'float seed': { ...base, seed: 1.5 },
    'drops not an array': { ...base, drops: 'x' },
    'out of order': { ...base, drops: [{ tick: 50, x: 10, y: 10 }, { tick: 5, x: 10, y: 10 }] },
    'negative tick': { ...base, drops: [{ tick: -1, x: 10, y: 10 }] },
    'NaN position': { ...base, drops: [{ tick: 1, x: NaN, y: 10 }] },
    'too many drops': { ...base, drops: Array.from({ length: GB.CONFIG.replay.maxDrops + 1 }, () => ({ tick: 1, x: 10, y: 10 })) },
  };
  Object.entries(cases).forEach(([name, replay]) => {
    const check = GB.Replay.verify(level, replay, {});
    assert.equal(check.ok, false, name);
    assert.equal(check.result, null, name);
  });
});

test('a log from another level or game version is rejected', () => {
  const summary = finishedRound(1);
  assert.equal(GB.Replay.verify(level, { ...summary.replay, levelId: 'other' }, summary).ok, false);
  assert.equal(GB.Replay.verify(level, { ...summary.replay, levelVersion: 999 }, summary).ok, false);
  assert.equal(GB.Replay.verify(level, { ...summary.replay, gameVersion: '0.0.1' }, summary).ok, false);
});

test('a replay with no drops cannot win and does not run forever', () => {
  const result = GB.Replay.run(level, { seed: 5, drops: [] });
  assert.equal(result.status, 'playing');
  assert.ok(result.ticks <= GB.CONFIG.replay.maxSeconds / GB.CONFIG.step);
});

test('the replay in a round_ended event is enough to verify it', () => {
  let ended = null;
  const world = new GB.World(level, e => { if (e.type === 'round_ended') ended = e; });
  world.reset(77);
  const rng = new GB.Rng(77);
  for (let i = 0; i < 120 * 120 && world.status === 'playing'; i++) {
    if (i % 60 === 0) world.drop(rng.next() * 360, rng.next() * 150);
    world.step(GB.CONFIG.step);
  }
  assert.ok(ended, 'round ended');
  assert.equal(GB.Replay.verify(level, ended.data.replay, ended.data).ok, true);
});
