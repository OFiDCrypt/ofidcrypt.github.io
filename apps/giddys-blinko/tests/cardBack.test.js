'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const GB = require('../src/sim/node.js');
require('../src/core/math.js');
require('../src/core/view.js');
require('../src/view/cardBack.js');

test('card back light show: without canvas support it does nothing and still finishes', () => {
  const scene = { textures: { exists: () => false } };
  const show = GB.CardBack.attach(scene, {});
  assert.equal(show.active, false);
  let done = 0;
  show.play({ mode: 'build', onDone: () => done++ });
  show.turn(); show.release();
  assert.equal(done, 1);
});

test('card back layers are the three supplied files', () => {
  assert.deepEqual(Object.keys(GB.CardBack.paths).sort(), ['base', 'holo', 'logo']);
  const fs = require('fs'), path = require('path');
  Object.values(GB.CardBack.paths).forEach(p => assert.ok(fs.existsSync(path.join(__dirname, '..', p)), p));
});
