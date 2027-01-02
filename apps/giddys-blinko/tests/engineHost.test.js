'use strict';
// The points engine host (src/engineHost.js) against a fake engine in memory: no network, no Phaser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/engineHost.js'].forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
// The game ships with email sign-in on (CONFIG.engine.accountsUrl, Dec 24). The older tests here are about a host without the account service, so
// they run with it taken out; the email tests pass the address themselves.
const SHIPPED_ACCOUNTS_URL = GB.CONFIG.engine.accountsUrl;
GB.CONFIG.engine.accountsUrl = '';
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };

/** A tiny engine: players, sessions, tickets, results, link codes, unlocks, leaderboard. `control` lets a test break things. */
function fakeEngine() {
  const E = { calls: [], players: {}, sessions: {}, tickets: [], codes: {}, n: 0, down: false, results: [], catalog: { items: [{ id: 'trip-sheet/ocean', price: 5000 }, { id: 'rex', price: 15000 }] }, fail: {} };
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const err = (status, code, extra) => reply(status, { error: Object.assign({ code, message: code }, extra || {}) });
  const meOf = p => ({ profile: { id: p.id, name: p.name, avatarUrl: null, level: 2, points: p.points, onLeaderboards: p.onLeaderboards === true }, owned: p.owned, unlocked: p.unlocked, unlockedThemes: p.themes, cardBackTheme: p.cardBack, menuTheme: p.menu,
    apps: p.apps, games: { blinko: { rounds: p.rounds, wins: p.wins, losses: 0, bestTime: 40, bestScore: 999, cards: p.cards } } });
  const session = p => { const a = 'acc' + (++E.n), r = 'ref' + E.n; E.sessions[a] = { p, kind: 'access' }; E.sessions[r] = { p, kind: 'refresh' }; return { accessToken: a, refreshToken: r, expiresIn: 900 }; };
  const newPlayer = name => { const id = 'pl' + (++E.n); return (E.players[id] = { id, name: name || 'Player' + E.n, points: 0, unlocked: ['giddy'], themes: ['classic/original'], cardBack: 'classic/original', menu: null, apps: [{ app: 'blinko' }], rounds: 0, wins: 0, cards: {}, key: 'key' + E.n }); };
  E.fetch = async (url, init) => {
    const u = new URL(url), route = `${init.method} ${u.pathname}`, h = init.headers || {}, body = init.body ? JSON.parse(init.body) : {};
    E.calls.push({ route, url, headers: h, body });
    if (E.down) throw new TypeError('network');
    if (E.fail[route]) return E.fail[route]();
    const auth = h.Authorization ? E.sessions[h.Authorization.slice(7)] : null;
    const need = () => (auth && auth.kind === 'access' ? auth.p : null);
    if (route === 'POST /v1/players') { const p = newPlayer(body.name); return reply(200, Object.assign({ playerId: p.id, playerKey: p.key }, session(p), { me: meOf(p) })); }
    if (route === 'POST /v1/auth/player-key') { const p = Object.values(E.players).find(x => x.key === body.playerKey); return p ? reply(200, Object.assign(session(p), { me: meOf(p) })) : err(401, 'bad_player_key'); }
    if (route === 'POST /v1/auth/refresh') { const s = E.sessions[body.refreshToken]; return s && s.kind === 'refresh' ? reply(200, Object.assign(session(s.p), { me: meOf(s.p) })) : err(401, 'bad_refresh_token'); }
    if (route === 'GET /v1/series') return E.series ? reply(200, { series: E.series }) : err(404, 'no_route');   // the admin panel's card series switch (public)
    if (route === 'GET /v1/leaderboards/blinko') { const rows = [{ rank: 1, name: 'Top', value: 9000, isYou: false }]; const p = need(); return reply(200, { rows, you: p ? { rank: 57, name: p.name, value: p.points } : null }); }
    const p = need();
    if (!p) return err(401, 'not_signed_in');
    if (route === 'GET /v1/me') return reply(200, meOf(p));
    if (route === 'DELETE /v1/me') { delete E.players[p.id]; return reply(200, { ok: true }); }
    if (route === 'PATCH /v1/me') { if (body.cardBackTheme) p.cardBack = body.cardBackTheme; if ('menuTheme' in body) p.menu = body.menuTheme; if ('onLeaderboards' in body) p.onLeaderboards = body.onLeaderboards; if (body.name) { if (/bad/i.test(body.name)) return err(400, 'bad_name'); p.name = body.name; } return reply(200, meOf(p)); }
    if (route === 'POST /v1/link/code') return reply(200, { code: 'ABC234', expiresAt: new Date(Date.now() + 600000).toISOString() });
    if (route === 'POST /v1/link/redeem') { if (body.code !== 'XYZ789') return err(404, 'bad_code'); const q = newPlayer('Linked'); q.points = 8000; q.apps = [{ app: 'blinko' }, { app: 'trip-sheet' }]; return reply(200, Object.assign({ playerKey: q.key }, session(q), { me: meOf(q) })); }
    if (route === 'POST /v1/rounds') { while (E.tickets.length < body.count) E.tickets.push({ roundId: 'r' + (++E.n), seed: 1000 + E.n, expiresAt: new Date(Date.now() + 86400000).toISOString() }); return reply(200, { tickets: E.tickets.slice() }); }
    if (/^POST \/v1\/rounds\/[^/]+\/result$/.test(route)) { const id = decodeURIComponent(u.pathname.split('/')[3]); E.results.push(id); E.tickets = E.tickets.filter(t => t.roundId !== id); p.points += 100; p.rounds++; p.wins++; p.cards.bahbreh = 1; return reply(200, { status: 'paid', pointsEarned: 100, pointsPaid: 100, points: p.points, lifetimePoints: p.points, ...(E.nft ? { nftFound: E.nft } : {}) }); }
    if (route === 'GET /v1/catalog') return reply(200, E.catalog);
    if (route === 'POST /v1/unlocks') { const price = body.id === 'rex' ? 15000 : 5000; if (p.points < price) return err(402, 'not_enough_points', { price, points: p.points }); p.points -= price; if (body.id === 'rex') p.unlocked.push('rex'); else p.themes.push(body.id); return reply(200, { me: meOf(p) }); }
    return err(404, 'no_route');
  };
  return E;
}

function fakeGame() { const g = { log: [], profile: undefined, unlocked: [], themes: {}, series: [] };
  g.setSeries = st => { g.series.push(st); };
  g.setProfile = p => { g.profile = p; g.log.push('profile'); }; g.setUnlocked = u => { g.unlocked = u; }; g.setCharacterPrices = m => { g.characterPrices = m; }; g.setThemes = t => { Object.assign(g.themes, t); }; return g; }
function fakeStore() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, raw: m }; }
/** Scripted dialogs: queue answers for confirm / prompt, and record what was shown. */
function fakeUi(answers) { const shown = []; const next = () => (answers && answers.length ? answers.shift() : true);
  return { shown, confirm: async s => { shown.push(s); return next(); }, prompt: async s => { shown.push(s); return next(); }, show: async s => { shown.push(s); return true; } }; }

function make(extra) {
  const E = (extra && extra.E) || fakeEngine(), game = fakeGame(), store = (extra && extra.store) || fakeStore(), ui = (extra && extra.ui) || fakeUi((extra && extra.answers) || []);
  const timers = [];
  const host = GB.EngineHost.create(Object.assign({ fetch: E.fetch, storage: store, ui, setTimeout: (fn, ms) => timers.push([fn, ms]) }, extra && extra.opts));
  host.attach(game);
  return { E, game, store, ui, host, api: host.api, timers };
}
const roundEnd = (roundId, extra) => ({ schema: 1, eventId: roundId + ':9', roundId, type: 'round_ended', data: Object.assign({ replay: { v: 1 }, points: 120 }, extra) });

test('PLAY FOR POINTS: starts a player, saves the key, shows the profile, fetches tickets, and sends the right headers', async () => {
  const { E, game, store, host } = make();
  assert.equal(host.options.onAction('sign-in', { provider: 'new' }), true);
  await settle();
  const create = E.calls.find(c => c.route === 'POST /v1/players');
  assert.equal(create.headers['X-App'], 'blinko');
  assert.equal(create.headers['X-Client'], 'web');
  assert.equal(create.headers.Authorization, undefined);
  assert.equal(game.profile.canLink, true);
  assert.equal(game.profile.canDelete, true);
  assert.equal(game.profile.points, 0);
  assert.deepEqual(game.profile.stats, { rounds: 0, wins: 0, losses: 0, bestTime: 40, bestScore: 999 });
  assert.deepEqual(game.unlocked, ['giddy']);
  const saved = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.match(saved.playerKey, /^key/);
  assert.match(saved.refreshToken, /^ref/);
  assert.equal(saved.tickets.length, GB.CONFIG.engine.ticketCount);
  assert.ok(!JSON.stringify(saved).includes('acc'), 'the access token is never written to storage');
  E.calls.forEach(c => assert.ok(!/key|token|acc\d/i.test(new URL(c.url).search), 'no key or token in any web address'));
});

test('the store apps and the website tell the engine which client they are', async () => {
  const ios = make({ opts: { client: 'ios' } });
  ios.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(ios.E.calls[0].headers['X-Client'], 'ios');
  const odd = make({ opts: { client: 'toaster' } });
  assert.equal(odd.api.client, 'web');
});

