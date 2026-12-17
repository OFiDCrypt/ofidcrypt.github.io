'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');

test('a streak counts catches close together and shows from the 8th', () => {
  const s = new GB.StreakTracker();
  let n = 0; for (let i = 0; i < 8; i++) n = s.hit(i * 0.5);
  assert.equal(n, 8);
  assert.ok(s.shows(8) && !s.shows(7));
});

test('each ball makes the banner bigger, up to a cap, and a pause restarts the count', () => {
  const s = new GB.StreakTracker();
  const sizes = []; for (let i = 0; i < 40; i++) { const n = s.hit(i * 0.4); if (s.shows(n)) sizes.push(s.scale(n)); }
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] >= sizes[i - 1]);
  assert.ok(sizes[1] > sizes[0], 'grows ball by ball');
  assert.equal(sizes[sizes.length - 1], GB.CONFIG.streak.maxScale);
  assert.equal(s.hit(100), 1, 'a gap longer than gapSeconds starts over');
});

test('a streak pays double on balls from the 8th catch (balls only), and a pause starts over', () => {
  const { recordEvents, emptyLevel } = require('./helpers.js');
  const { world, events } = recordEvents(emptyLevel({ platforms: [] }));
  world.reset(1);
  const catchAt = seconds => { world.tick = Math.round(seconds / GB.CONFIG.step); world.catchBall(world.spawnBall(100, 100, 0, 0, 'test')); };
  for (let i = 0; i < 7; i++) catchAt(i * 0.5);
  assert.equal(world.ballPoints(), 70, 'the first seven pay normally');
  catchAt(3.5);
  catchAt(4.0);
  assert.equal(world.ballPoints(), 70 + 20 + 20, 'from the 8th each ball pays double');
  const last = events.filter(e => e.type === 'ball_caught').pop();
  assert.deepEqual([last.data.streak, last.data.multiplier, last.data.points], [9, 2, 20]);
  catchAt(10);
  assert.equal(events.filter(e => e.type === 'ball_caught').pop().data.multiplier, 1, 'a pause ends the bonus');
  assert.equal(world.points(), world.ballPoints(), 'the total includes it');
});

test('the multiple climbs with the run: 2x from 8, 3x from 12, 4x from 16, 5x from 20', () => {
  const s = new GB.StreakTracker();
  const at = n => s.multiplier(n);
  assert.deepEqual([7, 8, 11, 12, 15, 16, 19, 20, 40].map(at), [1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test('the world keeps the best streak and the balls caught at each multiple, and they add up to the ball points', () => {
  const { emptyLevel } = require('./helpers.js');
  const { World } = GB;
  const world = new World(emptyLevel({ platforms: [] }));
  world.reset(1);
  const catchAt = seconds => { world.tick = Math.round(seconds / GB.CONFIG.step); world.catchBall(world.spawnBall(100, 100, 0, 0, 'test')); };
  for (let i = 0; i < 14; i++) catchAt(i * 0.5);   // a run of 14: 7 plain, 4 at 2x, 2 at 3x... see below
  catchAt(30);   // a pause, then a lone ball
  assert.equal(world.bestStreak, 14);
  assert.deepEqual(world.ballsByMultiplier, { 1: 8, 2: 4, 3: 3 });   // catches 1-7 and the lone one at 1x, 8-11 at 2x, 12-14 at 3x
  const bp = GB.CONFIG.scoring.ballPoints;
  assert.equal(world.ballPoints(), bp * (8 + 4 * 2 + 3 * 3));
  assert.equal(world.summary().bestStreak, 14);
});
