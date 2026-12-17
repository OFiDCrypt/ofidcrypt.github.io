/**
 * Node entry point: loads the Phaser-free simulation so a server can replay rounds.
 *
 *   const GB = require('./src/sim/node.js');
 *   const level = GB.levels.level1;
 *   const check = GB.Replay.verify(level, event.data.replay, event.data);
 */
'use strict';

const path = require('path');

globalThis.GBlinko = globalThis.GBlinko || {};

[
  'config.js',
  'levels/level1.js',
  'core/validate.js',
  'sim/util.js',
  'sim/rng.js',
  'sim/stepper.js',
  'sim/ball.js',
  'sim/coin.js',
  'sim/card.js',
  'sim/collectibles.js',
  'sim/hero.js',
  'sim/ground.js',
  'sim/platform.js',
  'sim/spinningBar.js',
  'sim/spikeHazard.js',
  'sim/chest.js',
  'sim/streak.js',
  'sim/sheep.js',
  'sim/bahteh.js',
  'sim/ballCollisions.js',
  'sim/rewards.js',
  'sim/scoring.js',
  'sim/difficulty.js',
  'sim/world.js',
  'sim/replay.js',
].forEach(file => require(path.join(__dirname, '..', file)));

module.exports = globalThis.GBlinko;