test('a later visit signs in again from what the phone kept: refresh token, then the player key, then guest', async () => {
  const first = make();
  first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  // visit 2: refresh works
  const second = make({ E, store }); await settle();
  assert.ok(E.calls.some(c => c.route === 'POST /v1/auth/refresh'));
  assert.equal(second.game.profile.id, first.game.profile.id);
  // visit 3: the refresh token is dead: the player key still works
  const saved = JSON.parse(store.raw['giddys-blinko.engine.v1']); saved.refreshToken = 'stale'; store.setItem('giddys-blinko.engine.v1', JSON.stringify(saved));
  const third = make({ E, store }); await settle();
  assert.ok(E.calls.some(c => c.route === 'POST /v1/auth/player-key'));
  assert.equal(third.game.profile.id, first.game.profile.id);
  // visit 4: the engine does not know the key: back to a guest, nothing left on the phone
  E.players = {};
  const saved2 = JSON.parse(store.raw['giddys-blinko.engine.v1']); saved2.refreshToken = null; store.setItem('giddys-blinko.engine.v1', JSON.stringify(saved2));
  const fourth = make({ E, store }); await settle();
  assert.equal(fourth.game.profile, null);
  assert.equal(JSON.parse(store.raw['giddys-blinko.engine.v1']).playerKey, null);
});

test('no connection at start: the saved key stays and the player signs in when the phone is back online', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  E.down = true;
  const second = make({ E, store }); await settle();
  assert.equal(second.game.profile.id, first.game.profile.id, 'the account as last synced still shows offline');
  assert.equal(second.game.profile.offline, true, 'marked as last synced');
  assert.ok(second.game.profile.syncedAt > 0 && second.game.profile.stats.bestScore === 999, 'with the time it synced and its numbers');
  assert.ok(JSON.parse(store.raw['giddys-blinko.engine.v1']).playerKey, 'the key is kept');
  E.down = false;
  await second.api.restore();
  assert.equal(second.game.profile.id, first.game.profile.id);
  assert.equal(second.game.profile.offline, false, 'fresh from the engine again');
});

test('sync note data: the host says it offers accounts, and counted rounds show as pending until the engine confirms them', async () => {
  const { E, game, host } = make();
  assert.equal(host.options.accounts, true, 'the points module is plugged in');
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(game.profile.pending, 0);
  const t = host.options.nextRound();
  E.down = true;
  host.options.onEvent(roundEnd(t.roundId)); await settle();
  assert.equal(game.profile.pending, 1, 'waiting in the outbox: "Points pending"');
  E.down = false;
  await host.api.flush(); await settle();
  assert.equal(game.profile.pending, 0, 'confirmed: the note goes');
});

test('a deleted or unknown account forgets the last synced profile too', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  E.players = {};   // the engine no longer knows this key
  E.sessions = {};
  const second = make({ E, store }); await settle();
  assert.equal(second.game.profile, null, 'back to a guest');
  assert.equal(JSON.parse(store.raw['giddys-blinko.engine.v1']).lastProfile, null);
});

test('tickets: the oldest unexpired one is handed out once; no ticket means a practice round; a refetch never hands the same one out again', async () => {
  const { E, host, api, store } = make();
  assert.equal(host.options.nextRound(), null, 'a guest plays practice rounds');
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const first = host.options.nextRound();
  assert.ok(first && first.roundId && Number.isInteger(first.seed));
  await api.fetchTickets();   // the engine still lists the ticket as unused until a result is sent
  const ids = [];
  for (let i = 0; i < 8; i++) { const t = host.options.nextRound(); if (t) ids.push(t.roundId); }
  assert.ok(!ids.includes(first.roundId), 'a ticket is used once');
  assert.equal(new Set(ids).size, ids.length);
  const st = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.ok(st.issued[first.roundId]);
  // an expired ticket is skipped
  api.state().tickets = [{ roundId: 'old', seed: 1, expiresAt: new Date(Date.now() - 1000).toISOString() }];
  assert.equal(host.options.nextRound(), null);
});

test('a counted round is sent once it ends: points and record update, the outbox empties, tickets top up', async () => {
  const { E, game, host, api } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const t = host.options.nextRound();
  host.options.onEvent(roundEnd(t.roundId));
  await settle();
  assert.deepEqual(E.results, [t.roundId]);
  assert.equal(game.profile.points, 100);
  assert.equal(game.profile.stats.wins, 1, 'the record comes from the engine after a paid round');
  assert.equal(game.profile.cards.bahbreh, 1);
  assert.equal(api.state().outbox.length, 0);
  const post = E.calls.find(c => c.route.endsWith('/result'));
  assert.equal(post.body.event.roundId, t.roundId, 'the whole round_ended event is sent');
  assert.ok(post.headers.Authorization.startsWith('Bearer '));
});

test('a practice round is never sent', async () => {
  const { E, host } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  host.options.onEvent(roundEnd('practice-1', { practice: true }));
  await settle();
  assert.equal(E.results.length, 0);
});

test('offline play: finished rounds wait in the outbox and are sent, once each, when the phone is back', async () => {
  const { E, host, api, store } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const a = host.options.nextRound(), b = host.options.nextRound();
  E.down = true;
  host.options.onEvent(roundEnd(a.roundId)); host.options.onEvent(roundEnd(b.roundId)); host.options.onEvent(roundEnd(b.roundId));   // the same event twice is queued once
  await settle();
  assert.equal(api.state().outbox.length, 2);
  assert.equal(JSON.parse(store.raw['giddys-blinko.engine.v1']).outbox.length, 2, 'the outbox survives closing the game');
  E.down = false;
  await api.flush(); await settle();
  assert.deepEqual(E.results, [a.roundId, b.roundId]);
  assert.equal(api.state().outbox.length, 0);
});

test('outbox rules: a round that will never count is dropped, a busy server keeps it, 429 waits, an ended session refreshes and retries', async () => {
  const { E, host, api, timers } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const ids = []; for (let i = 0; i < 4; i++) ids.push(host.options.nextRound().roundId);
  const key = id => `POST /v1/rounds/${id}/result`;
  const reply = (status, code, extra) => () => ({ ok: false, status, json: async () => ({ error: Object.assign({ code }, extra) }) });
  E.fail[key(ids[0])] = reply(422, 'round_rejected');
  host.options.onEvent(roundEnd(ids[0])); await settle();
  assert.equal(api.state().outbox.length, 0, '422: dropped');
  E.fail[key(ids[1])] = reply(500, 'server_error');
  host.options.onEvent(roundEnd(ids[1])); await settle();
  assert.equal(api.state().outbox.length, 1, '500: kept for later');
  delete E.fail[key(ids[1])];
  E.fail[key(ids[1])] = reply(429, 'rate_limited', { retryAfter: 7 });
  await api.flush(); await settle();
  assert.equal(api.state().outbox.length, 1, '429: kept');
  assert.ok(timers.some(([, ms]) => ms === 7000), '429: waits retryAfter seconds');
  delete E.fail[key(ids[1])];
  // the 15-minute session ended: the next call is refused with not_signed_in, the host refreshes once and retries
  Object.keys(E.sessions).filter(k => E.sessions[k].kind === 'access').forEach(k => delete E.sessions[k]);
  await api.flush(); await settle();
  assert.deepEqual(E.results, [ids[1]]);
  assert.ok(E.calls.some(c => c.route === 'POST /v1/auth/refresh'));
  assert.equal(api.state().outbox.length, 0);
});

