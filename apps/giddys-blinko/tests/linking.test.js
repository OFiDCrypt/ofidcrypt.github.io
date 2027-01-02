'use strict';
// Linking with Trip Sheet: the #link= reader (core/linkHash.js), the frame bridge's allowed hosts (core/frameBridge.js) and the link screens
// (src/linkFlow.js) against a fake engine that follows the live link rules. No network, no Phaser, no browser: the screens get a scripted sheet.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
['src/config.js', 'src/core/math.js', 'src/core/color.js', 'src/core/tokens.js', 'src/core/linkHash.js', 'src/core/frameBridge.js', 'src/linkFlow.js']
  .forEach(f => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f }));
const GB = globalThis.GBlinko;
const TOKEN = 'lt_' + 'A'.repeat(20) + '-_' + 'b'.repeat(21);

// ---- #link= reader ----

function fakeWin(href) {
  const u = new URL(href), calls = [];
  const loc = { get hash() { return u.hash; }, set hash(v) { u.hash = v; }, get pathname() { return u.pathname; }, get search() { return u.search; } };
  return { location: loc, history: { state: null, replaceState: (s, t, url) => { calls.push(url); const n = new URL(url, u.origin); u.hash = n.hash; } }, calls, url: () => u.href };
}

test('#link=<token> is read once and taken out of the address, keeping the rest of it', () => {
  const w = fakeWin(`https://blinko.giddys.ca/?embed#a=1&link=${TOKEN}&b=2`);
  assert.equal(GB.LinkHash.read(w), TOKEN);
  assert.equal(w.url(), 'https://blinko.giddys.ca/?embed#a=1&b=2', 'only the token left the address');
  assert.equal(w.calls.length, 1, 'replaced in history, not a new entry');
  assert.equal(GB.LinkHash.read(w), null, 'nothing to read a second time');
  const bad = fakeWin('https://blinko.giddys.ca/#link=lt_short');
  assert.equal(GB.LinkHash.read(bad), 'bad', 'a broken token is reported as broken');
  assert.equal(bad.url(), 'https://blinko.giddys.ca/', 'and still cleared');
  assert.equal(GB.LinkHash.read(fakeWin('https://blinko.giddys.ca/#help')), null);
});

test('a token waits for the link screens, then goes to them once', async () => {
  const got = [];
  GB.LinkHash.offer(TOKEN);
  GB.LinkHash.onToken(t => got.push(t));
  await null; await null;
  assert.deepEqual(got, [TOKEN]);
  GB.LinkHash.offer('lt_later');
  await null; await null;
  assert.deepEqual(got, [TOKEN, 'lt_later']);
  GB.LinkHash.onToken(null);
});

// ---- frame bridge: only allowed hosts, never '*' ----

function frame(ancestor) {
  const posted = [], listeners = [];
  const parent = { postMessage: (m, to) => posted.push([m, to]) };
  const win = { parent, location: { ancestorOrigins: ancestor ? [ancestor] : [] }, addEventListener: (t, f) => listeners.push(f), removeEventListener() {} };
  const deliver = (data, origin, source = parent) => listeners.slice().forEach(f => f({ data, source, origin }));
  return { win, parent, posted, deliver };
}
const HOSTS = ['https://trip-sheet-app.pages.dev', 'https://*.trip-sheet.com', 'capacitor://localhost'];

test('allowed hosts: exact origins and subdomains only', () => {
  const ok = o => GB.FrameBridge.allowed(o, HOSTS);
  assert.ok(ok('https://trip-sheet-app.pages.dev') && ok('https://app.trip-sheet.com') && ok('capacitor://localhost'));
  ['https://trip-sheet.com.evil.io', 'https://eviltrip-sheet.com', 'http://app.trip-sheet.com', 'https://trip-sheet-app.pages.dev.x.io', 'null', '', undefined]
    .forEach(o => assert.equal(ok(o), false, String(o)));
});

