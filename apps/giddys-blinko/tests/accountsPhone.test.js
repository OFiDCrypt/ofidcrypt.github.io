'use strict';
// Build 89 (Tokin, Dec 24: "Start all five now"): delete account clears this phone too, a guest's CLEAR THIS PHONE, the #signin= reader,
// the optional "Save your progress" (email sign-in on) and Guest until a name is picked. A small fake engine; no network, no Phaser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/core/storage.js', 'src/core/linkHash.js', 'src/linkFlow.js', 'src/familyMode.js', 'src/engineHost.js']
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
GB.CONFIG.engine.accountsUrl = '';   // the shipped address is checked in engineHost.test.js; here each test says whether the account service is there
const settle = async () => { for (let i = 0; i < 14; i++) await new Promise(r => setImmediate(r)); };
const ACCOUNTS = 'https://accounts.example';

/** A small engine: players with keys, sessions, the Guest flag, link codes that sign in, deletes, and the 410 a deleted account gets. */
function fakeEngine() {
  const E = { calls: [], players: {}, sessions: {}, n: 0, deleted: new Set() };
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const err = (status, code) => reply(status, { error: { code, message: code } });
  const meOf = p => ({ profile: { id: p.id, name: p.name, guest: !p.named && !p.onLeaderboards && !(p.apps || []).some(a => a.provider === 'account'), level: 1, points: p.points, onLeaderboards: !!p.onLeaderboards, nameChosen: p.nameChosen },
    lifetimePoints: p.points, apps: p.apps, unlocked: ['giddy'], unlockedThemes: ['classic/original'], games: { blinko: { rounds: 0, wins: 0, losses: 0, cards: p.cards } } });
  const session = p => { const a = 'acc' + (++E.n), r = 'ref' + E.n; E.sessions[a] = { p, kind: 'access' }; E.sessions[r] = { p, kind: 'refresh' }; return { accessToken: a, refreshToken: r }; };
  const newPlayer = () => { const id = 'pl' + (++E.n); return (E.players[id] = { id, name: 'Player' + (1000 + E.n), points: 0, cards: {}, apps: [{ provider: 'key', app: 'blinko' }], key: 'key' + E.n }); };
  E.newPlayer = newPlayer;
  E.fetch = async (url, init) => {
    const u = new URL(url), route = `${init.method} ${u.pathname}`, h = init.headers || {}, body = init.body ? JSON.parse(init.body) : {};
    E.calls.push({ route, body });
    if (route === 'POST /v1/players') { const p = newPlayer(); return reply(200, Object.assign({ playerKey: p.key }, session(p), { me: meOf(p) })); }
    if (route === 'POST /v1/auth/player-key') {
      if (E.deleted.has(body.playerKey)) return err(410, 'account_deleted');
      const p = Object.values(E.players).find(x => x.key === body.playerKey); return p ? reply(200, Object.assign(session(p), { me: meOf(p) })) : err(401, 'bad_player_key');
    }
    if (route === 'POST /v1/auth/refresh') { const s = E.sessions[body.refreshToken]; return s ? reply(200, Object.assign(session(s.p), { me: meOf(s.p) })) : err(401, 'bad_refresh_token'); }
    if (route === 'POST /v1/link/redeem') { if (body.code !== 'AB12CD') return err(404, 'bad_code'); const q = newPlayer(); q.points = 4200; q.named = true; q.name = 'Tokin'; return reply(200, Object.assign({ playerKey: q.key }, session(q), { me: meOf(q) })); }
    if (route === 'GET /v1/catalog') return reply(200, { items: [] });
    if (route === 'POST /v1/rounds') return reply(200, { tickets: [] });
    const s = h.Authorization ? E.sessions[h.Authorization.slice(7)] : null, p = s && s.kind === 'access' ? s.p : null;
    if (!p) return err(401, 'not_signed_in');
    if (route === 'GET /v1/me') return reply(200, meOf(p));
    if (route === 'DELETE /v1/me') { E.deleted.add(p.key); delete E.players[p.id]; return reply(200, { ok: true }); }
    if (route === 'PATCH /v1/me') { if (body.name) { p.name = body.name; p.named = true; } if ('onLeaderboards' in body) p.onLeaderboards = body.onLeaderboards; return reply(200, meOf(p)); }
    return err(404, 'no_route');
  };
  return E;
}