test('link code: a signed-in player can make one, and typing a Trip Sheet code signs in (with the token, so two players merge)', async () => {
  const ui = fakeUi(['xyz-789']);
  const { E, game, host, api } = make({ ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(host.options.onAction('link-code', {}), true); await settle();
  assert.equal(ui.shown.pop().big, 'ABC-234');
  assert.equal(host.options.onAction('sign-in', { provider: 'trip-sheet' }), true); await settle();
  const redeem = E.calls.find(c => c.route === 'POST /v1/link/redeem');
  assert.equal(redeem.body.code, 'XYZ789', 'dashes and lower case are fine');
  assert.ok(redeem.headers.Authorization, 'the current token goes along so the two players merge');
  assert.equal(game.profile.points, 8000);
  assert.equal(game.profile.nudge, false, 'already linked: no nudge');
  assert.match(JSON.parse(api.state() && JSON.stringify(api.state())).playerKey, /^key/);
});

test('a wrong or short code gets a plain message, and cancelling does nothing', async () => {
  const bad = make({ ui: fakeUi(['nope99']) });
  bad.host.options.onAction('sign-in', { provider: 'new' }); await bad.api.restore(); await settle();
  bad.host.options.onAction('sign-in', { provider: 'trip-sheet' }); await settle();
  assert.match(bad.ui.shown.pop().title, /Code not accepted/);
  const short = make({ ui: fakeUi(['ab']) });
  short.host.options.onAction('sign-in', { provider: 'trip-sheet' }); await settle();
  assert.match(short.ui.shown.pop().title, /Check the code/);
  const sent = x => x.E.calls.filter(c => c.route !== 'GET /v1/series').length;   // the series read at the start is not a sign-in call
  assert.equal(sent(short), 0, 'a short code is not even sent');
  const quit = make({ ui: fakeUi([null]) });
  quit.host.options.onAction('sign-in', { provider: 'trip-sheet' }); await settle();
  assert.equal(sent(quit), 0);
  assert.equal(GB.EngineHost.cleanCode(' ab-c 234 '), 'ABC234');
});

test('nudge: from 1,000 points an unlinked player is asked to link Trip Sheet; below that, or once linked, not', async () => {
  const { E, game, host, api } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(game.profile.nudge, false);
  Object.values(E.players)[0].points = 1500; await api.refreshMe();
  assert.equal(game.profile.nudge, true);
  Object.values(E.players)[0].apps = [{ app: 'blinko' }, { app: 'trip-sheet' }]; await api.refreshMe();
  assert.equal(game.profile.nudge, false);
  Object.values(E.players)[0].apps = ['trip-sheet']; await api.refreshMe();
  assert.equal(game.profile.nudge, true, 'only the engine\'s list of { app } objects counts: the text alone does not');
  Object.values(E.players)[0].apps = undefined; await api.refreshMe();
  assert.equal(game.profile.nudge, true, 'a missing list is fine');
});

test('unlocking: asks first with the price, spends points, passes the new unlocks to the game; too few points says how many more', async () => {
  const ui = fakeUi([true]);
  const { E, game, host, api } = make({ ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const p = Object.values(E.players)[0]; p.points = 100; await api.refreshMe();
  assert.equal(host.options.onAction('unlock-theme', { id: 'trip-sheet/ocean', name: 'Ocean' }), true); await settle();
  assert.match(ui.shown.pop().body, /4,900 more/);
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/unlocks'));
  p.points = 20000; await api.refreshMe();
  host.options.onAction('unlock-theme', { id: 'trip-sheet/ocean', name: 'Ocean' }); await settle();
  assert.match(ui.shown.find(s => /Unlock Ocean/.test(s.title)).body, /5,000/);
  assert.ok(game.themes.unlocked.includes('trip-sheet/ocean'));
  assert.equal(game.profile.points, 15000);
  host.options.onAction('unlock-character', { id: 'rex' }); await settle();
  assert.ok(game.unlocked.includes('rex'));
  // a "no" spends nothing
  const no = make({ ui: fakeUi([false]) });
  no.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  Object.values(no.E.players)[0].points = 99999; await no.api.refreshMe();
  no.host.options.onAction('unlock-theme', { id: 'trip-sheet/ocean' }); await settle();
  assert.ok(!no.E.calls.some(c => c.route === 'POST /v1/unlocks'));
});

test('a guest who taps a locked item is offered an account instead of "coming soon"', async () => {
  const ui = fakeUi([true]);
  const { E, game, host } = make({ ui });
  assert.equal(host.options.onAction('unlock-character', { id: 'rex' }), true); await settle();
  assert.match(ui.shown[0].title, /Play for points/);
  assert.ok(E.calls.some(c => c.route === 'POST /v1/players'));
  assert.equal(game.profile.points, 0);
});

test('choosing a card back or a menu look is saved on the account', async () => {
  const { E, host } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(host.options.onAction('theme-selected', { id: 'trip-sheet/ocean' }), false, 'the game keeps its own screen');
  host.options.onAction('theme-selected', { id: 'blinko/legacy', kind: 'menu', selected: true });
  host.options.onAction('theme-selected', { id: 'blinko/legacy', kind: 'menu', selected: false });
  await settle();
  const patches = E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body);
  assert.deepEqual(patches, [{ cardBackTheme: 'trip-sheet/ocean' }, { menuTheme: 'blinko/legacy' }, { menuTheme: null }]);
});

test('Trip Sheet\u2019s app look comes from the account: open when the engine lists it (a linked Trip Sheet), its pick shown, its price on the padlock', async () => {
  const { E, game, host } = make();
  E.catalog.items.push({ id: 'trip-sheet/liquidity', kind: 'menu', price: 5000 });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.ok(!(game.themes.unlocked || []).includes('trip-sheet/liquidity'), 'not linked: not open');
  const p = Object.values(E.players)[0];
  p.owned = { menu: ['blinko/legacy', 'trip-sheet/liquidity'], 'card-back': ['classic/original', 'trip-sheet/original'] };
  p.menu = 'trip-sheet/liquidity';
  host.options.onAction('theme-selected', { id: 'trip-sheet/liquidity', kind: 'menu', selected: true }); await settle();
  assert.ok(game.themes.unlocked.includes('trip-sheet/liquidity'), 'linked: open in the game');
  assert.ok(game.themes.unlocked.includes('trip-sheet/original'), 'with the Original gold card back');
  assert.equal(game.themes.menuTheme, 'liquidity', 'the account\u2019s pick is shown');
  const patches = E.calls.filter(c => c.route === 'PATCH /v1/me').map(c => c.body);
  assert.deepEqual(patches.pop(), { menuTheme: 'trip-sheet/liquidity' });
  p.menu = 'blinko/legacy';
  host.options.onAction('theme-selected', { id: 'blinko/legacy', kind: 'menu', selected: true }); await settle();
  assert.equal(game.themes.menuTheme, 'legacy');
});

test('a chosen card back stays chosen: a later round result or catalog reload does not put the old one back, even when saving it failed', async () => {
  const { E, game, host } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  Object.values(E.players)[0].themes.push('trip-sheet/original');
  E.down = true;
  host.options.onAction('theme-selected', { id: 'trip-sheet/original' }); await settle();
  E.down = false;
  const t = host.options.nextRound();
  host.options.onEvent(roundEnd(t.roundId)); await settle();
  assert.equal(game.themes.selected, 'trip-sheet/original', 'the round result repaints with the new pick');
  host.options.onAction('theme-selected', { id: 'classic/original' }); await settle();
  assert.equal(game.themes.selected, 'classic/original', "the engine's answer to the save carries the pick");
});

test('the leaderboard works for guests and adds "you" when the player is below the rows sent', async () => {
  const { E, host } = make();
  let rows = await host.options.leaderboard({ metric: 'points', period: 'week' });
  assert.equal(rows.length, 1);
  assert.equal(E.calls.pop().headers.Authorization, undefined, 'guests send no token');
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  rows = await host.options.leaderboard({ metric: 'time', period: 'all' });
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[1].rank, rows[1].isYou], [57, true]);
  assert.match(E.calls[E.calls.length - 1].url, /metric=time&period=all$/);
});

test('deleting the account asks first, forgets everything on the phone and goes back to a guest', async () => {
  const ui = fakeUi([false, true]);
  const { E, game, host, store, api } = make({ ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  host.options.onAction('delete-account', {}); await settle();
  assert.ok(!E.calls.some(c => c.route === 'DELETE /v1/me'), '"keep it" deletes nothing');
  host.options.onAction('delete-account', {}); await settle();
  assert.ok(E.calls.some(c => c.route === 'DELETE /v1/me'));
  assert.equal(game.profile, null);
  const st = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.deepEqual([st.playerKey, st.refreshToken, st.tickets.length, st.outbox.length], [null, null, 0, 0]);
  assert.equal(host.options.nextRound(), null);
});

test('actions the engine does not own go on to the app build\'s hook; its own actions never do', () => {
  const seen = [];
  const { host } = make({ opts: { onAction: (name) => { seen.push(name); return name === 'leaderboard'; } } });
  assert.equal(host.options.onAction('leaderboard', {}), true);
  assert.equal(host.options.onAction('settings', {}), false);
  assert.deepEqual(seen, ['leaderboard', 'settings']);
  host.options.onAction('link-code', {});
  assert.ok(!seen.includes('link-code'));
});

test('the Server row of the Pulse box asks the engine\'s /health', () => {
  const { host } = make();
  assert.equal(host.options.serverUrl, GB.CONFIG.engine.url + '/health');
});

test('findPrice finds an item price in a list or a map', () => {
  assert.equal(GB.EngineHost.findPrice({ items: [{ id: 'a', price: 5 }] }, 'a'), 5);
  assert.equal(GB.EngineHost.findPrice({ prices: { rex: 15000 } }, 'rex'), 15000);
  assert.equal(GB.EngineHost.findPrice({ items: [] }, 'x'), null);
});

const NEW_CATALOG = () => ({ items: [
  { id: 'trip-sheet/original', kind: 'card-back', collection: 'trip-sheet', name: 'Original gold', price: 5000, owned: false },
  { id: 'classic/lagoon', kind: 'card-back', collection: 'classic', name: 'Lagoon', price: 0, owned: true },
  { id: 'buster', kind: 'character', collection: null, name: 'Buster', price: 15000, owned: false },
  { id: 'sticker-1', kind: 'sticker', collection: null, name: 'Star', price: 10, owned: false },
  { id: 'blinko/legacy', kind: 'menu', collection: 'blinko', name: 'Blinko Legacy', price: 0, owned: true },
], aliases: { 'trip-sheet/gold': 'trip-sheet/original' }, points: 800 });

test('catalog: prices go to the game for locked card backs, free and owned ones open, unknown kinds are skipped, old ids follow the aliases', async () => {
  const E = fakeEngine(); E.catalog = NEW_CATALOG();
  const { game, host } = make({ E });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.deepEqual(game.themes.prices, { 'trip-sheet/original': 5000 });
  assert.ok(game.themes.unlocked.includes('classic/lagoon'), 'free is open');
  assert.ok(!game.themes.unlocked.includes('trip-sheet/original'));
  assert.ok(!game.themes.unlocked.includes('sticker-1') && !game.unlocked.includes('sticker-1'));
  assert.ok(!game.unlocked.includes('buster'));
  const read = GB.EngineHost.readCatalog(E.catalog);
  assert.equal(Object.keys(read.items).length, 4);
  assert.equal(read.aliases['trip-sheet/gold'], 'trip-sheet/original'); assert.equal(read.points, 800);
});

test('unlocking Trip Sheet gold: the price comes from items[].price, the old id is mapped, too few points says how many more, and a 402 is plain', async () => {
  const E = fakeEngine(); E.catalog = NEW_CATALOG();
  const ui = fakeUi([true]);
  const { host, api } = make({ E, ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  host.options.onAction('unlock-theme', { id: 'trip-sheet/gold', name: 'Original gold' }); await settle();
  assert.match(ui.shown.pop().body, /costs 5,000 points\. You have 800: 4,200 more/);
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/unlocks'));
  E.catalog.points = 9000; Object.values(E.players)[0].points = 9000;
  E.fail['POST /v1/unlocks'] = () => ({ ok: false, status: 402, json: async () => ({ error: { code: 'not_enough_points', price: 5000, points: 100 } }) });
  host.options.onAction('unlock-theme', { id: 'trip-sheet/gold', name: 'Original gold' }); await settle();
  assert.match(ui.shown.find(s => /Unlock Original gold/.test(s.title)).body, /spends 5,000 points/);
  assert.equal(E.calls.filter(c => c.route === 'POST /v1/unlocks').pop().body.id, 'trip-sheet/original');
  assert.match(ui.shown.pop().body, /costs 5,000 points\. You have 100/);
});

test('unlocking something already owned (200 alreadyOwned, or owned in the catalog) is a success, not an error', async () => {
  const E = fakeEngine(); E.catalog = NEW_CATALOG(); E.catalog.points = 9000;
  const ui = fakeUi([true]);
  const { host, E: eng } = make({ E, ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  Object.values(E.players)[0].points = 9000;
  E.fail['POST /v1/unlocks'] = () => ({ ok: true, status: 200, json: async () => ({ alreadyOwned: true }) });
  host.options.onAction('unlock-theme', { id: 'trip-sheet/original' }); await settle();
  assert.ok(!ui.shown.some(s => /Not unlocked/.test(s.title)), 'no error message');
  // owned in the catalog: no confirm, no spend
  E.catalog.items[0].owned = true; const before = E.calls.filter(c => c.route === 'POST /v1/unlocks').length;
  host.options.onAction('unlock-theme', { id: 'trip-sheet/original' }); await settle();
  assert.equal(E.calls.filter(c => c.route === 'POST /v1/unlocks').length, before);
  assert.equal(eng, E);
});

test('leaderboard switch: asks for a name, sends onLeaderboards with it, reads it back; switching off sends only false; CHANGE MY NAME points to the account page', async () => {
  const E = fakeEngine();
  const ui = fakeUi(['Pat P', false]);
  const { game, host } = make({ E, ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(game.profile.onLeaderboards, false); assert.equal(game.profile.canShare, true);
  host.options.onAction('leaderboards-toggle', {}); await settle();
  assert.deepEqual(E.calls.filter(c => c.route === 'PATCH /v1/me').pop().body, { onLeaderboards: true, name: 'Pat P' });
  assert.equal(game.profile.onLeaderboards, true); assert.equal(game.profile.name, 'Pat P');
  const renames = E.calls.filter(c => c.route === 'PATCH /v1/me').length;
  host.options.onAction('change-name', {}); await settle();   // Madden, Jan 2: the name is changed on the OFiD account page, not typed in the game
  assert.equal(ui.shown.pop().ok, 'OPEN MY ACCOUNT');
  assert.equal(E.calls.filter(c => c.route === 'PATCH /v1/me').length, renames, 'nothing sent');
  host.options.onAction('leaderboards-toggle', {}); await settle();
  assert.deepEqual(E.calls.filter(c => c.route === 'PATCH /v1/me').pop().body, { onLeaderboards: false });
  assert.equal(game.profile.onLeaderboards, false);
});

test('a held round (202) leaves the outbox, pays nothing, and tells the player once that points come after the next update', async () => {
  const E = fakeEngine(); const ui = fakeUi([]);
  const { game, host, api, store } = make({ E, ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const t = host.options.nextRound();
  E.fail[`POST /v1/rounds/${t.roundId}/result`] = () => ({ ok: true, status: 202, json: async () => ({ held: true, pointsPaid: 0 }) });
  host.options.onEvent(roundEnd(t.roundId)); await settle();
  assert.equal(api.state().outbox.length, 0);
  assert.equal(game.profile.points, 0);
  assert.equal(ui.shown.filter(s => /Points on the way/.test(s.title)).length, 1);
  assert.ok(store.raw);
});

test('link wording and nudge: LINK ANOTHER APP, and any other app stops the nudge', async () => {
  const { E, game, host, api } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  Object.values(E.players)[0].points = 1500; await api.refreshMe();
  assert.equal(game.profile.nudge, true);
  Object.values(E.players)[0].apps = [{ app: 'blinko' }, { app: 'kinnected' }]; await api.refreshMe();
  assert.equal(game.profile.nudge, false);
});

test('no counted rounds left (the engine hands back no tickets): a plain note on the profile, and it clears when tickets return', async () => {
  const E = fakeEngine(); const { game, host, api } = make({ E });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.ok(!game.profile.note);
  E.fail['POST /v1/rounds'] = () => ({ ok: true, status: 200, json: async () => ({ tickets: [] }) });
  await api.fetchTickets(); await settle();
  assert.match(game.profile.note, /No more rounds count today/);
  assert.match(game.profile.note, /stay on this phone/);
  delete E.fail['POST /v1/rounds']; await api.fetchTickets(); await settle();
  assert.ok(!game.profile.note);
});

test('past the day\'s points cap: the engine still gives tickets, the round adds cards, and the note says so until tomorrow', async () => {
  const E = fakeEngine(); const { game, host, api } = make({ E });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(GB.CONFIG.engine.ticketCount, 20, 'the phone keeps 20 counted rounds for offline play');
  const t = host.options.nextRound();
  E.fail[`POST /v1/rounds/${t.roundId}/result`] = () => ({ ok: true, status: 200, json: async () => ({ status: 'won', pointsEarned: 300, pointsPaid: 0, overDailyCap: true, points: 0, lifetimePoints: 0 }) });
  host.options.onEvent(roundEnd(t.roundId)); await settle();
  assert.match(game.profile.note, /points limit is reached/);
  assert.match(game.profile.note, /still add the cards/);
  await api.fetchTickets(); await settle();
  assert.match(game.profile.note, /points limit is reached/, 'tickets coming back keep the note for the rest of the day');
  assert.equal(api.state().overCapDay, new Date().toISOString().slice(0, 10));
  api.state().overCapDay = '2000-01-01'; await api.fetchTickets(); await settle();
  assert.ok(!game.profile.note, 'a new day: the note goes');
});

test('locked characters\' prices come from the catalog and go to the home screen; owned ones drop out', async () => {
  const E = fakeEngine(); E.catalog = NEW_CATALOG();
  E.catalog.items.push({ id: 'rex', kind: 'character', collection: null, name: 'Rex', price: 10000, owned: true });
  const { game, host } = make({ E });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.deepEqual(game.characterPrices, { buster: 15000 });
});

test('the engine\'s dialogs wear the game\'s menu colours (the card back theme chosen), and Blinko gold on purple without them', () => {
  const ids = []; const fakeDoc = () => { const mk = tag => ({ tag, style: {}, children: [], appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, addEventListener() {}, remove() {}, focus() {} }); return { body: mk('body'), createElement: mk }; };
  const find = (n, f) => { const out = []; (function walk(x) { if (f(x)) out.push(x); (x.children || []).forEach(walk); })(n); return out; };
  const run = tokens => { const doc = fakeDoc(); const had = Object.getOwnPropertyDescriptor(globalThis, 'document'); Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
    try { GB.EngineHost.domUi(() => tokens).show({ title: 'Hello', body: 'x' }); return doc.body.children[0].children[0]; }
    finally { if (had) Object.defineProperty(globalThis, 'document', had); else delete globalThis.document; } };
  const plain = run(null); assert.equal(plain.style.background, '#1a0f33'); assert.match(plain.style.border, /#f5c542/);
  const gold = run({ look: 'liquidity', card: '#25231a', mut: '#b9ac6a', ink: '#f6e7a8', bg: '#17160f', acc: '#f2c94c', accInk: '#17160f', gz: '#f2c94c' });
  assert.equal(gold.style.background, '#25231a'); assert.match(gold.style.border, /#f2c94c/);
  const ocean = run({ look: 'liquidity', card: '#101820', mut: '#88aacc', ink: '#e0f0ff', bg: '#0a1016', acc: '#5ab4f2', accInk: '#0a1016', gz: '#5ab4f2' });
  assert.match(ocean.style.border, /#5ab4f2/);
  void ids;
});

test('combined board, linked app names and share my rank, against the fake engine', async (t) => {
  const E = fakeEngine();
  const base = E.fetch;
  const shareCard = { board: "Giddy's Blinko", boardId: 'blinko', period: 'week', name: 'Kit', level: 3, rank: 4, points: 2500, onLeaderboards: true };
  E.fetch = async (url, init) => {
    const u = new URL(url), route = `${init.method} ${u.pathname}`;
    if (route === 'GET /v1/leaderboards/giddys') { E.calls.push({ route, url, headers: init.headers || {} }); return { ok: true, status: 200, json: async () => ({ game: 'giddys', rows: [{ rank: 1, name: 'All', value: 1 }], you: null }) }; }
    if (route === 'GET /v1/apps') { E.calls.push({ route, url, headers: init.headers || {} }); return { ok: true, status: 200, json: async () => ({ apps: [{ id: 'blinko', name: "Giddy's Blinko" }, { id: 'trip-sheet', name: 'Trip Sheet' }] }) }; }
    if (route === 'GET /v1/me/share-card') { E.calls.push({ route, url, headers: init.headers || {} }); return { ok: true, status: 200, json: async () => shareCard }; }
    return base(url, init);
  };
  const asked = [];
  const ui = Object.assign(fakeUi([true]), { share: async s => { asked.push(s); return true; } });
  const { game, host } = make({ E, ui });
  // 1. the combined board: points only, whatever metric is asked
  let rows = await host.options.leaderboard({ metric: 'time', period: 'week', board: 'giddys' });
  assert.equal(rows[0].name, 'All');
  assert.match(E.calls[E.calls.length - 1].url, /\/v1\/leaderboards\/giddys\?metric=points&period=week$/);
  await host.options.leaderboard({ metric: 'time', period: 'all' });
  assert.match(E.calls[E.calls.length - 1].url, /\/v1\/leaderboards\/blinko\?metric=time&period=all$/, 'Blinko by default');
  // 2. linked apps: each app once, by the engine's names
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const p = Object.values(E.players)[0]; p.apps = [{ id: 'i1', app: 'blinko' }, { id: 'i2', app: 'trip-sheet' }, { id: 'i3', app: 'blinko' }];
  await host.api.refreshMe(); await settle();
  assert.deepEqual(game.profile.linkedApps, ["Giddy's Blinko", 'Trip Sheet']);
  assert.equal(E.calls.filter(c => c.route === 'GET /v1/apps').length, 1, 'the names are asked for once');
  assert.equal(game.profile.canShareRank, true);
  // 3. share my rank: the share card only, then the share sheet with the line
  const shared = [];
  const was = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', was));
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async d => { shared.push(d); } } });
  assert.equal(host.options.onAction('share-rank', {}), true); await settle();
  assert.match(E.calls.filter(c => c.route === 'GET /v1/me/share-card').pop().url, /board=blinko&period=week$/);
  assert.match(asked[0].body, /rank and points/);
  assert.match(shared[0].text, /^Kit is #4 on the Giddy's Blinko board this week with 2,500 points\. Giddy's Blinko: https:\/\/blinko\.giddys\.ca$/);
  shareCard.rank = null;
  host.options.onAction('share-rank', {}); await settle();
  assert.match(asked[1].body, /shows your level/);
  assert.match(shared[1].text, /^Kit is level 3 in Giddy\u2019s apps\./);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  host.options.onAction('share-rank', {}); await settle();
  assert.equal(ui.shown.pop().title, 'Share my rank', 'no share sheet and no clipboard: the line is shown to copy by hand');
});

// ---- SIGN IN WITH EMAIL: the account service gives a 60-second token, the engine's POST /v1/auth/account turns it into a session ----

const ACCOUNTS = 'https://accounts.example';
/** The fake engine plus a fake account service: codes, sessions, engine tokens and the engine's account route (account-signin branch). */
function withAccounts(E) {
  E = E || fakeEngine();
  const A = { calls: [], code: '482913', sessions: {}, tokens: {}, n: 0, accountOf: {}, signedOut: [] };
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const err = (status, code, message) => reply(status, { error: { code, message: message || code } });
  const engineFetch = E.fetch;
  E.accounts = A;
  E.fetch = async (url, init) => {
    if (!String(url).startsWith(ACCOUNTS)) {
      const u = new URL(url), body = init.body ? JSON.parse(init.body) : {}, h = init.headers || {};
      if (init.method === 'POST' && u.pathname === '/v1/auth/account') {
        E.calls.push({ route: 'POST /v1/auth/account', url, headers: h, body });
        const acct = A.tokens[body.token]; if (!acct) return err(401, 'bad_account_token');
        delete A.tokens[body.token];   // single use
        const cur = h.Authorization ? E.sessions[h.Authorization.slice(7)] : null, curP = cur && cur.kind === 'access' ? cur.p : null;
        let p = A.accountOf[acct] && E.players[A.accountOf[acct]];
        if (p && curP && curP.id !== p.id && curP.points > 0) return err(409, 'account_has_player');
        if (!p) { p = curP; if (!p) { const id = 'pl' + (++E.n); p = E.players[id] = { id, name: 'Player' + E.n, points: 0, unlocked: ['giddy'], themes: ['classic/original'], owned: { 'card-back': [], character: [] }, apps: [{ app: 'blinko' }], rounds: 0, wins: 0, cards: {} }; } A.accountOf[acct] = p.id; }
        const a = 'acc' + (++E.n), r = 'ref' + E.n; E.sessions[a] = { p, kind: 'access' }; E.sessions[r] = { p, kind: 'refresh' };
        return reply(200, { playerId: p.id, accessToken: a, refreshToken: r, expiresIn: 900, account: { joined: !!curP } });
      }
      return engineFetch(url, init);
    }
    const u = new URL(url), route = `${init.method} ${u.pathname}`, h = init.headers || {}, body = init.body ? JSON.parse(init.body) : {};
    A.calls.push({ route, headers: h, body });
    if (route === 'POST /v1/auth/email/start') return /@/.test(body.email || '') ? reply(200, { sent: true, expiresIn: 600 }) : err(400, 'bad_email');
    if (route === 'POST /v1/auth/email/verify') {
      if (body.code !== A.code) return err(400, 'wrong_code', 'That code isn’t right. Check the email and try again.');
      const s = 'as' + (++A.n); A.sessions[s] = 'acct-' + body.email; return reply(200, { accountId: 'acct-' + body.email, accessToken: s, refreshToken: 'ar' + A.n, expiresIn: 900 });
    }
    const who = h.Authorization ? A.sessions[h.Authorization.slice(7)] : null;
    if (!who) return err(401, 'signed_out');
    if (route === 'POST /v1/engine/token') { const t = 'tok' + (++A.n); A.tokens[t] = who; return reply(200, { token: t, expiresIn: 60 }); }
    if (route === 'POST /v1/auth/signout') { A.signedOut.push(h.Authorization.slice(7)); delete A.sessions[h.Authorization.slice(7)]; return reply(200, { signedOut: true }); }
    return err(404, 'no_route');
  };
  return E;
}

test('SIGN IN WITH EMAIL is offered only when the host has the account service', () => {
  assert.equal(make().host.options.signInWith, undefined, 'no account service: the usual buttons');
  assert.deepEqual(make({ E: withAccounts(), opts: { accountsUrl: ACCOUNTS } }).host.options.signInWith, ['new', 'email', 'trip-sheet']);
  assert.notEqual(make().host.options.onAction('sign-in', { provider: 'email' }), true, 'without the service the tap is not taken');
});

test('SIGN IN WITH EMAIL: the code signs in, the engine gives the session, the account session is ended, no account token is kept', async () => {
  const E = withAccounts();
  const { game, store, ui, host } = make({ E, answers: ['driver@example.com', '482913'], opts: { accountsUrl: ACCOUNTS } });
  assert.equal(host.options.onAction('sign-in', { provider: 'email' }), true);
  await settle(); await settle();
  const A = E.accounts;
  assert.deepEqual(A.calls.map(c => c.route), ['POST /v1/auth/email/start', 'POST /v1/auth/email/verify', 'POST /v1/engine/token', 'POST /v1/auth/signout']);
  assert.ok(A.calls.every(c => c.headers['X-App'] === 'blinko' && c.headers['X-Client'] === 'web'), 'the account service is told which app asks');
  const signIn = E.calls.find(c => c.route === 'POST /v1/auth/account');
  assert.ok(signIn && /^tok\d+$/.test(signIn.body.token), 'the engine gets the 60-second account token');
  assert.equal(A.signedOut.length, 1, 'the account session ends at once');
  assert.ok(game.profile && game.profile.id, 'the game shows the signed-in player');
  assert.equal(ui.shown.pop().title, 'Signed in');
  const kept = JSON.stringify(store.raw);
  assert.ok(!/"as\d+"|"ar\d+"|tok\d+/.test(kept), 'no account token or engine token sits in this phone\u2019s storage');
  assert.ok(JSON.parse(store.raw['giddys-blinko.engine.v1']).refreshToken, 'the engine\u2019s refresh token is kept, as with the other ways in');
});

test('SIGN IN WITH EMAIL: a wrong code says so and asks again; a guest\u2019s points join the account', async () => {
  const E = withAccounts();
  const { game, ui, host } = make({ E, answers: [], opts: { accountsUrl: ACCOUNTS } });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();   // a guest who started playing for points
  const guest = game.profile.id;
  ui.shown.length = 0;
  const answers = ['driver@example.com', '111111', '482913'];
  ui.prompt = async s => { ui.shown.push(s); return answers.shift(); };
  host.options.onAction('sign-in', { provider: 'email' }); await settle(); await settle(); await settle();
  assert.ok(ui.shown.some(s => s.title === 'Code not accepted'), 'the wrong code is named');
  const signIn = E.calls.find(c => c.route === 'POST /v1/auth/account');
  assert.ok(signIn.headers.Authorization, 'the guest\u2019s session goes along so its points join the account');
  assert.equal(E.accounts.accountOf['acct-driver@example.com'], guest, 'the account now owns the guest\u2019s player');
});

test('SIGN IN WITH EMAIL: an email that already has its own points says so and keeps this phone\u2019s player', async () => {
  const E = withAccounts();
  const other = 'plX'; E.players[other] = { id: other, name: 'Other', points: 9000, unlocked: ['giddy'], themes: ['classic/original'], owned: { 'card-back': [], character: [] }, apps: [], rounds: 1, wins: 1, cards: {} };
  E.accounts.accountOf['acct-driver@example.com'] = other;
  const { game, ui, host } = make({ E, answers: [], opts: { accountsUrl: ACCOUNTS } });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const mine = game.profile.id; E.players[mine].points = 300;
  const answers = ['driver@example.com', '482913'];
  ui.prompt = async s => { ui.shown.push(s); return answers.shift(); };
  host.options.onAction('sign-in', { provider: 'email' }); await settle(); await settle(); await settle();
  assert.equal(ui.shown.pop().title, 'This email already has points');
  assert.equal(game.profile.id, mine, 'still this phone\u2019s player');
  assert.equal(E.accounts.signedOut.length, 1, 'the account session still ends');
});

test('SIGN IN WITH EMAIL: the email box takes any normal address (any case, full length); the code box is a 6-digit number box; link codes stay as they were', () => {
  const mk = tag => ({ tag, style: {}, children: [], appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, addEventListener() {}, remove() {}, focus() {} });
  const field = spec => {
    const doc = { body: mk('body'), createElement: mk }, had = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { configurable: true, value: doc });
    try { GB.EngineHost.domUi(() => null).prompt(spec); const out = []; (function walk(x) { if (x.tag === 'input') out.push(x); (x.children || []).forEach(walk); })(doc.body); return out[0]; }
    finally { if (had) Object.defineProperty(globalThis, 'document', had); else delete globalThis.document; }
  };
  const e = field({ title: 'Sign in with email', placeholder: 'you@example.com', email: true });
  assert.equal(e.type, 'email'); assert.equal(e.maxLength, 254); assert.equal(e.style.textTransform, 'none'); assert.equal(e.autocapitalize, 'off');
  assert.equal(e.autocomplete, 'email'); assert.equal(e.inputMode, 'email');
  const d = field({ title: 'Check your email', placeholder: '123456', digits: true });
  assert.equal(d.maxLength, 6); assert.equal(d.inputMode, 'numeric'); assert.equal(d.autocomplete, 'one-time-code');
  const code = field({ title: 'Sign in with Trip Sheet', placeholder: 'ABC-123' });
  assert.equal(code.maxLength, 12, 'link codes unchanged'); assert.equal(code.style.textTransform, 'uppercase');
});

test('SIGN IN WITH EMAIL: a long mixed-case address goes to the account service as typed', async () => {
  const E = withAccounts();
  const long = 'Alexandra.Rivera-Montgomery.Driver+blinko@Example-Taxi-Company.co.uk';
  const { ui, host } = make({ E, answers: [long, '482913'], opts: { accountsUrl: ACCOUNTS } });
  host.options.onAction('sign-in', { provider: 'email' }); await settle(); await settle();
  assert.equal(E.accounts.calls[0].body.email, long);
  assert.equal(ui.shown.find(s => s.title === 'Sign in with email').email, true, 'the email prompt asks for an email box');
  assert.equal(ui.shown.find(s => s.title === 'Check your email').digits, true, 'the code prompt asks for a number box');
});

test('email sign-in ships switched on (Tokin, Dec 24: "Get it ready"), at the account service team 3 set up; leave the address out and it is off again', () => {
  assert.equal(SHIPPED_ACCOUNTS_URL, 'https://accounts.ofidcrypt.com');
  assert.equal(make().host.options.signInWith, undefined, 'without the address: the usual buttons');
});

test('the host tells the game while the account\'s numbers are loading (game.setSyncing), so the CARDS count never reads 0/8 meanwhile', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../src/engineHost.js'), 'utf8');
  assert.ok(/if \(state\.refreshToken \|\| state\.playerKey\) setSyncing\(true\)/.test(src), 'a visit with an account to fetch starts it');
  assert.ok(/shown = profile; offline = false;\s*\n\s*setSyncing\(false\)/.test(src), 'the numbers arriving ends it');
  assert.ok(/SYNC_MAX_MS = 15000/.test(src), 'never longer than 15 s');
});

// ---- offline flow (Tokin, Dec 23): pending points, the sync summary after a game, locked items offline, the last known leaderboard ----

/** The phone's own signal flag (navigator.onLine), set for one test. */
function withSignal(on, fn) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: on }, configurable: true, writable: true });
  return Promise.resolve().then(fn).finally(() => { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; });
}
/** A dialog layer that also has progress(): records the "Syncing" dialog and what it turned into. */
function progressUi() { const ui = fakeUi([]); ui.boxes = []; ui.progress = s => { const b = { spec: s, result: null, finish(r) { b.result = r; } }; ui.boxes.push(b); return b; }; return ui; }
/** A game that is in a round until home() is called: whenHome waits like the real home screen. */
function roundGame(game) { const q = []; game.atHome = false; game.whenHome = fn => (game.atHome ? fn() : q.push(fn)); game.home = () => { game.atHome = true; q.splice(0).forEach(fn => fn()); }; return game; }

test('offline: pending rounds carry the points they earned on the phone, and the note names them', async () => {
  vm.runInThisContext(fs.readFileSync(path.join(root, 'src/core/syncNote.js'), 'utf8'), { filename: 'src/core/syncNote.js' });
  const { E, game, host } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const a = host.options.nextRound(), b = host.options.nextRound();
  E.down = true;
  host.options.onEvent(roundEnd(a.roundId, { points: 1000 })); host.options.onEvent(roundEnd(b.roundId, { points: 240 })); await settle();
  assert.equal(game.profile.pending, 2);
  assert.equal(game.profile.pendingPoints, 1240);
  const note = GB.SyncNote.describe({ source: 'account', offline: true, syncedAt: Date.now(), pending: 2, pendingPoints: 1240 });
  assert.match(note.label, /1,240 points pending$/);
  assert.match(note.help.message, /You played 2 rounds offline/);
  assert.equal(GB.SyncNote.describe({ source: 'account', pending: 1 }).label, 'Points pending', 'an app that passes no points keeps the old words');
});

test('offline: a locked character is never offered a new account when this phone has one; it says the phone is offline, with the price from the last sync', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  Object.values(E.players)[0].points = 9000; await first.api.refreshMe(); await first.api.loadCatalog(true);
  E.catalog = { items: [{ id: 'rex', kind: 'character', name: 'Rex', price: 15000 }] }; await first.api.loadCatalog(true);
  E.down = true;
  const ui = fakeUi([true]), callsBefore = E.calls.length;
  const second = make({ E, store, ui }); await settle();
  await withSignal(false, async () => { second.host.options.onAction('unlock-character', { id: 'rex' }); await settle(); });
  assert.equal(ui.shown.length, 1);
  assert.equal(ui.shown[0].title, 'You\u2019re offline');
  assert.match(ui.shown[0].body, /Rex/); assert.match(ui.shown[0].body, /15,000 points/); assert.match(ui.shown[0].body, /9,000/);
  assert.ok(!E.calls.slice(callsBefore).some(c => c.route === 'POST /v1/players'), 'no new account');
  // signal on but the engine not answering: the same, in its own words
  second.host.options.onAction('unlock-character', { id: 'rex' }); await settle();
  assert.equal(ui.shown[1].title, 'Can\u2019t reach your account');
});

test('offline: a guest with no signal is told an account needs a connection; online, the PLAY FOR POINTS offer is unchanged', async () => {
  const ui = fakeUi([false]);
  const { E, host } = make({ ui });
  await withSignal(false, async () => { host.options.onAction('unlock-character', { id: 'rex' }); await settle(); });
  assert.equal(ui.shown[0].title, 'You\u2019re offline');
  assert.match(ui.shown[0].body, /needs a connection/);
  host.options.onAction('unlock-character', { id: 'rex' }); await settle();
  assert.match(ui.shown[1].title, /Play for points/);
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/players'), 'LATER: nothing started');
});

test('offline: a visit with no connection still shows what the account owns (no padlock on an owned character) and the prices', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  const p = Object.values(E.players)[0]; p.unlocked.push('rex'); await first.api.refreshMe();
  E.down = true;
  const second = make({ E, store }); await settle();
  assert.ok(second.game.unlocked.includes('rex'), 'owned, as last synced');
});

test('back online after offline play: a "Syncing" dialog, then a summary in the same dialog; during a round both wait for the home screen', async () => {
  const ui = progressUi();
  const E = fakeEngine();
  const r = make({ E, ui });
  roundGame(r.game); r.game.atHome = true;
  r.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const a = r.host.options.nextRound(), b = r.host.options.nextRound();
  E.down = true;
  r.host.options.onEvent(roundEnd(a.roundId)); r.host.options.onEvent(roundEnd(b.roundId)); await settle();
  assert.equal(ui.boxes.length, 0, 'nothing said while the rounds wait');
  // back online on the home screen: the dialog shows at once and becomes the summary
  E.down = false;
  await r.api.flush(); await settle();
  assert.equal(ui.boxes.length, 1);
  assert.equal(ui.boxes[0].spec.title, 'Syncing');
  assert.match(ui.boxes[0].spec.body, /2 rounds played offline/);
  assert.equal(ui.boxes[0].result.title, 'All synced');
  assert.match(ui.boxes[0].result.body, /2 rounds sent, \+200 points\./);
  assert.match(ui.boxes[0].result.body, /You have 200 points\./);
  // the same in a round: nothing shows until the player is back on the home screen, then the summary alone
  const c = r.host.options.nextRound();
  E.down = true; r.host.options.onEvent(roundEnd(c.roundId)); await settle();
  r.game.atHome = false; E.down = false;
  await r.api.flush(); await settle();
  assert.equal(ui.boxes.length, 1, 'no dialog over the round');
  const before = ui.shown.length;
  r.game.home();
  assert.equal(ui.shown.length, before + 1);
  assert.equal(ui.shown[before].title, 'All synced');
  assert.match(ui.shown[before].body, /1 round sent/);
});

test('the sync summary says what is still waiting and what could not count', async () => {
  const ui = progressUi();
  const E = fakeEngine();
  const r = make({ E, ui });
  r.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const ids = [0, 1, 2].map(() => r.host.options.nextRound().roundId);
  E.down = true; ids.forEach(id => r.host.options.onEvent(roundEnd(id))); await settle();
  E.down = false;
  E.fail[`POST /v1/rounds/${ids[0]}/result`] = () => ({ ok: false, status: 410, json: async () => ({ error: { code: 'expired' } }) });
  E.fail[`POST /v1/rounds/${ids[2]}/result`] = () => { throw new TypeError('network'); };
  await r.api.flush(); await settle();
  const res = ui.boxes[0].result;
  assert.equal(res.title, 'Partly synced');
  assert.match(res.body, /1 round sent/); assert.match(res.body, /1 round could not count/); assert.match(res.body, /1 round still waiting/);
});

test('the leaderboard keeps its last answer: offline it comes back marked with when it synced; a board never loaded here still fails', async () => {
  const { E, host, store } = make();
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const live = await host.options.leaderboard({ metric: 'points', period: 'all' });
  assert.ok(Array.isArray(live) && live.length >= 1);
  E.down = true;
  const kept = await host.options.leaderboard({ metric: 'points', period: 'all' });
  assert.equal(kept.offline, true);
  assert.ok(kept.syncedAt > 0);
  assert.deepEqual(kept.rows.map(x => x.name), live.map(x => x.name));
  assert.ok(JSON.parse(store.raw['giddys-blinko.engine.v1']).boards['blinko/points/all'], 'kept on the phone');
  await assert.rejects(host.options.leaderboard({ metric: 'points', period: 'week' }), 'never loaded: no standings to show');
});

test('LINK A WALLET follows the engine\'s NFT card switch: shown where /v1/me carries wallets, on any platform, hidden where it does not', async () => {
  vm.runInThisContext(fs.readFileSync(path.join(root, 'src/walletLink.js'), 'utf8'), { filename: 'src/walletLink.js' });
  const E = fakeEngine(); let on = true;
  const base = E.fetch;
  E.fetch = async (url, init) => {
    const r = await base(url, init);
    if (!/\/v1\/(me|players|auth\/)/.test(url) || !on) return r;
    const body = await r.json();
    const me = body.me || body;
    if (me && me.profile) { me.wallets = []; me.walletCards = ['golden-giddy']; }
    return { ok: r.ok, status: r.status, json: async () => body };
  };
  const { game, host } = make({ E, opts: { client: 'android' } });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  await host.api.refreshMe(); await settle();
  assert.equal(game.profile.canWallet, true, 'switch on for this platform: LINK A WALLET shows, even in a store app');
  assert.equal(game.profile.cards['golden-giddy'], 1);
  on = false; await host.api.refreshMe(); await settle();
  assert.equal(game.profile.canWallet, false, 'switch off: no LINK A WALLET');
  assert.equal(game.profile.cards['golden-giddy'], undefined, 'and no wallet card in the count');
});

test('a wallet card counts the real one (1.0) and test copies (Testnet) apart, and both show: one of each is 2 (Madden, Dec 25)', async () => {
  const E = fakeEngine(); let held = { real: ['golden-giddy'], test: 1 };
  const base = E.fetch;
  E.fetch = async (url, init) => {
    const r = await base(url, init);
    if (!/\/v1\/(me|players|auth\/)/.test(url)) return r;
    const body = await r.json();
    const me = body.me || body;
    if (me && me.profile) {
      me.wallets = []; me.awardWallet = 'W';
      me.awardCards = Array.from({ length: held.test }, (_, i) => ({ id: `a${i}`, card: 'golden-giddy', network: 'devnet', status: 'sent', edition: i + 3, of: 10, canReturn: true }));
      me.realCards = held.real; me.walletCards = held.real.length || held.test ? ['golden-giddy'] : [];
    }
    return { ok: r.ok, status: r.status, json: async () => body };
  };
  const { game, host } = make({ E, opts: { client: 'web' } });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  await host.api.refreshMe(); await settle();
  assert.equal(game.profile.cards['golden-giddy'], 2, 'the real one and a test copy');
  assert.deepEqual(game.profile.walletSplit['golden-giddy'], { real: 1, test: 1 });
  held = { real: ['golden-giddy'], test: 0 }; await host.api.refreshMe(); await settle();
  assert.deepEqual(game.profile.walletSplit['golden-giddy'], { real: 1, test: 0 }, 'test copy sent back: the real one stays');
  assert.equal(game.profile.cards['golden-giddy'], 1);
  held = { real: [], test: 0 }; await host.api.refreshMe(); await settle();
  assert.equal(game.profile.cards['golden-giddy'], undefined, 'neither held: gone from the count');
});

test('an Original on the engine\u2019s ticket goes to the round; the catch goes back with round_ended, and no message pops up after it (Madden, Dec 25)', async () => {
  const E = fakeEngine();
  const { game, host, ui } = make({ E });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  E.tickets.forEach((t, i) => { if (i === 0) t.original = { card: 'golden-giddy', name: 'Golden Giddy' }; });
  await host.api.fetchTickets(); await settle();
  const t = host.options.nextRound();
  assert.deepEqual(t.original, { card: 'golden-giddy' }, 'the round knows to drop it');
  assert.equal(host.options.nextRound().original, undefined, 'only that round');
  const before = ui.shown.length;
  E.nft = { card: 'golden-giddy', name: 'Golden Giddy', edition: 1, of: 10 };
  const meCalls = E.calls.filter(c => c.route === 'GET /v1/me').length;
  host.options.onEvent(roundEnd(t.roundId, { original: { card: 'golden-giddy', caught: true } })); await settle();
  const post = E.calls.find(c => c.route.endsWith('/result'));
  assert.deepEqual(post.body.event.data.original, { card: 'golden-giddy', caught: true });
  assert.ok(!ui.shown.slice(before).some(s => /found/i.test(String(s.title))), 'no "You found" message: it was caught in the round');
  assert.ok(E.calls.filter(c => c.route === 'GET /v1/me').length > meCalls, 'the collection is fetched again, so the card shows');
  assert.ok(game.profile);
});

test('the ? on a test Original explains it, and LEARN MORE opens the Golden Giddy page with this copy (Madden, Dec 25)', async () => {
  const opened = [];
  const { host, ui } = make({ answers: [true], opts: { openUrl: u => opened.push(u) } });
  host.options.onAction('original-help', { card: 'golden-giddy', name: 'Golden Giddy', mint: 'J63XH7TR1s5dyrFDXVqCETMR6xoNMsTwvFsZck1Lam7k', edition: 3, of: 10 });
  await settle();
  const note = ui.shown.pop();
  assert.equal(note.title, 'Golden Giddy is a test NFT');
  assert.match(note.body, /test network \(Devnet\)/);
  assert.deepEqual(opened, ['https://giddys.ca/collectibles?copy=J63XH7TR1s5dyrFDXVqCETMR6xoNMsTwvFsZck1Lam7k&n=3&of=10#test-pilot']);
  const later = make({ answers: [true], opts: { openUrl: u => opened.push(u) } });
  later.host.options.onAction('original-help', { card: 'golden-giddy', name: 'Golden Giddy', mint: '<script>' }); await settle();
  assert.equal(opened.pop(), 'https://giddys.ca/collectibles#test-pilot', 'anything that isn\u2019t a copy address stays out of the link');
});

// ---- offline, part 2 (Tokin, Dec 26: "Yes" to the four): practice rounds said, a pick kept, account buttons that say why ----

test('offline: once the counted rounds kept for offline are used, the player is told once, on the home screen, that later rounds are practice', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  E.down = true;
  const ui = fakeUi([]);
  const r = make({ E, store, ui }); roundGame(r.game); await settle();
  await withSignal(false, async () => {
    const left = r.api.state().tickets.length;
    assert.ok(left > 0, 'the phone kept some counted rounds');
    for (let i = 0; i < left; i++) { const t = r.host.options.nextRound(); r.host.options.onEvent(roundEnd(t.roundId)); }
    await settle();
    assert.equal(ui.shown.filter(s => /Practice rounds/.test(s.title)).length, 0, 'not over the round');
    r.game.home();
    const said = ui.shown.filter(s => /Practice rounds/.test(s.title));
    assert.equal(said.length, 1);
    assert.match(said[0].body, /earn no points until you\u2019re back online/);
    assert.match(said[0].body, /already played still count/);
    assert.equal(r.host.options.nextRound(), null, 'the next round is practice');
    r.host.options.onEvent(roundEnd('practice-x')); await settle();
    assert.equal(ui.shown.filter(s => /Practice rounds/.test(s.title)).length, 1, 'once a visit');
  });
});

test('offline: a card back picked before the account has answered is kept, opens the next offline visit, and is saved once back online', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  E.down = true;
  const second = make({ E, store }); await settle();
  second.host.options.onAction('theme-selected', { id: 'trip-sheet/ocean', collection: 'trip-sheet' });
  assert.deepEqual(second.api.state().choice, { cardBackTheme: 'trip-sheet/ocean' }, 'kept on the phone');
  const third = make({ E, store }); await settle();
  assert.equal(third.game.themes.selected, 'trip-sheet/ocean', 'the next offline visit opens on it');
  E.down = false;
  await third.api.restore(); await settle();
  const patch = E.calls.filter(c => c.route === 'PATCH /v1/me').pop();
  assert.deepEqual(patch && patch.body, { cardBackTheme: 'trip-sheet/ocean' }, 'sent once the account answers');
  assert.equal(Object.values(E.players)[0].cardBack, 'trip-sheet/ocean');
  assert.equal(third.api.state().choice, null, 'nothing left waiting');
});

test('offline: the account buttons say they need a connection instead of doing nothing (or asking first and failing after)', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  E.down = true;
  const ui = fakeUi([]);
  const r = make({ E, store, ui }); await settle();
  await withSignal(false, async () => {
    for (const [name, what] of [['leaderboards-toggle', 'leaderboard switch'], ['change-name', 'Changing your name'], ['share-rank', 'Sharing your rank'], ['pick-name', 'Picking a nickname'], ['delete-account', 'Deleting your account']]) {
      ui.shown.length = 0;
      r.host.options.onAction(name, {}); await settle();
      assert.equal(ui.shown.length, 1, name);
      assert.equal(ui.shown[0].title, 'You\u2019re offline', name);
      assert.match(ui.shown[0].body, new RegExp(what), name);
    }
  });
  ui.shown.length = 0;
  r.host.options.onAction('change-name', {}); await settle();   // signal on, server not answering
  assert.equal(ui.shown[0].title, 'Can\u2019t reach your account');
  const guest = make({ ui: fakeUi([]) });
  await withSignal(false, async () => { guest.host.options.onAction('change-name', {}); await settle(); });
  assert.equal(guest.ui.shown.length, 0, 'a guest has no such buttons: nothing to say');
});

test('card series: the admin panel\'s switch is read without signing in, handed to the game, and kept for the next visit offline', async () => {
  const E = fakeEngine(); E.series = { 'bouncy-s1': 'live' };
  const store = fakeStore();
  const first = make({ E, store }); await settle();
  const call = E.calls.find(c => c.route === 'GET /v1/series');
  assert.ok(call, 'read at the start of the visit'); assert.equal(call.headers.Authorization, undefined, 'a public read, no token');
  assert.deepEqual(first.game.series.pop(), { 'bouncy-s1': 'live' });
  E.down = true;
  const again = make({ E, store }); await settle();
  assert.deepEqual(again.game.series[0], { 'bouncy-s1': 'live' }, 'offline: the last answer, at once');
  E.down = false; E.series = null;
  const none = make({ E: fakeEngine() }); await settle();
  assert.deepEqual(none.game.series, [], 'an engine without the route changes nothing');
});

// ---- sign-in fixes (Dec 28): a family's phones on one home Wi-Fi ran out of the engine's sign-ins for that address ----

test('sign-in fixes: three calls that find the session gone wait for one refresh, not three', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  const second = make({ E, store }); await settle();
  Object.keys(E.sessions).filter(k => /^acc/.test(k)).forEach(k => delete E.sessions[k]);   // the access token has run out
  E.calls.length = 0;
  await Promise.all([second.api.refreshMe(), second.api.refreshMe(), second.api.refreshMe(), second.api.restore()]);
  assert.equal(E.calls.filter(c => c.route === 'POST /v1/auth/refresh').length, 1);
  assert.equal(E.calls.filter(c => c.route === 'POST /v1/auth/player-key').length, 0, 'no player-key sign-ins on top');
});

