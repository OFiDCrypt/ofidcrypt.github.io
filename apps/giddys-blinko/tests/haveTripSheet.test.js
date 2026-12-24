'use strict';
// "Have Trip Sheet? Use it instead" (Madden, Dec 24): the email dialogs offer Trip Sheet, so a home-screen or store copy of Blinko, which
// Trip Sheet's "Open in browser" can't reach, signs in with Trip Sheet's code. A small fake engine; no network, no Phaser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/core/storage.js', 'src/core/linkHash.js', 'src/linkFlow.js', 'src/engineHost.js']
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
const ALT = GB.EngineHost.ALT_PICKED;
GB.CONFIG.engine.saveOffer = false;   // the one-time offer has its own tests; here each test opens the dialogs itself
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };

function fakeEngine(opts = {}) {
  const E = { calls: [], n: 0, players: {}, sessions: {} };
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const err = (status, code) => reply(status, { error: { code, message: code } });
  const meOf = p => ({ profile: { id: p.id, name: p.name, guest: !p.named, level: 1, points: p.points }, lifetimePoints: p.points, apps: [], unlocked: ['giddy'], unlockedThemes: [], games: { blinko: { rounds: p.points ? 3 : 0 } } });
  const session = p => { const a = 'acc' + (++E.n); E.sessions[a] = p; return { accessToken: a, refreshToken: 'ref' + E.n }; };
  E.fetch = async (url, init) => {
    const u = new URL(url), route = `${init.method} ${u.pathname}`, h = init.headers || {}, body = init.body ? JSON.parse(init.body) : {};
    E.calls.push({ route, body });
    if (route === 'POST /v1/players') { const p = { id: 'pl' + (++E.n), name: 'Player1', points: opts.points || 0 }; E.players[p.id] = p; return reply(200, Object.assign({ playerKey: 'k' + p.id }, session(p), { me: meOf(p) })); }
    if (route === 'POST /v1/link/redeem') {
      if (body.code !== 'AB12CD') return err(404, 'bad_code');
      if (opts.points) return err(409, 'code_signs_in_only');
      const q = { id: 'ts', name: 'Tokin', named: true, points: 4200 }; return reply(200, Object.assign({ playerKey: 'kts' }, session(q), { me: meOf(q) }));
    }
    if (route === 'POST /v1/link/join-code') return reply(201, { code: 'JOIN2345', expiresAt: new Date(Date.now() + 300000).toISOString() });
    if (route === 'GET /v1/catalog') return reply(200, { items: [] });
    if (route === 'POST /v1/rounds') return reply(200, { tickets: [] });
    const p = h.Authorization ? E.sessions[h.Authorization.slice(7)] : null;
    if (!p) return err(401, 'not_signed_in');
    if (route === 'GET /v1/me') return reply(200, meOf(p));
    if (route === 'GET /v1/me/apps') return reply(200, { apps: [] });
    return err(404, 'no_route');
  };
  return E;
}
function fakeLocal() { const m = {}; return { get length() { return Object.keys(m).length; }, key: i => Object.keys(m)[i], getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, raw: m }; }
function fakeUi(answers) { const shown = []; const next = () => (answers.length ? answers.shift() : true);
  return { shown, confirm: async s => { shown.push(s); return next(); }, prompt: async s => { shown.push(s); return next(); }, show: async s => { shown.push(s); return true; } }; }
function fakeGame() { const g = {}; g.setProfile = p => { g.profile = p; }; g.setUnlocked = () => {}; g.setThemes = () => {}; g.setCharacterPrices = () => {}; return g; }
function make(o) {
  const E = fakeEngine(o), ui = fakeUi(o.answers || []);
  const host = GB.EngineHost.create({ nicknameFirst: false, fetch: E.fetch, storage: fakeLocal(), deviceStorage: fakeLocal(), ui, reload: () => {}, setTimeout: () => 0, accountsUrl: 'https://accounts.example', saveOffer: false });
  host.attach(fakeGame());
  return { E, ui, host };
}

test('Sign in with email offers "Have Trip Sheet? Use it instead"; a guest picking it types Trip Sheet\'s code and signs in to that account', async () => {
  const { E, ui, host } = make({ answers: [ALT, 'ab1-2cd'] });
  host.options.onAction('sign-in', { provider: 'email' }); await settle();
  assert.equal(ui.shown[0].title, 'Sign in with email');
  assert.deepEqual(ui.shown[0].alt, { lead: 'HAVE TRIP SHEET?', link: 'USE IT INSTEAD' });
  assert.equal(ui.shown[1].title, 'Sign in with Trip Sheet');
  assert.match(ui.shown[1].body, /open Giddy\u2019s points and tap Show a sign-in code under Linked apps/);
  assert.ok(E.calls.some(c => c.route === 'POST /v1/link/redeem' && c.body.code === 'AB12CD'));
  assert.ok(!E.calls.some(c => c.route.indexOf('/v1/auth/email') >= 0), 'no email was sent');
  assert.ok(ui.shown.some(x => x.title === 'Signed in'));
});

test('SIGN IN WITH TRIP SHEET in the Account drawer still asks for the code', async () => {
  const { ui, host } = make({ answers: [null] });
  host.options.onAction('sign-in', { provider: 'trip-sheet' }); await settle();
  assert.equal(ui.shown[0].title, 'Sign in with Trip Sheet');
});

test('a Blinko that already has points gets a code for Trip Sheet instead, so its points join after a confirm there', async () => {
  const { E, ui, host } = make({ points: 900, answers: [ALT] });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  const joins = []; host.api.links.joinCode = app => { joins.push(app); };   // the code box itself needs a page (linkFlow's sheet)
  host.options.onAction('save-progress', {}); await settle();
  assert.deepEqual(ui.shown.find(s => s.title === 'Sign in with email').alt, { lead: 'HAVE TRIP SHEET?', link: 'USE IT INSTEAD' });
  assert.deepEqual(joins, ['trip-sheet'], 'a code for Trip Sheet is shown');
  assert.ok(!E.calls.some(c => c.route === 'POST /v1/link/redeem'), 'no sign-in code is used on a Blinko with points');
  assert.ok(!ui.shown.some(s => s.title === 'Sign in with Trip Sheet'));
});

test('a sign-in code refused because this Blinko has points says how to join the two', async () => {
  const { ui, host } = make({ points: 900, answers: ['AB12CD'] });
  host.options.onAction('sign-in', { provider: 'new' }); await settle();
  host.api.enterCode(); await settle();
  const said = ui.shown.find(s => s.title === 'Blinko has its own points');
  assert.match(said.body, /LINK ANOTHER APP here, then SHOW A CODE FOR TRIP SHEET/);
});