/** localStorage with key()/length, as the wipe walks it. */
function fakeLocal(seed) {
  const m = Object.assign({}, seed);
  return { get length() { return Object.keys(m).length; }, key: i => Object.keys(m)[i], getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, raw: m };
}
function fakeUi(answers) { const shown = []; const next = () => (answers && answers.length ? answers.shift() : true);
  return { shown, confirm: async s => { shown.push(s); return next(); }, prompt: async s => { shown.push(s); return next(); }, show: async s => { shown.push(s); return true; } }; }
function fakeGame() { const g = { profile: undefined }; g.setProfile = p => { g.profile = p; }; g.setUnlocked = () => {}; g.setThemes = () => {}; g.setCharacterPrices = () => {}; return g; }

function make(o = {}) {
  const E = o.E || fakeEngine(), game = fakeGame(), ui = o.ui || fakeUi(o.answers || []), store = o.store || fakeLocal(), device = o.device || fakeLocal(), reloads = [];
  const host = GB.EngineHost.create(Object.assign({ nicknameFirst: o.nicknameFirst === true, fetch: E.fetch, storage: store, deviceStorage: device, ui, reload: () => reloads.push(1), setTimeout: () => 0, accountsUrl: o.accountsUrl === undefined ? '' : o.accountsUrl }, o.opts));
  host.attach(game);
  return { E, game, ui, store, device, host, api: host.api, reloads };
}

const GAME_DATA = { bd_best: '41', gb_cards: '{"bahbreh":2}', gb_cards_unseen: '{}', gb_results: '[]', gb_record: '{}', gb_chars: '{}', gb_lifetime: '{}', gb_outbox: '[]',
  'gb_cards~pl7': '{"laine":1}', 'bd_best~pl7': '33', 'gb-db:data/users/pl7/game/cards': '{}', gb_settings: '{"sound":false}', 'gb_settings~pl7': '{"lite":true}', 'gb-swipe-hint': '1' };

test('clearing this phone takes every game record (guest and each account, waiting saves, local copies) and keeps settings and hints', () => {
  const ls = fakeLocal(GAME_DATA);
  assert.equal(GB.Storage.clearDevice(ls), 11);
  assert.deepEqual(Object.keys(ls.raw).sort(), ['gb-swipe-hint', 'gb_settings', 'gb_settings~pl7']);
});

test('delete account: the confirm says this phone is cleared too; then the engine entry and the game records go, settings stay, and the game starts again', async () => {
  const device = fakeLocal(GAME_DATA);
  const { E, ui, host, store, reloads } = make({ device, answers: [true] });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  host.options.onAction('delete-account', {}); await settle();
  const ask = ui.shown.find(s => s.title === 'Delete your account?');
  assert.match(ask.body, /This phone\u2019s points, cards and unlocks are cleared too; your settings stay\./);
  assert.ok(E.calls.some(c => c.route === 'DELETE /v1/me'));
  const st = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.deepEqual([st.playerKey, st.refreshToken, st.outbox.length], [null, null, 0], 'keys and the rounds waiting to send are gone');
  assert.deepEqual(Object.keys(device.raw).sort(), ['gb-swipe-hint', 'gb_settings', 'gb_settings~pl7']);
  assert.equal(reloads.length, 1);
});

test('the engine says the account was deleted elsewhere (410 account_deleted): this phone is cleared the same way', async () => {
  const E = fakeEngine(), p = E.newPlayer(); E.deleted.add(p.key);
  const store = fakeLocal({ 'giddys-blinko.engine.v1': JSON.stringify({ playerKey: p.key, outbox: [{ event: { data: { points: 90 } } }] }) }), device = fakeLocal(GAME_DATA);
  const { reloads } = make({ E, store, device });
  await settle();
  const st = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.deepEqual([st.playerKey, st.outbox.length], [null, 0]);
  assert.ok(!('gb_cards' in device.raw) && 'gb_settings' in device.raw);
  assert.equal(reloads.length, 1);
});