test('a page that is not on the list gets nothing and is not believed', () => {
  const f = frame('https://evil.example');
  const links = [];
  const b = GB.FrameBridge.connect(f.win, () => {}, () => {}, { hosts: HOSTS, link: t => links.push(t) });
  b.send('ready'); b.send('event', { event: { type: 'round_won', points: 900 } });
  f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, 'https://evil.example');
  f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, 'https://app.trip-sheet.com');   // even a good origin: the frame's parent is the evil page
  assert.equal(f.posted.length, 0);
  assert.deepEqual(links, []);
});

test('the allowed host gets every message at its own origin (never "*"), and its link token reaches the link screens', () => {
  const f = frame('https://app.trip-sheet.com');
  const links = [];
  const b = GB.FrameBridge.connect(f.win, () => {}, () => {}, { hosts: HOSTS, link: t => links.push(t) });
  b.send('ready'); b.send('action', { name: 'profile' });
  assert.deepEqual(f.posted.map(p => p[1]), ['https://app.trip-sheet.com', 'https://app.trip-sheet.com']);
  f.deliver({ target: 'giddys-blinko', type: 'link', token: 'lt_other' }, 'https://trip-sheet-app.pages.dev');   // another allowed site, but not this parent
  f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, 'https://app.trip-sheet.com', {});           // right origin, not the parent window
  f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, 'https://app.trip-sheet.com');
  assert.deepEqual(links, [TOKEN]);
});

test('without ancestorOrigins: ready goes only to exact listed origins, then the first allowed message pins the host', () => {
  const f = frame(null);
  const links = [];
  const b = GB.FrameBridge.connect(f.win, () => {}, () => {}, { hosts: HOSTS, link: t => links.push(t) });
  b.send('ready'); b.send('event', { event: { type: 'x' } });
  assert.deepEqual(f.posted.map(p => p[1]), ['https://trip-sheet-app.pages.dev', 'capacitor://localhost'], 'no wildcard, and only ready before the host is known');
  assert.ok(f.posted.every(p => p[1] !== '*'));
  f.deliver({ target: 'giddys-blinko', type: 'hello' }, 'https://evil.example');
  f.deliver({ target: 'giddys-blinko', type: 'hello' }, 'https://trip-sheet-app.pages.dev');
  f.posted.length = 0;
  b.send('event', { event: { type: 'y' } });
  assert.deepEqual(f.posted.map(p => p[1]), ['https://trip-sheet-app.pages.dev']);
  f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, 'https://app.trip-sheet.com');   // allowed, but not the pinned host
  assert.deepEqual(links, []);
});

// ---- the link screens against a fake engine ----