test('sign-in fixes: a refresh token another tab has just used is followed, not given up on', async () => {
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const { E, store } = first;
  const K = 'giddys-blinko.engine.v1', saved = JSON.parse(store.raw[K]), kept = saved.refreshToken;
  // tab B opens holding a token another tab has since used; that tab saves the new one while B's refresh is on its way
  store.setItem(K, JSON.stringify(Object.assign({}, saved, { refreshToken: 'rotated-away' })));
  E.calls.length = 0;
  const tabB = make({ E, store });
  store.setItem(K, JSON.stringify(Object.assign({}, saved, { refreshToken: kept })));
  await settle();
  const sent = E.calls.filter(c => c.route === 'POST /v1/auth/refresh').map(c => c.body.refreshToken);
  assert.deepEqual(sent, ['rotated-away', kept]);
  assert.equal(E.calls.filter(c => c.route === 'POST /v1/auth/player-key').length, 0, 'no player-key sign-in on top');
  assert.equal(tabB.game.profile.id, first.game.profile.id);
});

test('sign-in fixes: too many sign-ins says so (not "no connection" or "server did not answer"), and saved sign-ins rest for a while', async () => {
  const E = fakeEngine();
  E.fail['POST /v1/players'] = async () => ({ ok: false, status: 429, json: async () => ({ error: { code: 'rate_limited', message: 'too many requests, try again shortly', retryAfter: 600 } }) });
  const t = make({ E });
  await t.api.startAccount();
  assert.match(JSON.stringify(t.ui.shown.pop()), /Too many sign-ins from this network/);
  // a phone with a saved sign-in that the engine refuses for now: no more automatic tries until the wait is over
  const first = make(); first.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  let clock = 1e12;
  first.E.fail['POST /v1/auth/refresh'] = async () => ({ ok: false, status: 429, json: async () => ({ error: { code: 'rate_limited', retryAfter: 600 } }) });
  const again = make({ E: first.E, store: first.store, opts: { now: () => clock } }); await settle();
  const tries = () => first.E.calls.filter(c => c.route === 'POST /v1/auth/refresh').length;
  const before = tries();
  assert.equal(await again.api.restore(), false);
  assert.equal(tries(), before, 'rests while the engine says wait');
  clock += 601000;
  await again.api.restore();
  assert.equal(tries(), before + 1, 'tries again once the wait is over');
});