test('a guest\'s CLEAR THIS PHONE: asks first, wipes and starts again; KEEP IT does nothing; an account never clears this way', async () => {
  const device = fakeLocal(GAME_DATA);
  const { host, ui, reloads } = make({ device, answers: [false, true] });
  assert.equal(host.options.clearPhone, true, 'the drawer shows the button');
  host.options.onAction('clear-phone', {}); await settle();
  assert.ok('gb_cards' in device.raw, 'KEEP IT');
  host.options.onAction('clear-phone', {}); await settle();
  assert.match(ui.shown.find(s => s.title === 'Clear this phone?').body, /Your settings stay\./);
  assert.ok(!('gb_cards' in device.raw) && 'gb_settings' in device.raw);
  assert.equal(reloads.length, 1);
  const signed = make({ device: fakeLocal(GAME_DATA) });
  signed.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  signed.host.options.onAction('clear-phone', {}); await settle();
  assert.ok('gb_cards' in signed.device.raw, 'a signed-in player deletes the account instead');
});

test('Guest until a name is picked: the made-up name never shows; PICK A PLAYER NAME saves the name, then asks about the leaderboards on its own', async () => {
  const ui = fakeUi(['Rocket Kid', true]);
  const { game, host, E } = make({ ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(game.profile.name, 'Guest');
  assert.equal(game.profile.guest, true);
  host.options.onAction('pick-name', {}); await settle();
  const ask = ui.shown.find(s => s.title === 'Pick a nickname');
  assert.equal(ask.value, '', 'the made-up name is never offered');
  assert.equal(ask.cancel, 'LATER');
  const patches = E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body);
  assert.deepEqual(patches[0], { name: 'Rocket Kid' }, 'the name is saved first, without the leaderboards');
  const boards = ui.shown.find(s => s.title === 'Show you on the leaderboards?');
  assert.deepEqual([boards.ok, boards.cancel], ['YES, SHOW ME', 'NOT NOW']);
  assert.deepEqual(patches[1], { onLeaderboards: true }, 'the leaderboards only on a yes');
  assert.equal(game.profile.name, 'Rocket Kid');
  assert.equal(game.profile.guest, false);
});

test('Nickname first: a new account on this phone is asked for a nickname once; NOT NOW to the leaderboards leaves them off', async () => {
  const ui = fakeUi(['Rocket Kid', false]);
  const { game, host, E, store } = make({ ui, nicknameFirst: true });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(ui.shown.filter(s => s.title === 'Pick a nickname').length, 1, 'asked by itself');
  assert.deepEqual(E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body), [{ name: 'Rocket Kid' }]);
  assert.equal(game.profile.name, 'Rocket Kid');
  assert.equal(JSON.parse(store.raw['giddys-blinko.engine.v1']).nameAsked, true);
  await host.api.refreshMe(); await settle();
  assert.equal(ui.shown.filter(s => s.title === 'Pick a nickname').length, 1, 'once on this phone');
});

test('A signed-in or linked account still on its made-up name shows "No name yet" and PICK A PLAYER NAME, never PlayerNNNN', async () => {
  const { game, host, E } = make({});
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const p = Object.values(E.players)[0]; p.named = true; p.nameChosen = false; p.name = 'Player8368';
  await host.api.refreshMe(); await settle();
  assert.equal(game.profile.name, 'No name yet');
  assert.equal(game.profile.unnamed, true);
  p.nameChosen = true; p.name = 'Madden';
  await host.api.refreshMe(); await settle();
  assert.equal(game.profile.name, 'Madden');
  assert.equal(game.profile.unnamed, false);
});

test('Save your progress: offered once when there is something to keep, with NOT NOW; stays in the drawer; never once the account has an email', async () => {
  const E = fakeEngine();
  const ui = fakeUi([false]);
  const { game, host, store } = make({ E, ui, accountsUrl: ACCOUNTS });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(game.profile.canSave, true, 'SAVE YOUR PROGRESS in the drawer');
  assert.ok(!ui.shown.some(s => s.title === 'Save your progress'), 'nothing to keep yet: no offer');
  const p = Object.values(E.players)[0]; p.points = 300;
  await host.api.refreshMe(); await settle();
  const offer = ui.shown.filter(s => s.title === 'Save your progress');
  assert.equal(offer.length, 1);
  assert.deepEqual([offer[0].ok, offer[0].cancel], ['SAVE', 'NOT NOW']);
  assert.match(offer[0].body, /optional/i);
  assert.match(offer[0].body, /Kids: ask a parent to use their email\./);
  await host.api.refreshMe(); await settle();
  assert.equal(ui.shown.filter(s => s.title === 'Save your progress').length, 1, 'once on this phone');
  assert.equal(JSON.parse(store.raw['giddys-blinko.engine.v1']).saveOffered, true);
  assert.equal(game.profile.canSave, true, 'NOT NOW keeps it in the drawer');
  p.apps.push({ provider: 'account', app: 'blinko' });
  await host.api.refreshMe(); await settle();
  assert.equal(game.profile.canSave, false, 'an email on the account: nothing to offer');
  const off = make({});
  off.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(off.game.profile.canSave, false, 'no account service: never offered');
});

