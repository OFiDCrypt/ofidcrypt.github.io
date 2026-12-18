'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { install } = require('./phaserMock');

install();
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
[...html.matchAll(/<script src="(src\/[^"]+)"/g)].map(m => m[1]).filter(f => f !== 'src/main.js')
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;

// A tiny in-memory localStorage so the storage tests can see what was written.
function withStorage(fn) {
  const data = {};
  globalThis.localStorage = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } };
  try { fn(data); } finally { delete globalThis.localStorage; }
}

test('each account on one device keeps its own cards, times and settings', () => {
  withStorage(() => {
    const a = GB.Storage.create({ account: 'ann' }), b = GB.Storage.create({ account: 'bob' }), g = GB.Storage.create();
    a.addCard('bahbreh'); a.setBestTime(12.5);
    assert.deepEqual(a.getCards(), { bahbreh: 1 });
    assert.deepEqual(b.getCards(), {});
    assert.equal(b.getBestTime(), 0);
    assert.equal(g.getBestTime(), 0, 'the guest does not see a signed-in account');
    g.setBestTime(30);
    assert.equal(g.getBestTime(), 30);
    assert.equal(a.getBestTime(), 12.5);
  });
});

test('local first: a save that cannot reach the host waits in the outbox, then syncs', async () => {
  await withStorage.call(null, () => {});
  const data = {};
  globalThis.localStorage = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: k => { delete data[k]; } };
  try {
    let online = false; const sent = [];
    const platform = {
      use: () => Promise.resolve({ doc: p => ({ set: v => (online ? (sent.push([p, v.value]), Promise.resolve()) : Promise.reject(new Error('offline'))) }) }),
      refused: () => false,
    };
    const s = GB.Storage.create({ account: 'ann', platform });
    s.setBestTime(9.5);
    assert.equal(s.getBestTime(), 9.5, 'saved on the device straight away');
    await new Promise(r => setImmediate(r));
    assert.equal(s.pending(), 1, 'waiting to sync');
    online = true;
    await s.flush();
    assert.equal(s.pending(), 0);
    assert.deepEqual(sent, [['data/users/ann/game/bestTime', 9.5]]);
  } finally { delete globalThis.localStorage; }
});

test('a view-only host refusal is not retried forever', async () => {
  const platform = { use: () => Promise.resolve({ doc: () => ({ set: () => Promise.reject({ code: 'permission-denied' }) }) }), refused: e => e.code === 'permission-denied' };
  const s = GB.Storage.create({ account: 'ann', platform });
  s.setBestTime(5);
  await new Promise(r => setImmediate(r));
  assert.equal(s.pending(), 0);
});

test('the local platform adapter gives user, db and downloads', async () => {
  withStorage(() => {});
  const p = GB.HostPlatform.local({ userId: 'u1' });
  assert.equal(await (await p.use('user')).id(), 'u1');
  assert.equal(await p.use('nope'), null);
  const db = await p.use('db');
  await db.doc('x/y').set({ a: 1 });
  assert.deepEqual(await db.doc('x/y').get(), { a: 1 });
  await db.doc('x/y').delete();
  assert.equal(await db.doc('x/y').get(), null);
});

test('motion switch: off by setting, on by default', () => {
  assert.equal(GB.Motion.enabled({ motionEffects: true }), true);
  assert.equal(GB.Motion.enabled({ motionEffects: false }), false);
  const scene = { tweens: { timeScale: 1 } };
  GB.Motion.apply(scene, { motionEffects: false });
  assert.ok(scene.tweens.timeScale > 1);
  GB.Motion.apply(scene, { motionEffects: true });
  assert.equal(scene.tweens.timeScale, 1);
});

