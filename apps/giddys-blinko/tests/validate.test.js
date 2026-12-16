'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { GB } = require('./helpers');
require('../src/themes/default.js');

test('the shipped level and theme are valid', () => {
  assert.deepEqual(GB.validate.level(GB.levels.level1), []);
  assert.deepEqual(GB.validate.theme(GB.themes.default), []);
});

test('level problems are reported', () => {
  const bad = JSON.parse(JSON.stringify(GB.levels.level1));
  bad.platforms[0].w = -5;
  bad.platforms[1].x = 400;
  bad.chests[0].platform = 9;
  bad.bars[0].spin = 'fast';
  const errors = GB.validate.level(bad).join('\n');
  assert.match(errors, /platforms\[0\]/);
  assert.match(errors, /platforms\[1\].*past the screen/);
  assert.match(errors, /chests\[0\]/);
  assert.match(errors, /bars\[0\]/);
});

test('theme problems are reported', () => {
  const bad = JSON.parse(JSON.stringify(GB.themes.default));
  bad.images.ball = '../secret.png';
  bad.images.dragon = 'assets/dragon.png';
  bad.images.coinCadg = 'assets/coin.exe';
  delete bad.colors.ground;
  const errors = GB.validate.theme(bad).join('\n');
  assert.match(errors, /images\.ball/);
  assert.match(errors, /dragon.*not a known slot/);
  assert.match(errors, /images\.coinCadg/);
  assert.match(errors, /colors\.ground/);
});

test('null image slots are allowed (placeholder art)', () => {
  const t = JSON.parse(JSON.stringify(GB.themes.default));
  Object.keys(t.images).forEach(k => { t.images[k] = null; });
  assert.deepEqual(GB.validate.theme(t), []);
});