/** Accounts, link tokens and linked apps, following the live engine's rules (points-engine src/app.js). */
function fakeEngine() {
  const E = { players: {}, tokens: {}, ids: {}, n: 0, now: 1000, calls: [] };
  const err = (status, code, extra) => { const e = new GB.EngineError_(status, code); e.body = { error: Object.assign({ code }, extra || {}) }; return e; };
  E.player = (name, points, apps) => { const id = 'p' + (++E.n) + 'abcd'; E.players[id] = { id, name, points }; (apps || []).forEach(a => E.identity(id, a)); return id; };
  E.identity = (pid, app, client) => { const id = 'i' + (++E.n); E.ids[id] = { id, pid, app, client: client || 'web' }; return id; };
  const card = id => { const p = E.players[id]; return { name: p.name, ending: id.slice(-4).toUpperCase(), apps: [...new Set(Object.values(E.ids).filter(i => i.pid === id).map(i => i.app))], points: p.points, hasProgress: p.points > 0 }; };
  E.mint = (pid, forApp, from) => { const t = 'lt_' + String(++E.n).padStart(43, 'x'); E.tokens[t] = { pid, forApp, from, exp: E.now + 300000 }; return t; };
  E.session = { pid: null, identity: null, app: 'blinko' };
  E.code = pid => { const c = 'C' + String(++E.n).padStart(5, '7'); (E.codes = E.codes || {})[c] = { pid }; return c; };
  E.request = async (method, p, body) => {
    E.calls.push(`${method} ${p}`);
    const s = E.session;
    if (p === '/v1/apps') return { apps: [{ id: 'blinko', name: 'Giddy\u2019s Blinko' }, { id: 'trip-sheet', name: 'Trip Sheet' }] };
    if (p === '/v1/link/redeem' && body.code) {   // a sign-in code: signs in, never merges; an account with points is refused
      const c = E.codes && E.codes[body.code];
      if (!c || c.used) throw err(400, 'bad_link_code');
      if (s.pid && s.pid !== c.pid && E.players[s.pid].points > 0) throw err(409, 'code_signs_in_only');
      c.used = true; s.pid = c.pid; s.identity = E.identity(c.pid, 'blinko');
      return { playerKey: 'code-key', accessToken: 'acc2', refreshToken: 'ref2' };
    }
    if (!s.pid) throw err(401, 'not_signed_in');
    const open = tk => {
      const t = E.tokens[tk];
      if (!t || t.used || t.exp < E.now) throw err(400, 'bad_link_token');
      if (t.forApp !== s.app) throw err(403, 'wrong_app');
      if (t.claimed && t.claimed !== s.pid) throw err(409, 'link_token_claimed');
      const before = t.claimed; t.claimed = s.pid;   // the first look (preview or redeem) only shows what the token joins
      const same = t.pid === s.pid, you = card(s.pid), acc = card(t.pid);
      return { t, before, preview: { account: acc, you, alreadyLinked: same, fromApp: t.from, forApp: t.forApp, pointsMoving: same ? 0 : you.points, needsMergeConfirm: !same && acc.hasProgress && you.hasProgress, otherDevicesSignInAgain: !same } };
    };
    if (p === '/v1/link/preview') { const o = open(body.token); return { preview: o.preview }; }
    if (p === '/v1/link/redeem') {
      const { t, before, preview } = open(body.token);
      if (body.confirm !== true || !before) throw err(409, 'confirm_needed', { preview });
      if (preview.needsMergeConfirm && body.mergeConfirm !== true) throw err(409, 'merge_confirm_needed', { preview });
      t.used = true;
      E.players[t.pid].points += E.players[s.pid].points;
      Object.values(E.ids).forEach(i => { if (i.pid === s.pid) i.pid = t.pid; });
      delete E.players[s.pid];
      s.pid = t.pid;
      return { playerKey: 'new-key', accessToken: 'acc', refreshToken: 'ref', merged: { kept: t.pid } };
    }
    if (p === '/v1/link/token') return { token: E.mint(s.pid, body.for, s.app), for: body.for };
    if (p === '/v1/link/join-code') { E.joinCodes = (E.joinCodes || 0) + 1; return { code: 'ABCD-EF23', for: body.for, expiresAt: new Date(Date.now() + 300000).toISOString() }; }
    if (p === '/v1/me/apps') return { apps: Object.values(E.ids).filter(i => i.pid === s.pid).map(i => ({ id: i.id, provider: i.provider || 'player-key', app: i.app, client: i.client, linkedAt: i.linkedAt || null, lastUsedAt: i.lastUsedAt || null, current: i.id === s.identity, ...(i.provider && i.provider !== 'player-key' ? { signIn: true, canUnlink: false } : {}) })) };
    if (method === 'DELETE' && p.startsWith('/v1/me/apps/')) {
      const i = E.ids[decodeURIComponent(p.split('/').pop())];
      if (!i || i.pid !== s.pid) throw err(404, 'unknown_app_link');
      if (i.id === s.identity) throw err(409, 'cannot_unlink_this_device');
      if (i.provider && i.provider !== 'player-key') throw err(409, 'sign_in_method');
      i.pid = E.player('Fresh', 0); return { unlinked: i.id };
    }
    throw err(404, 'no_route');
  };
  return E;
}
GB.EngineError_ = class extends Error { constructor(status, code) { super(code); this.status = status; this.code = code; } };