test('#signin=<code> is read once and taken out of the address; only 6 of A-Z and 0-9 count', () => {
  const calls = [], u = new URL('https://blinko.giddys.ca/?embed#signin=AB12CD&x=1');
  const win = { location: { get hash() { return u.hash; }, get pathname() { return u.pathname; }, get search() { return u.search; } }, history: { state: null, replaceState: (s, t, url) => { calls.push(url); u.hash = new URL(url, u.origin).hash; } } };
  assert.equal(GB.LinkHash.readSignIn(win), 'AB12CD');
  assert.deepEqual(calls, ['/?embed#x=1']);
  assert.equal(GB.LinkHash.readSignIn(win), null);
  const bad = new URL('https://blinko.giddys.ca/#signin=ab12');
  const w2 = { location: { get hash() { return bad.hash; }, pathname: '/', search: '' }, history: { replaceState: (s, t, url) => { bad.hash = new URL(url, bad.origin).hash; } } };
  assert.equal(GB.LinkHash.readSignIn(w2), 'bad');
  assert.equal(bad.hash, '', 'a broken code is taken off too');
});

test('#signin=: a guest signs in to the code\'s account; a Blinko with its own points keeps it; a bad code changes nothing; the switch off ignores it', async () => {
  const guest = make();
  let r = await guest.api.signInFromAddress('AB12CD'); await settle();
  assert.equal(r.ok, true);
  assert.equal(guest.game.profile.name, 'Tokin');
  assert.equal(guest.ui.shown.pop().body, 'Signed in to your Giddy\u2019s points account.');

  const E = fakeEngine(), own = make({ E });
  own.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  Object.values(E.players)[0].points = 500; await own.api.refreshMe();
  r = await own.api.signInFromAddress('AB12CD'); await settle();
  assert.equal(r.reason, 'has_progress');
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/link/redeem'), 'never redeemed on top of its own points');
  assert.match(own.ui.shown.pop().body, /already has its own points, so it stays on its account/);

  const fresh = make();
  r = await fresh.api.signInFromAddress('ZZ99ZZ'); await settle();
  assert.equal(r.ok, false);
  assert.equal(fresh.ui.shown.pop().body, 'That sign-in link has expired. Open Blinko from Trip Sheet again.');
  assert.equal(fresh.game.profile, undefined, 'nothing changed');
  assert.equal(((await fresh.api.signInFromAddress('bad')) || {}).reason, 'bad_code');

  GB.CONFIG.links.signInHash = false;
  try { const offd = make(); assert.equal(await offd.api.signInFromAddress('AB12CD'), null); }
  finally { GB.CONFIG.links.signInHash = true; }
});