test('sign-in fixes: an account that already has its email shows SIGNED IN (greyed) in place of SAVE YOUR PROGRESS', async () => {
  const E = fakeEngine();
  const t = make({ E, opts: { accountsUrl: 'https://accounts.example' } });
  t.host.options.onAction('sign-in', { provider: 'new' }); await settle();
  assert.equal(t.game.profile.canSave, true);
  assert.equal(t.game.profile.emailSignedIn, false);
  Object.values(E.players).forEach(p => p.apps.push({ app: 'blinko', provider: 'account' }));
  await t.api.refreshMe();
  assert.equal(t.game.profile.canSave, false);
  assert.equal(t.game.profile.emailSignedIn, true);
  const screen = fs.readFileSync(path.join(root, 'src/view/accountScreen.js'), 'utf8');
  assert.match(screen, /profile\.emailSignedIn\) list\.push\(\{ name: 'signed-in', label: 'SIGNED IN', on: false, done: true/);
  assert.match(screen, /if \(bt\.done\) c\.parts\.forEach\(o => o\.setAlpha && o\.setAlpha\(DONE_ALPHA\)\)/);
});

test('signing out on this phone (Jan 2) asks first, tells the engine, forgets this phone\'s copy and goes back to a guest; the account stays', async () => {
  const ui = fakeUi([false, true]);
  const { E, game, host, store } = make({ ui });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const id = game.profile.id;
  assert.equal(game.profile.canSignOut, true);
  host.options.onAction('sign-out', {}); await settle();
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/auth/sign-out'), '"stay" signs nothing out');
  const ask = ui.shown.find(s => s && s.title === 'Sign out on this phone?');
  assert.match(ask.body, /loses its points/, 'no email and no other app on it: said plainly');
  host.options.onAction('sign-out', {}); await settle();
  assert.ok(E.calls.some(c => c.route === 'POST /v1/auth/sign-out'));
  assert.equal(game.profile, null, 'a guest again');
  assert.ok(E.players[id], 'the account itself stays on the server');
  const st = JSON.parse(store.raw['giddys-blinko.engine.v1']);
  assert.deepEqual([st.playerKey, st.refreshToken], [null, null]);
});
