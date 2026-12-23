'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { GB } = require('./helpers');

['themes/default.js', 'themes/buster.js', 'themes/rex.js', 'themes/giddy.js', 'core/storage.js', 'core/frameBridge.js', 'core/pulse.js', 'host.js'].forEach(f => require(path.join('..', 'src', f)));

const at = (host, search = '') => { globalThis.location = { hostname: host, search }; };
const reset = t => { const old = globalThis.location, list = GB.CONFIG.access.lockedCharacters.slice(); t.after(() => { globalThis.location = old; GB.CONFIG.access.lockedCharacters = list; Object.values(GB.themes).forEach(th => { delete th.locked; delete th.lockedInFile; }); }); };
const setup = (options = {}) => GB.resolveSetup({ themes: ['giddy', 'buster', 'rex'], theme: 'giddy', ...options });
const lockedIds = themes => themes.filter(t => t.locked).map(t => t.id);

test('Buster and Rex start locked for now; the host opens them, or an empty config list does', t => {
  reset(t); at('localhost');
  assert.deepEqual(lockedIds(setup().themes), ['buster', 'rex'], 'Giddy stays free');
  GB.CONFIG.access.lockedCharacters = [];
  assert.deepEqual(lockedIds(setup().themes), []);
  GB.CONFIG.access.lockedCharacters = ['buster', 'rex'];
  assert.deepEqual(lockedIds(setup({ unlocked: ['rex'] }).themes), ['buster']);
});

test('?unlock= in the address is ignored on GiddysBlinko.com and .ca, for one character or all, and works on localhost and test addresses', t => {
  reset(t);
  GB.CONFIG.access.lockedCharacters = ['buster', 'rex'];
  ['giddysblinko.com', 'www.giddysblinko.com', 'giddysblinko.ca', 'GiddysBlinko.CA', 'blinko.giddys.ca'].forEach(host => {
    at(host, '?unlock=all'); assert.deepEqual(lockedIds(setup().themes), ['buster', 'rex'], host);
    at(host, '?unlock=rex'); assert.deepEqual(lockedIds(setup().themes), ['buster', 'rex'], host);
  });
  at('localhost', '?unlock=rex'); assert.deepEqual(lockedIds(setup().themes), ['buster']);
  at('ofidcrypt.github.io', '?unlock=all'); assert.deepEqual(lockedIds(setup().themes), [], 'a test address such as site-beta still works');
  at('giddysblinko.com', ''); assert.deepEqual(lockedIds(setup({ unlocked: ['buster'] }).themes), ['rex'], "the host's own list always counts");
});

test('setUnlocked opens and locks characters while the game is open, and the menu is told', t => {
  reset(t); at('giddysblinko.com');
  GB.CONFIG.access.lockedCharacters = ['buster', 'rex'];
  const { themes, theme, level } = setup();
  const bridge = new GB.HostBridge({}, level, theme, null);
  bridge.themes = themes;
  let told = 0; bridge.onCharactersChanged = () => told++;
  bridge.setUnlocked(['buster']);
  assert.deepEqual(lockedIds(themes), ['rex']); assert.equal(told, 1);
  bridge.setUnlocked('all');
  assert.deepEqual(lockedIds(themes), []);
  bridge.setUnlocked([]);
  assert.deepEqual(lockedIds(themes), ['buster', 'rex'], 'taken away again');
});

test('a tap on a locked character is reported as unlock-character, and a host that answers true keeps the game quiet', t => {
  reset(t);
  const seen = [];
  const bridge = new GB.HostBridge({ onAction: (n, d) => { seen.push([n, d]); return true; } }, GB.levels.level1, GB.themes.default, null);
  assert.equal(bridge.action('unlock-character', { id: 'rex' }), true);
  assert.deepEqual(seen, [['unlock-character', { id: 'rex' }]]);
  assert.equal(new GB.HostBridge({}, GB.levels.level1, GB.themes.default, null).action('unlock-character', { id: 'rex' }), false);
});

test('a round the host issues uses its seed and id once; any other round is practice', () => {
  const bridge = new GB.HostBridge({ seed: 5 }, GB.levels.level1, GB.themes.default, null);
  bridge.setNextRound({ roundId: 'srv-1', seed: 777 });
  assert.equal(bridge.peekSeed(), 777, 'the scenery behind the menu already uses it');
  const seed = bridge.newRound();
  assert.equal(seed, 777); assert.equal(bridge.roundId, 'srv-1'); assert.equal(bridge.practice, false);
  const again = bridge.newRound();
  assert.equal(bridge.practice, true, 'used once'); assert.notEqual(bridge.roundId, 'srv-1'); assert.equal(again, 5);
  bridge.setNextRound({ roundId: '', seed: 1 }); bridge.newRound();
  assert.equal(bridge.practice, true, 'a malformed round is ignored');
});

test('the mount option nextRound is asked at START, and the iframe messages unlocked and round reach the game', () => {
  const b = new GB.HostBridge({ nextRound: () => ({ roundId: 'r9', seed: 42 }) }, GB.levels.level1, GB.themes.default, null);
  assert.equal(b.newRound(), 42); assert.equal(b.practice, false);
  const got = [];
  const listeners = [];
  const parent = { postMessage() {} };
  const win = { parent, location: { ancestorOrigins: ['https://trip-sheet.com'] }, addEventListener: (n, f) => listeners.push(f), removeEventListener() {} };
  GB.FrameBridge.connect(win, () => {}, () => {}, { unlocked: ids => got.push(['unlocked', ids]), round: r => got.push(['round', r]) });
  listeners[0]({ origin: 'https://trip-sheet.com', source: parent, data: { target: 'giddys-blinko', type: 'unlocked', unlocked: ['rex'] } });
  listeners[0]({ origin: 'https://trip-sheet.com', source: parent, data: { target: 'giddys-blinko', type: 'round', roundId: 'a', seed: 3 } });
  listeners[0]({ origin: 'https://trip-sheet.com', source: {}, data: { target: 'giddys-blinko', type: 'unlocked', unlocked: ['rex'] } });
  assert.deepEqual(got, [['unlocked', ['rex']], ['round', { roundId: 'a', seed: 3 }]], 'only the parent page is believed');
});