/** A scripted sheet: each screen's buttons and links are recorded, and `press` picks one by its label. */
function scriptedSheet() {
  const S = { screens: [], answers: [] };
  S.open = (title, build, onClose) => {
    const screen = { title, text: [], buttons: {}, closed: false };
    const card = { appendChild: n => { if (n && n.__text) screen.text.push(n.__text); return n; }, querySelector: () => null };
    const node = (t, css, text) => ({ __text: text || '', appendChild(c) { if (c && c.__text) this.__text += ' ' + c.__text; return c; }, setAttribute() {}, addEventListener() {} });
    const ui = { P: { accent: '#fff', ink: '#fff' }, make: node, say() {},
      p: text => { screen.text.push(text); }, button: (label, fn) => { const b = { disabled: false }; screen.buttons[label] = () => fn(b); return b; }, link: (label, fn) => { screen.buttons[label] = fn; } };
    const close = () => { if (!screen.closed) { screen.closed = true; if (onClose) onClose(); } };
    build(card, ui, close);
    S.screens.push(screen);
    const next = S.answers.shift();
    if (next) setTimeout(() => screen.buttons[next](), 0);
    return { close };
  };
  return S;
}

function flow(E, answers, more) {
  const sheet = scriptedSheet(); sheet.answers = answers.slice();
  const shown = [], opened = [];
  const links = GB.LinkFlow.create(Object.assign({ request: E.request, sheet, signedIn: () => !!E.session.pid, restore: async () => !!E.session.pid,
    startAccount: async () => { E.session.pid = E.player('Guest', 0); E.session.identity = E.identity(E.session.pid, 'blinko'); },
    takeSession: r => { E.taken = r; }, refreshMe: async () => {}, showCode: () => shown.push({ code: true }), afterSignIn: () => { E.after = (E.after || 0) + 1; },
    me: () => (E.session.pid && E.players[E.session.pid] ? { profile: { id: E.session.pid, name: E.players[E.session.pid].name, points: E.players[E.session.pid].points } } : null),
    show: async s => { shown.push(s); }, confirm: async () => true, appsUrl: { 'trip-sheet': 'https://trip-sheet-app.pages.dev/' }, open: u => opened.push(u) }, more || {}));
  return { links, sheet, shown, opened };
}
function twoAccounts(tripPoints, blinkoPoints) {
  const E = fakeEngine();
  const trip = E.player('Driver Dee', tripPoints, ['trip-sheet']);
  const me = E.player('Bouncer', blinkoPoints, []);
  E.session.pid = me; E.session.identity = E.identity(me, 'blinko');
  return { E, trip, me };
}

test('a link from Trip Sheet: both accounts on screen, then LINK ACCOUNTS and MOVE N POINTS before anything joins', async () => {
  const { E, trip } = twoAccounts(4000, 9000);
  const tok = E.mint(trip, 'blinko', 'trip-sheet');
  const { links, sheet, shown } = flow(E, ['LINK ACCOUNTS', 'MOVE 9,000 POINTS']);
  assert.equal(await links.accept(tok), true);
  const [first, second] = sheet.screens;
  assert.equal(first.title, 'Link to this account?');
  assert.ok(first.text.some(t => /Driver Dee/.test(t) && /Account ending/.test(t) && /Trip Sheet/.test(t) && /4,000 points/.test(t)), first.text.join(' | '));
  assert.ok(first.text.some(t => /Only link if you made this link yourself in your own Trip Sheet/.test(t)));
  assert.ok(first.buttons.Cancel, 'Cancel is offered');
  assert.equal(second.title, 'Move 9,000 points?');
  assert.equal(E.players[trip].points, 13000);
  assert.equal(E.taken.playerKey, 'new-key', 'this phone keeps the new key');
  assert.equal(shown.pop().title, 'Linked');
  assert.equal(E.calls.filter(c => c === 'POST /v1/link/redeem').length, 1, 'one redeem, sent only after both answers');
});