test('splash plan: Liquidity UX Games first, then sponsors; can be switched off', () => {
  const cfg = GB.CONFIG.splash;
  assert.equal(cfg.brand.word, 'LIQUIDITY');
  assert.equal(cfg.brand.sub, 'UX GAMES');
  assert.deepEqual(GB.Splash.plan({}, cfg).map(s => s.type), ['brand']);
  const withSponsors = GB.Splash.plan({ sponsors: [{ name: 'Acme' }, { image: 'a.png' }, {}] }, cfg);
  assert.deepEqual(withSponsors.map(s => s.type), ['brand', 'sponsor', 'sponsor']);
  assert.deepEqual(GB.Splash.plan({ splash: false }, cfg), []);
  let done = false;
  GB.Splash.play(null, withSponsors, () => { done = true; });
  assert.equal(done, true, 'outside a browser it just finishes');
});

test('the win / loss record counts wins, losses and the best streak per account, past the last-50 results', () => {
  withStorage(() => {
    const a = GB.Storage.create({ account: 'ann' }), g = GB.Storage.create();
    assert.deepEqual(a.getRecord(), { wins: 0, losses: 0, bestStreak: 0 });
    for (let i = 0; i < 60; i++) a.addRecord({ won: i % 3 === 0, bestStreak: i === 7 ? 14 : 3 });
    assert.deepEqual(a.getRecord(), { wins: 20, losses: 40, bestStreak: 14 }, 'all 60 rounds count, not just the last 50');
    assert.deepEqual(g.getRecord(), { wins: 0, losses: 0, bestStreak: 0 }, 'another account is separate');
  });
});

test('the win percentage waits for a few rounds, then rounds to a whole number', () => {
  assert.deepEqual(GB.recordSummary({ wins: 0, losses: 1 }, 5), { wins: 0, losses: 1, played: 1, percent: null });
  assert.equal(GB.recordSummary({ wins: 3, losses: 2 }, 5).percent, 60);
  assert.equal(GB.recordSummary({ wins: 2, losses: 4 }, 5).percent, 33, 'rounded');
  assert.equal(GB.recordSummary(null, 5).played, 0);
});

test('each character keeps its own wins, losses, best score and fastest win, apart from the all-time records and per account', () => {
  withStorage(() => {
    const a = GB.Storage.create({ account: 'ann' }), g = GB.Storage.create();
    assert.deepEqual(a.getChar('rex'), { wins: 0, losses: 0, bestScore: 0, bestTime: 0 });
    a.addCharRound({ themeId: 'rex', won: true, points: 1800, elapsed: 62.5 });
    a.addCharRound({ themeId: 'rex', won: true, points: 2500, elapsed: 55.1 });
    a.addCharRound({ themeId: 'rex', won: true, points: 900, elapsed: 70 });
    a.addCharRound({ themeId: 'rex', won: false, points: 3100, elapsed: 20 });   // a loss counts for the score, never for the time
    a.addCharRound({ themeId: 'giddy', won: false, points: 100, elapsed: 9 });
    assert.deepEqual(a.getChar('rex'), { wins: 3, losses: 1, bestScore: 3100, bestTime: 55.1 });
    assert.deepEqual(a.getChar('giddy'), { wins: 0, losses: 1, bestScore: 100, bestTime: 0 });
    assert.deepEqual(g.getChar('rex'), { wins: 0, losses: 0, bestScore: 0, bestTime: 0 }, 'another account is separate');
    assert.deepEqual(a.getRecord(), { wins: 0, losses: 0, bestStreak: 0 }, 'the all-time record is untouched');
  });
});

test('the lifetime record adds up every ball caught and every coin collected, per account', () => {
  withStorage(() => {
    const a = GB.Storage.create({ account: 'ann' }), g = GB.Storage.create();
    assert.deepEqual(a.getLifetime(), { balls: 0, coins: {} });
    a.addLifetime({ balls: 30, coins: { CADG: 1, GIDDY: 4 } });
    a.addLifetime({ balls: 12, coins: { GIDDY: 2 } });
    assert.deepEqual(a.getLifetime(), { balls: 42, coins: { CADG: 1, GIDDY: 6 } });
    assert.deepEqual(g.getLifetime(), { balls: 0, coins: {} }, 'another account is separate');
  });
});
