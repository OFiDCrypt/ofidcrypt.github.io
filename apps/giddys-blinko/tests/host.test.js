'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { GB } = require('./helpers');

// The host bridge does not need Phaser until mount() is called.
['themes/default.js', 'core/storage.js', 'host.js'].forEach(f => require(path.join('..', 'src', f)));

const make = (options = {}) => new GB.HostBridge(options, GB.levels.level1, GB.themes.default, null);

test('events carry a schema, unique ids, a running sequence and game info', () => {
  const seen = [];
  const bridge = make({ onEvent: e => seen.push(e) });
  bridge.newRound();
  bridge.emit('a', 0, { x: 1 });
  bridge.emit('b', 5);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].schema, 1);
  assert.equal(seen[0].seq, 0);
  assert.equal(seen[1].seq, 1);
  assert.notEqual(seen[0].eventId, seen[1].eventId);
  assert.equal(seen[0].eventId, `${seen[0].roundId}:0`);
  assert.equal(seen[0].game.name, 'giddys-blinko');
  assert.equal(seen[0].game.levelId, 'level1');
  assert.equal(seen[0].game.themeId, 'default');
  assert.deepEqual(seen[1].data, {});
});

test('each round gets a new round id and restarts the sequence', () => {
  const seen = [];
  const bridge = make({ onEvent: e => seen.push(e) });
  bridge.newRound(); bridge.emit('x', 0);
  bridge.newRound(); bridge.emit('x', 0);
  assert.notEqual(seen[0].roundId, seen[1].roundId);
  assert.equal(seen[1].seq, 0);
});

test('nothing is emitted before a round starts', () => {
  const seen = [];
  make({ onEvent: e => seen.push(e) }).emit('x', 0);
  assert.equal(seen.length, 0);
});

test('a fixed seed is used for every round; otherwise seeds are random 32-bit integers', () => {
  assert.equal(make({ seed: 99 }).newRound(), 99);
  const s = make().newRound();
  assert.ok(Number.isInteger(s) && s >= 0 && s <= 4294967295);
});

test('peeking at the seed does not consume it', () => {
  const bridge = make();
  const peeked = bridge.peekSeed();
  assert.equal(bridge.newRound(), peeked);
});

test('a failing listener does not break the game or other listeners', () => {
  const seen = [];
  const bridge = make({ onEvent: () => { throw new Error('host bug'); } });
  bridge.on(e => seen.push(e));
  bridge.newRound();
  const original = console.error; console.error = () => {};
  try { bridge.emit('x', 0); } finally { console.error = original; }
  assert.equal(seen.length, 1);
});

test('on() returns an unsubscribe function', () => {
  const seen = [];
  const bridge = make();
  const off = bridge.on(e => seen.push(e));
  bridge.newRound(); bridge.emit('a', 0);
  off(); bridge.emit('b', 0);
  assert.equal(seen.length, 1);
});

test('custom storage replaces the default', () => {
  const storage = { getBestTime: () => 12.5, setBestTime: () => {} };
  assert.equal(make({ storage }).storage.getBestTime(), 12.5);
  const own = make();
  assert.equal(own.storage, own.local, 'the guest\'s own storage');
  assert.equal(own.storage.account, 'guest');
  assert.equal(make({ profile: { id: 'u7' } }).storage.account, 'u7', 'a signed-in player gets their own');
});

test('mount rejects unknown names and invalid files with a clear message', () => {
  const el = {};
  assert.throws(() => GB.mount(el, { theme: 'nope' }), /unknown theme "nope"/);
  assert.throws(() => GB.mount(el, { level: 'nope' }), /unknown level "nope"/);
  assert.throws(() => GB.mount(el, { theme: { id: '', title: 1, colors: {}, images: {} } }), /invalid theme or level/);
  assert.throws(() => GB.mount(null), /needs an element/);
});

test('the public global exposes the API hosts need', () => {
  assert.equal(typeof globalThis.GiddysBlinko.mount, 'function');
  assert.equal(typeof globalThis.GiddysBlinko.Replay.verify, 'function');
  assert.equal(globalThis.GiddysBlinko.version, GB.VERSION);
});