test('crafted link: Cancel changes nothing, and the same link refused later on another account', async () => {
  const { E, me } = twoAccounts(0, 12000);
  const attacker = E.player('Sneaky', 10, ['trip-sheet']);
  const tok = E.mint(attacker, 'blinko', 'trip-sheet');
  const { links, sheet, shown } = flow(E, ['Cancel']);
  assert.equal(await links.accept(tok), false);
  assert.ok(sheet.screens[0].text.some(t => /Sneaky/.test(t)));
  assert.equal(E.players[me].points, 12000); assert.equal(E.players[attacker].points, 10);
  assert.ok(!E.calls.includes('POST /v1/link/redeem'));
  assert.match(shown.pop().body, /Nothing changed/);
  E.session.pid = E.player('Other', 5); E.session.identity = E.identity(E.session.pid, 'blinko');
  assert.equal(await flow(E, []).links.accept(tok), false);
  const other = flow(E, []); await other.links.accept(tok);
  assert.match(other.shown.pop().body, /already opened on another account/);
});

test('expired, reused, wrong-app and broken links get plain words', async () => {
  const { E, trip } = twoAccounts(4000, 0);
  const late = E.mint(trip, 'blinko', 'trip-sheet'); E.now += 6 * 60000;
  let f = flow(E, []); assert.equal(await f.links.accept(late), false); assert.match(f.shown.pop().body, /expired or was already used/);
  const ok = E.mint(trip, 'blinko', 'trip-sheet');
  f = flow(E, ['LINK ACCOUNTS']); assert.equal(await f.links.accept(ok), true, 'nothing here yet: one confirm is enough');
  f = flow(E, ['LINK ACCOUNTS']); assert.equal(await f.links.accept(ok), false); assert.match(f.shown.pop().body, /expired or was already used/);
  const forTrip = E.mint(trip, 'trip-sheet', 'blinko');
  f = flow(E, []); assert.equal(await f.links.accept(forTrip), false); assert.match(f.shown.pop().body, /made for another app/);
  f = flow(E, []); assert.equal(await f.links.accept('bad'), false); assert.match(f.shown.pop().title, /Link not complete/);
});

test('a guest gets an empty account first, so the link has something to join', async () => {
  const E = fakeEngine();
  const trip = E.player('Driver Dee', 4000, ['trip-sheet']);
  const f = flow(E, ['LINK ACCOUNTS']);
  assert.equal(await f.links.accept(E.mint(trip, 'blinko', 'trip-sheet')), true);
  assert.equal(E.session.pid, trip);
});

