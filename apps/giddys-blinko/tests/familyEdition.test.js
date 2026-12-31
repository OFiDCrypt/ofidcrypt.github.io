'use strict';
// Dec 31 (Madden: "Apply the suggested fixes between the versions"): the family version tells the points engine so (X-Edition: family),
// and the engine leaves wallets, NFT cards and crypto items out on its side too (points-engine src/editions.js). The website never sends it,
// and the account service (accountsUrl) never gets it. A small fake engine that only records headers; no network, no Phaser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/core/storage.js', 'src/core/linkHash.js', 'src/linkFlow.js', 'src/familyMode.js', 'src/engineHost.js']
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
GB.CONFIG.engine.accountsUrl = '';
const settle = async () => { for (let i = 0; i < 14; i++) await new Promise(r => setImmediate(r)); };

function start(client) {
  const sent = [];
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const me = { profile: { id: 'pl1', name: 'Player1', level: 1, points: 0 }, lifetimePoints: 0, apps: [], unlocked: ['giddy'], unlockedThemes: ['classic/original'], games: { blinko: { rounds: 0, wins: 0, losses: 0, cards: {} } } };
  const fetch = async (url, init) => {
    sent.push({ url, headers: Object.assign({}, init.headers) });
    const route = `${init.method} ${new URL(url).pathname}`;
    if (route === 'POST /v1/players') return reply(200, { playerKey: 'k1', accessToken: 'a1', refreshToken: 'r1', me });
    if (route === 'GET /v1/catalog') return reply(200, { items: [] });
    return reply(200, me);
  };
  const m = {}; const local = { get length() { return Object.keys(m).length; }, key: i => Object.keys(m)[i], getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  const ui = { confirm: async () => true, prompt: async () => true, show: async () => true };
  const host = GB.EngineHost.create({ client, fetch, storage: local, deviceStorage: local, ui, reload: () => {}, setTimeout: () => 0, accountsUrl: '' });
  const g = { setProfile() {}, setUnlocked() {}, setThemes() {}, setCharacterPrices() {} };
  host.attach(g);
  return sent;
}

test('the website and the full app never send X-Edition', async () => {
  GB.Family._reset();
  const sent = start('web'); await settle();
  assert.ok(sent.length > 0);
  assert.ok(sent.every(s => !('X-Edition' in s.headers)));
});

test('the family version sends X-Edition: family on every engine call, beside its usual X-Client', async () => {
  GB.Family._reset(); GB.Family.turnOn();
  const sent = start('android'); await settle();
  assert.ok(sent.length > 0);
  assert.ok(sent.every(s => s.headers['X-Edition'] === 'family' && s.headers['X-Client'] === 'android'));
  GB.Family._reset();
});
