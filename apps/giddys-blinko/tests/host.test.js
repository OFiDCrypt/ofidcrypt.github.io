'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { GB } = require('./helpers');

// The host bridge does not need Phaser until mount() is called.
['themes/default.js', 'core/storage.js', 'core/frameBridge.js', 'core/pulse.js', 'host.js'].forEach(f => require(path.join('..', 'src', f)));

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

// ---- iframe plug-in bridge ----
// A stand-in window whose parent records what the game posts and can send messages back.
function framePair() {
  const posted = [], listeners = [];
  const parent = { postMessage: m => posted.push(m) };
  // The host is Trip Sheet's site (an allowed origin, GB.CONFIG.frameHosts); the browser names it in location.ancestorOrigins.
  const win = { parent, location: { ancestorOrigins: ['https://trip-sheet.com'] }, addEventListener: (t, f) => listeners.push(f), removeEventListener: (t, f) => listeners.splice(listeners.indexOf(f), 1) };
  const deliver = (data, source = parent, origin = 'https://trip-sheet.com') => listeners.slice().forEach(f => f({ data, source, origin }));
  return { win, parent, posted, deliver, listeners };
}

test('the address says who is playing: ?id=..&name=..', () => {
  assert.deepEqual(GB.FrameBridge.profileFromUrl('?embed&id=u1&name=Ann'), { id: 'u1', name: 'Ann' });
  assert.equal(GB.FrameBridge.profileFromUrl('?embed'), null);
});

test('outside a frame the bridge does nothing', () => {
  const top = { addEventListener() {} }; top.parent = top;
  assert.equal(GB.FrameBridge.connect(top, () => {}), null);
});

test('the leaderboard goes to the parent page and its answer comes back; a stranger is ignored', async () => {
  const f = framePair();
  let caps = null;
  const bridge = GB.FrameBridge.connect(f.win, c => { caps = c; });
  const rows = bridge.leaderboard({ metric: 'points', period: 'all' });
  const req = f.posted[0];
  assert.equal(req.source, 'giddys-blinko');
  assert.equal(req.type, 'leaderboard_request');
  assert.deepEqual(req.query, { metric: 'points', period: 'all' });
  f.deliver({ target: 'giddys-blinko', type: 'leaderboard_rows', id: req.id, rows: [{ rank: 9 }] }, {});   // not the parent: ignored
  f.deliver({ target: 'giddys-blinko', type: 'leaderboard_rows', id: req.id, rows: [{ rank: 1, name: 'Ann', value: 5 }] });
  assert.deepEqual(await rows, [{ rank: 1, name: 'Ann', value: 5 }]);
  f.deliver({ target: 'giddys-blinko', type: 'capabilities', leaderboard: true });
  assert.equal(caps.leaderboard, true);
  bridge.detach();
  assert.equal(f.listeners.length, 0);
});

test('the message shapes a host page relies on are stable', () => {
  const f = framePair();
  const bridge = GB.FrameBridge.connect(f.win, () => {});
  bridge.send('ready');
  bridge.send('event', { event: { type: 'ball_caught' } });
  bridge.send('action', { name: 'profile' });
  assert.deepEqual(f.posted, [
    { source: 'giddys-blinko', type: 'ready' },
    { source: 'giddys-blinko', type: 'event', event: { type: 'ball_caught' } },
    { source: 'giddys-blinko', type: 'action', name: 'profile' },
  ]);
  bridge.detach();
});

test('phoneOnlyCards: cards this device has that the signed-in account lacks, in collection order; none for a guest', () => {
  const store = { getCards: () => ({ laine: 1, bahbreh: 3, armoured: 1, 'hero-tokin-junior': 1 }) };
  const guest = make({ storage: store });
  assert.deepEqual(guest.phoneOnlyCards(), [], 'a guest has no account to compare');
  const signed = make({ storage: store, profile: { id: 'p1', cards: { bahbreh: 1, 'hero-tokin-junior': 2 } } });
  assert.deepEqual(signed.phoneOnlyCards(), ['armoured', 'laine']);
  assert.deepEqual(make({ storage: store, profile: { id: 'p1', cards: { bahbreh: 1, armoured: 1, laine: 1, 'hero-tokin-junior': 1 } } }).phoneOnlyCards(), []);
});

test('the store apps leave the Solana row out, except for a tester whose wallet features are on (Dec 25)', () => {
  const b = make({ hideSolana: true });
  if (!b.pulse) return;
  assert.equal(b.pulse.skipSolana, true);
  b.setProfile({ id: 'p', canWallet: true });
  assert.equal(b.pulse.skipSolana, false, 'a tester sees Solana');
  b.setProfile({ id: 'p', canWallet: false });
  assert.equal(b.pulse.skipSolana, true);
  const web = make({});
  web.setProfile({ id: 'p', canWallet: false });
  assert.equal(web.pulse ? web.pulse.skipSolana : false, false, 'the web always shows it');
});

test('a wallet card (an Original) counts only what the account holds now, never this device\'s older count', () => {
  const store = { getCards: () => ({ 'golden-giddy': 3, bahbreh: 2 }) };
  assert.deepEqual(make({ storage: store, profile: { id: 'p1', cards: { bahbreh: 1 } } }).getCards(), { bahbreh: 2 }, 'all copies sent back: it leaves the collection');
  assert.deepEqual(make({ storage: store, profile: { id: 'p1', cards: { 'golden-giddy': 1 } } }).getCards(), { 'golden-giddy': 1, bahbreh: 2 }, 'one copy still held');
  assert.deepEqual(make({ storage: store }).getCards(), { 'golden-giddy': 3, bahbreh: 2 }, 'a guest keeps the device count');
  assert.ok(!make({ storage: store, profile: { id: 'p1', cards: {} } }).phoneOnlyCards().includes('golden-giddy'), 'never offered as a phone-only card');
});