test('Link apps: the list with UNLINK (not this game), LINK TRIP SHEET opens Trip Sheet with the token after #, SHOW A SIGN-IN CODE', async () => {
  const { E, me } = twoAccounts(0, 500);
  let f = flow(E, ['LINK TRIP SHEET']);
  await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  const s = f.sheet.screens[0];
  assert.equal(s.title, 'Link apps');
  assert.ok(s.text.some(t => /Linked to this account/.test(t)));
  assert.ok(s.buttons['SHOW A SIGN-IN CODE'] && s.buttons.Close);
  assert.equal(f.opened.length, 1);
  assert.match(f.opened[0], /^https:\/\/trip-sheet-app\.pages\.dev\/#link=lt_[A-Za-z0-9_-]{43}$/);
  assert.equal(E.tokens[decodeURIComponent(f.opened[0].split('#link=')[1])].forApp, 'trip-sheet');
  const web = E.identity(me, 'trip-sheet', 'web');
  await f.links.unlink({ id: web, app: 'trip-sheet', client: 'web' });
  assert.notEqual(E.ids[web].pid, me, 'the unlinked app is its own new account');
  assert.equal(f.shown.find(x => x.title === 'Unlinked').body, 'Trip Sheet (web) is no longer on this account.');
  f = flow(E, ['SHOW A SIGN-IN CODE']); await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  assert.deepEqual(f.shown[0], { code: true });
});

test('Link apps: this game first, then by last use with the date; no LINK TRIP SHEET once Trip Sheet is linked', async () => {
  const { E, me } = twoAccounts(0, 500);
  const at = d => new Date(Date.UTC(2026, 11, d, 15)).toISOString();
  const old = E.identity(me, 'blinko', 'web'); Object.assign(E.ids[old], { linkedAt: at(20) });                         // added, never used again
  const mid = E.identity(me, 'blinko', 'web'); Object.assign(E.ids[mid], { linkedAt: at(19), lastUsedAt: at(21) });
  const ts = E.identity(me, 'trip-sheet', 'web'); Object.assign(E.ids[ts], { linkedAt: at(21), lastUsedAt: at(22) });
  Object.assign(E.ids[E.session.identity], { linkedAt: at(18), lastUsedAt: at(22) });
  const f = flow(E, ['Close'], { now: () => Date.parse(at(22)) });
  await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  const s = f.sheet.screens[0];
  const list = s.text.find(t => /Trip Sheet\s+web/.test(t)) || '';
  const order = [...list.matchAll(/(Giddy\u2019s Blinko|Trip Sheet)\s+web\s+(used today|used Dec \d+|added Dec \d+, not used since)/g)].map(m => m[1] + ' ' + m[2]);
  assert.deepEqual(order, ['Giddy\u2019s Blinko used today', 'Trip Sheet used today', 'Giddy\u2019s Blinko used Dec 21', 'Giddy\u2019s Blinko added Dec 20, not used since'], list);
  assert.ok(!s.buttons['LINK TRIP SHEET'], 'Trip Sheet is linked already');
  assert.ok(s.text.some(t => /Trip Sheet is linked/.test(t)));
  assert.ok(s.buttons['SHOW A SIGN-IN CODE']);
});

test('a saved key the engine could not check just now is not a guest: no account answer, and a sign-in code is never redeemed on top of it', async () => {
  const { E, trip } = twoAccounts(4000, 0);
  E.session.pid = null;                                     // the engine didn't answer: not signed in, but this phone keeps its key
  const f = flow(E, [], { hasKey: () => true });
  const before = Object.keys(E.ids).length;
  assert.deepEqual(await f.links.account(), { id: null, progress: false, unknown: true });
  assert.deepEqual(await f.links.signIn(E.code(trip)), { ok: false, reason: 'offline' });
  assert.equal(Object.keys(E.ids).length, before, 'no second identity added to the account');
  const guest = flow(E, [], { hasKey: () => false });       // a real guest (no key) still signs in with the code
  assert.deepEqual(await guest.links.account(), { id: null, progress: false });
});

test('SHOW A CODE FOR TRIP SHEET: the code and how to use it, then once Trip Sheet takes it the game says where it went', async () => {
  const { E, trip, me } = twoAccounts(4000, 500);
  const f = flow(E, ['SHOW A CODE FOR TRIP SHEET'], { joinPollMs: 5 });
  await f.links.sheet(); await new Promise(r => setTimeout(r, 20));
  assert.equal(E.joinCodes, 1);
  const s = f.sheet.screens[1];
  assert.equal(s.title, 'Code for Trip Sheet');
  assert.ok(s.text.some(t => /open Giddy\u2019s points and tap Enter a code from Giddy\u2019s Blinko/.test(t)));
  assert.ok(s.text.some(t => t === 'ABCD-EF23'), s.text.join(' | '));
  assert.ok(s.text.some(t => /Only type it in your own Trip Sheet/.test(t)));
  assert.ok(s.buttons.COPY && s.buttons.Close);
  E.session.pid = trip;                                     // Trip Sheet typed the code: this game's session is on Trip Sheet's account now
  await new Promise(r => setTimeout(r, 40));
  const done = f.shown.find(x => x.title === 'Linked to Trip Sheet');
  assert.ok(done, JSON.stringify(f.shown));
  assert.match(done.body, /Driver Dee\u2019s account now \(ending /);
  assert.ok(me);
});

test('no SHOW A CODE once Trip Sheet is linked, and joinCodes: false turns it off', async () => {
  const { E, me } = twoAccounts(0, 500);
  let f = flow(E, ['Close'], { joinCodes: false });
  await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  assert.ok(!f.sheet.screens[0].buttons['SHOW A CODE FOR TRIP SHEET']);
  E.identity(me, 'trip-sheet', 'web');
  f = flow(E, ['Close']);
  await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  assert.ok(!f.sheet.screens[0].buttons['SHOW A CODE FOR TRIP SHEET']);
});

// ---- follow the host: Blinko inside Trip Sheet uses Trip Sheet's account ----

test('account hand-offs (link, account_query, sign_in) are taken only from Trip Sheet\u2019s own addresses', async () => {
  const run = async origin => {
    const f = frame(origin), asked = [], links = [];
    const host = { account: async () => { asked.push('account'); return { id: 'p9', progress: false }; }, signIn: async c => { asked.push('sign_in ' + c); return { ok: true }; } };
    GB.FrameBridge.connect(f.win, () => {}, () => {}, { hosts: ['https://app.trip-sheet.com', 'https://*.giddys.ca'], identityHosts: ['https://app.trip-sheet.com'], host, link: t => links.push(t) });
    f.deliver({ target: 'giddys-blinko', type: 'account_query' }, origin);
    f.deliver({ target: 'giddys-blinko', type: 'sign_in', code: 'ABC234' }, origin);
    f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, origin);
    await new Promise(r => setTimeout(r, 5));
    return { asked, links, sent: f.posted.map(p => p[0].type) };
  };
  const site = await run('https://shop.giddys.ca');   // may frame the game, but may not hand it an account
  assert.deepEqual(site, { asked: [], links: [], sent: [] });
  const ts = await run('https://app.trip-sheet.com');
  assert.deepEqual(ts.asked, ['account', 'sign_in ABC234']);
  assert.deepEqual(ts.links, [TOKEN]);
  assert.deepEqual(ts.sent.sort(), ['account', 'sign_in_result']);
});

test('inside Trip Sheet: a guest takes Trip Sheet\u2019s sign-in code with nothing to type, and says which account it is on', async () => {
  const E = fakeEngine();
  const trip = E.player('Driver Dee', 4000, ['trip-sheet']);
  const f = flow(E, []);
  assert.deepEqual(await f.links.account(), { id: null, progress: false });
  assert.deepEqual(await f.links.signIn(E.code(trip)), { ok: true, reason: null });
  assert.equal(E.session.pid, trip, 'the game is on Trip Sheet\u2019s account');
  assert.equal(E.taken.playerKey, 'code-key'); assert.equal(E.after, 1);
  assert.equal(f.sheet.screens.length + f.shown.length, 0, 'no screen, nothing to type');
  assert.equal((await f.links.account()).id, trip);
});

test('inside Trip Sheet: an empty game account is swapped; one with points is never swapped (the link confirm is for that)', async () => {
  let { E, trip } = twoAccounts(4000, 0);
  assert.deepEqual(await flow(E, []).links.signIn(E.code(trip)), { ok: true, reason: null });
  assert.equal(E.session.pid, trip);
  ({ E, trip } = twoAccounts(4000, 900));
  const me = E.session.pid, code = E.code(trip);
  assert.deepEqual(await flow(E, []).links.signIn(code), { ok: false, reason: 'has_progress' });
  assert.equal(E.session.pid, me, 'still its own account');
  assert.ok(!E.codes[code].used, 'the code was not even sent');
  assert.deepEqual(await flow(E, []).links.signIn('nope'), { ok: false, reason: 'bad_code' });
});

test('followHost off: the game answers no account questions', () => {
  GB.LinkHash.host = null;
  const E = fakeEngine();
  flow(E, [], { followHost: false });
  assert.equal(GB.LinkHash.host, null);
  flow(E, []);
  assert.ok(GB.LinkHash.host && typeof GB.LinkHash.host.signIn === 'function');
  GB.LinkHash.host = null;
});

// ---- wired into the engine host, with the game's own settings ----

test('the engine host wires the link screens: LINK TRIP SHEET opens Trip Sheet\u2019s web copy, and the host answers Trip Sheet', async () => {
  vm.runInThisContext(fs.readFileSync(path.join(root, 'src/engineHost.js'), 'utf8'), { filename: 'src/engineHost.js' });
  const opened = [], calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url), route = `${init.method} ${u.pathname}`; calls.push(route);
    const ok = b => ({ ok: true, status: 200, json: async () => b });
    if (route === 'POST /v1/players') return ok({ playerId: 'p1', playerKey: 'k1', accessToken: 'a1', refreshToken: 'r1', me: { profile: { id: 'p1', name: 'Me', points: 0 } } });
    if (route === 'POST /v1/link/token') return ok({ token: TOKEN, for: 'trip-sheet' });
    if (route === 'GET /v1/me') return ok({ profile: { id: 'p1', name: 'Me', points: 0 } });
    return ok({ tickets: [], items: [] });
  };
  const store = {}, game = { setProfile() {}, setUnlocked() {}, setThemes() {}, setCharacterPrices() {} };
  const host = GB.EngineHost.create({ fetch, storage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, openUrl: u => opened.push(u),
    ui: { show: async () => true, confirm: async () => true, prompt: async () => null }, setTimeout: () => 0 });
  host.attach(game);
  host.options.onAction('sign-in', { provider: 'new' });
  for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r));
  await host.api.links.linkOut('trip-sheet');
  assert.deepEqual(opened, ['https://app.trip-sheet.com/#link=' + TOKEN]);
  assert.deepEqual(await GB.LinkHash.host.account(), { id: 'p1', progress: false });
  host.stop(); GB.LinkHash.host = null;
});

