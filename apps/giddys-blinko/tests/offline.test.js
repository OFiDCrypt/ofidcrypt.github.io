'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { GB } = require('./helpers');

const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');

test('the offline worker is valid and its saved copy is named after the current build (bump it with GB.BUILD)', () => {
  assert.doesNotThrow(() => new vm.Script(sw));
  const m = sw.match(/const CACHE = '([^']+)'/);
  assert.ok(m, 'CACHE constant');
  GB.CONFIG; // sim build exposes the config
  const cfg = fs.readFileSync(path.join(__dirname, '..', 'src', 'config.js'), 'utf8');
  const build = cfg.match(/GB\.BUILD = (\d+)/)[1];
  assert.equal(m[1], `giddys-blinko-build-${build}`);
});

test('the page registers the worker only on the standalone page over http(s)', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.match(main, /serviceWorker/);
  assert.match(main, /\^https\?:\$/);
  assert.match(main, /register\('sw\.js'\)/);
});
