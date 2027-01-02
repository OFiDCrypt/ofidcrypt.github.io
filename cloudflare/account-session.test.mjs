// The shared account (liquidity/account/session.js, Madden Jan 2, 2027: "one account", "minimum sign in requirements"):
// a sign-in is kept between visits, calls made together share one refresh, #acct=CODE from another of our sites signs in
// and leaves the address at once, goTo() carries the sign-in only to our own sites, and the website's points session
// (liquidity/points/site-session.js) counts the shared account as signed in with the points engine switched off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SIGN_IN = read('liquidity/account/sign-in.js'), SESSION = read('liquidity/account/session.js'), SITE = read('liquidity/points/site-session.js');

function load({ mem = {}, hash = '', answer, withSite = false, engine = () => ({ status: 503, body: {} }) } = {}) {
  const calls = [], went = [];
  let replaced = null;
  const win = {
    GIDDYS_SERVERS: { accounts: 'https://accounts.test', commerce: 'https://commerce.test', points: 'https://engine.test' },
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } },
    document: { documentElement: { dataset: {} }, addEventListener: () => {} },
    location: { host: 'www.ofidcrypt.com', hostname: 'www.ofidcrypt.com', href: 'https://www.ofidcrypt.com/pages/signup' + hash, pathname: '/pages/signup', search: '', hash, assign: (u) => went.push(u) },
    history: { state: null, replaceState: (s, t, u) => { replaced = u; } },
    addEventListener: () => {}, dispatchEvent: () => {}, CustomEvent: function (t, i) { this.detail = i.detail; },
    URL, setTimeout, clearTimeout,
    fetch: (url, init) => {
      const u = new URL(url);
      calls.push(`${init.method} ${u.host} ${u.pathname}`);
      const r = u.host === 'engine.test' ? engine(u.pathname) : answer(u.pathname, init);
      return new Promise((ok) => setTimeout(() => ok({ ok: r.status < 300, status: r.status, headers: { get: () => 'application/json' },
        json: () => Promise.resolve(r.body), text: () => Promise.resolve(JSON.stringify(r.body)) }), 3));
    },
  };
  vm.runInNewContext(SIGN_IN + '\n' + SESSION + (withSite ? '\n' + SITE : ''), { window: win });
  return { A: win.LiquidityAccountSession, S: win.LiquiditySiteSession, calls, mem, went, replaced: () => replaced };
}
const KEY = 'ofid.account';
const fresh = (n) => ({ status: 200, body: { accessToken: 'at_' + n, refreshToken: 'rt_' + n } });

test('a kept sign-in is renewed once for calls made together, and the new refresh token is kept', async () => {
  let n = 0;
  const p = load({ mem: { [KEY]: JSON.stringify({ refreshToken: 'rt_0' }) }, answer: (path) => (path === '/v1/auth/refresh' ? fresh(++n) : { status: 200, body: { ok: true } }) });
  assert.equal(await p.A.ready, true);
  await Promise.all([p.A.accounts('GET', '/v1/me/profile'), p.A.commerce('GET', '/v1/commerce/me/merchant'), p.A.accounts('GET', '/v1/me')]);
  assert.equal(p.calls.filter((c) => c.endsWith('/v1/auth/refresh')).length, 1, p.calls.join('\n'));
  assert.equal(JSON.parse(p.mem[KEY]).refreshToken, 'rt_1');
});

test('#acct=CODE leaves the address before anything is asked, then signs in', async () => {
  const code = 'ho_' + 'x'.repeat(40);
  const p = load({ hash: '#points&acct=' + code, answer: (path) => (path === '/v1/auth/handoff' ? fresh(1) : { status: 404, body: {} }) });
  assert.equal(p.replaced(), '/pages/signup#points');
  assert.equal(await p.A.ready, true);
  assert.deepEqual(p.calls, ['POST accounts.test /v1/auth/handoff']);
  assert.equal(p.A.signedIn(), true);
});

test('goTo carries the sign-in to our own sites only', async () => {
  const p = load({
    mem: { [KEY]: JSON.stringify({ refreshToken: 'rt_0' }) },
    answer: (path) => (path === '/v1/auth/refresh' ? fresh(1) : path === '/v1/auth/handoff/new' ? { status: 200, body: { code: 'ho_abc' } } : { status: 404, body: {} }),
  });
  await p.A.ready;
  p.A.goTo('https://example.com/x');
  p.A.goTo('https://shop.giddys.ca/#cart');
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(p.went, ['https://example.com/x', 'https://shop.giddys.ca/#cart&acct=ho_abc']);
});

test('signed out everywhere: the kept sign-in goes, even if the server can\u2019t be reached', async () => {
  const p = load({
    mem: { [KEY]: JSON.stringify({ refreshToken: 'rt_0' }) },
    answer: (path) => (path === '/v1/auth/refresh' ? fresh(1) : { status: 200, body: { signedOut: true, sessions: 3 } }),
  });
  await p.A.ready;
  assert.equal((await p.A.signOutAll()).sessions, 3);
  assert.equal(p.mem[KEY], undefined);
  assert.equal(p.A.signedIn(), false);
});

test('the website counts the shared account as signed in with the points engine off', async () => {
  const p = load({
    withSite: true,
    mem: { [KEY]: JSON.stringify({ refreshToken: 'rt_0' }) },
    answer: (path) => (path === '/v1/auth/refresh' ? fresh(1) : { status: 200, body: { token: 'et' } }),
  });
  await p.A.ready;
  assert.equal(p.S.signedIn(), true);
  const r = await p.S.call('GET', '/v1/me');
  assert.equal(r.status, 503, 'the engine answers for itself; the account stays signed in');
  assert.equal(p.S.signedIn(), true);
  p.S.signOut();
  assert.equal(p.A.signedIn(), false, 'signing out of the website signs out of the account too');
});