test('Link apps: the email sign-in shows as "Email sign-in" with no UNLINK, and an old list\u2019s tap on it changes nothing (Jan 1)', async () => {
  const { E, me } = twoAccounts(0, 500);
  const mail = E.identity(me, 'trip-sheet', 'web'); E.ids[mail].provider = 'account';   // the email sign-in, first used in Trip Sheet
  const phone = E.identity(me, 'blinko', 'android');
  const f = flow(E, ['Close']);
  await f.links.sheet(); await new Promise(r => setTimeout(r, 10));
  const s = f.sheet.screens[0];
  const list = s.text.join(' ');
  assert.match(list, /Email sign-in\s+first used in Trip Sheet/);
  const mailRow = list.slice(list.indexOf('Email sign-in'));
  assert.match(mailRow, /^Email sign-in\s+first used in Trip Sheet(\s+used [^U]*)?\s*Stays/, 'a plain tag, no UNLINK button, on the email row');
  assert.ok(s.text.some(t => /Your email sign-in stays on this account/.test(t)));
  await f.links.unlink({ id: mail, provider: 'account', app: 'trip-sheet', client: 'web' });
  assert.equal(E.ids[mail].pid, me, 'the email stays on the account');
  assert.ok(!f.shown.some(x => x.title === 'Unlinked'));
  await f.links.unlink({ id: phone, provider: 'player-key', app: 'blinko', client: 'android' });
  assert.notEqual(E.ids[phone].pid, me, 'an app key still unlinks');
});

test('the installed Trip Sheet app (https://localhost, capacitor://localhost) may hand the drawer\u2019s Blinko its account (Jan 2)', async () => {
  const ids = GB.CONFIG.links.identityHosts;
  assert.ok(ids.includes('https://localhost') && ids.includes('capacitor://localhost'));
  assert.ok(!ids.some(h => /giddys|ofidcrypt|\*/.test(h)), 'still no website or wildcard may hand over an account');
  for (const origin of ['https://localhost', 'capacitor://localhost']) {
    const f = frame(origin), links = [];
    GB.FrameBridge.connect(f.win, () => {}, () => {}, { hosts: GB.CONFIG.links.frameHosts || GB.CONFIG.frameHosts, link: t => links.push(t) });
    f.deliver({ target: 'giddys-blinko', type: 'link', token: TOKEN }, origin);
    await new Promise(r => setTimeout(r, 5));
    assert.deepEqual(links, [TOKEN], origin);
  }
});