// Dec 29 (Madden: "Start on all four", a tester with both apps): Giddy's Shop's Play Blinko opens Blinko with
// #signin=<code>&from=giddys-shop&acct=<the shop's player id>. The words name the shop; a Blinko already on that account stays quiet and
// leaves the code unused; the "already has its own points" note shows once per account on this phone.
test('#signin= from Giddy\'s Shop: its name in the words, quiet when already on that account, the kept note once', async () => {
  const kept = fakeLocal(), was = globalThis.localStorage;
  globalThis.localStorage = kept;
  try {
    const fresh = make();
    let r = await fresh.api.signInFromAddress('ZZ99ZZ', { from: 'giddys-shop', acct: 'plX' }); await settle();
    assert.equal(r.ok, false);
    assert.equal(fresh.ui.shown.pop().body, 'That sign-in link has expired. Open Blinko from Giddy\u2019s Shop again.');

    const E = fakeEngine(), own = make({ E });
    own.host.options.onAction('sign-in', { provider: 'new' }); await settle();
    const id = own.api.me().profile.id, shownBefore = own.ui.shown.length;
    r = await own.api.signInFromAddress('AB12CD', { from: 'giddys-shop', acct: id }); await settle();
    assert.equal(r.reason, 'already');
    assert.equal(own.ui.shown.length, shownBefore, 'nothing said');
    assert.ok(!E.calls.some(c => c.route === 'POST /v1/link/redeem'), 'the code is left unused');

    Object.values(E.players)[0].points = 500; await own.api.refreshMe();
    r = await own.api.signInFromAddress('AB12CD', { from: 'giddys-shop', acct: 'plOther' }); await settle();
    assert.equal(r.reason, 'has_progress');
    assert.equal(own.ui.shown.pop().body, 'This Blinko already has its own points, so it stays on its account. To use your Giddy\u2019s Shop account here, sign out under ACCOUNT AND LINKS first.');
    const n = own.ui.shown.length;
    r = await own.api.signInFromAddress('AB12CD', { from: 'giddys-shop', acct: 'plOther' }); await settle();
    assert.equal(r.reason, 'has_progress');
    assert.equal(own.ui.shown.length, n, 'the note shows once per account on this phone');
  } finally { if (was === undefined) delete globalThis.localStorage; else globalThis.localStorage = was; }
});

test('&from= and &acct= are taken out of the address with the code; broken ones are dropped', () => {
  const u = new URL('https://blinko.giddys.ca/#signin=AB12CD&from=giddys-shop&acct=pl_9x&x=1');
  const win = { location: { get hash() { return u.hash; }, get pathname() { return u.pathname; }, get search() { return u.search; } }, history: { state: null, replaceState: (s, t, url) => { u.hash = new URL(url, u.origin).hash; } } };
  assert.deepEqual(GB.LinkHash.readFrom(win), { from: 'giddys-shop', acct: 'pl_9x' });
  assert.equal(GB.LinkHash.readSignIn(win), 'AB12CD');
  assert.equal(u.hash, '#x=1');
  const b = new URL('https://blinko.giddys.ca/#from=Evil%20App&acct=%3Cx%3E');
  const w2 = { location: { get hash() { return b.hash; }, pathname: '/', search: '' }, history: { replaceState: (s, t, url) => { b.hash = new URL(url, b.origin).hash; } } };
  assert.deepEqual(GB.LinkHash.readFrom(w2), { from: null, acct: null });
  assert.equal(b.hash, '');
});

test('Family version (Madden, Jan 2): nobody types a name; Giddy picks one, ANOTHER NAME picks again, KEEP IT saves it, and it is not changed after', async () => {
  GB.Family._reset(); GB.Family.turnOn();
  try {
    assert.equal(GB.Family.giddyName(0), 'Bouncy Otter');
    assert.ok(GB.Family.NAME_WORDS.first.every(a => GB.Family.NAME_WORDS.second.every(b => `${a} ${b}`.length <= 20)), 'every name fits the engine\u2019s 20 letters');
    const ui = fakeUi(['\u0000alt', true]);
    const { host, E } = make({ ui });
    host.options.onAction('sign-in', { provider: 'new' }); await settle();
    host.options.onAction('pick-name', {}); await settle();
    const asks = ui.shown.filter(s => s.title === 'Giddy picked your name');
    assert.equal(asks.length, 2, 'ANOTHER NAME picked again');
    assert.equal(ui.shown.filter(s => s.text || s.placeholder).length, 0, 'no typing box');
    const patches = E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body);
    assert.equal(patches.length, 1); assert.match(patches[0].name, /^[A-Z][a-z]+ [A-Z][a-z]+$/);
    assert.ok(asks[1].body.includes(patches[0].name), 'the name it saved is the one shown');
    host.options.onAction('change-name', {}); await settle();
    host.options.onAction('leaderboards-toggle', {}); await settle();
    const after = E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body);
    assert.deepEqual(after.slice(1), [{ onLeaderboards: true }], 'no rename; the switch turns on with the name Giddy picked');
  } finally { GB.Family._reset(); }
});
