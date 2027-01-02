// The website's points session (liquidity/points/site-session.js, the Daily Wheel's sign-in): one sign-in at a time, and the
// engine's sign-in limit said as that (Dec 28: a family on one Wi-Fi spent the network's sign-ins and read "did not answer").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../liquidity/points/site-session.js', import.meta.url), 'utf8');

function load(answer) {
  const mem = { 'lq:giddys-shop:account': JSON.stringify({ playerKey: 'pk_test', refreshToken: 'rt_test' }) };
  const calls = [];
  const win = {
    GIDDYS_SERVERS: { points: 'https://engine.test' },
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } },
    document: {},
    fetch: (url, init) => {
      const path = new URL(url).pathname;
      calls.push(`${init.method} ${path}`);
      const r = answer(path);
      return new Promise((ok) => setTimeout(() => ok({ status: r.status, text: () => Promise.resolve(JSON.stringify(r.body)) }), 5));
    },
  };
  vm.runInNewContext(SRC, { window: win });
  return { s: win.LiquiditySiteSession, calls, mem };
}

test('calls made together share one sign-in', async () => {
  const { s, calls } = load((p) => (p === '/v1/auth/refresh' ? { status: 200, body: { accessToken: 'at', refreshToken: 'rt2' } } : { status: 200, body: {} }));
  await Promise.all([s.call('GET', '/v1/me'), s.call('GET', '/v1/wheel'), s.call('GET', '/v1/me/apps')]);
  assert.deepEqual(calls.filter((c) => /\/v1\/auth\//.test(c)), ['POST /v1/auth/refresh'], JSON.stringify(calls));
});

test('the sign-in limit is said as that, and the card has words for it', () => {
  assert.match(SRC, /Too many sign-ins from this network\. Try again in a few minutes\./);
  assert.match(SRC, /r\.status === 429 \? 'rate_limited'/);
  assert.match(SRC, /r\.code === 'rate_limited' \? TOO_MANY/);
});

// ---- the one signed-in check and the sign-in carried across our sites (Dec 30) ----
function loadPage({ mem = {}, hash = '', answer = () => ({ status: 404, body: {} }) } = {}) {
  const calls = [], heard = [], clicks = [];
  let replaced = null;
  const win = {
    GIDDYS_SERVERS: { points: 'https://engine.test' },
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } },
    document: { addEventListener: (type, fn) => { if (type === 'click') clicks.push(fn); } },
    location: { host: 'www.ofidcrypt.com', hostname: 'www.ofidcrypt.com', href: 'https://www.ofidcrypt.com/wallet.html' + hash, pathname: '/wallet.html', search: '', hash },
    history: { state: null, replaceState: (s, t, u) => { replaced = u; } },
    addEventListener: () => {}, dispatchEvent: (e) => heard.push(e.detail), CustomEvent: function (type, init) { this.type = type; this.detail = init.detail; },
    URL, setTimeout, clearTimeout,
    fetch: (url, init) => {
      const path = new URL(url).pathname;
      calls.push({ m: init.method, path, body: init.body ? JSON.parse(init.body) : null });
      const r = answer(path);
      return Promise.resolve({ status: r.status, text: () => Promise.resolve(JSON.stringify(r.body)) });
    },
  };
  vm.runInNewContext(SRC, { window: win });
  return { s: win.LiquiditySiteSession, win, calls, heard, clicks, mem, replaced: () => replaced };
}
const KEY = 'lq:giddys-shop:account', FLAG = 'lq:giddys-shop:signed-in', ME = 'lq:giddys-shop:me';
const emailMe = { profile: { name: 'Madden' }, apps: [{ app: 'giddys-shop', provider: 'account' }] };

test('signed in = a key here and an email account (the flag, or the cached account shows one); a key alone is a guest', () => {
  assert.equal(loadPage().s.signedIn(), false);
  assert.equal(loadPage({ mem: { [KEY]: '{"playerKey":"pk"}' } }).s.signedIn(), false, 'a guest key');
  assert.equal(loadPage({ mem: { [KEY]: '{"playerKey":"pk"}', [FLAG]: '1' } }).s.signedIn(), true);
  assert.equal(loadPage({ mem: { [KEY]: '{"playerKey":"pk"}', [ME]: JSON.stringify(emailMe) } }).s.signedIn(), true, 'signed in on the Leaderboard via a linked app');
  assert.equal(loadPage({ mem: { [FLAG]: '1' } }).s.signedIn(), false, 'the flag without a key');
});

test('arriving with #signin=CODE: the code leaves the address at once, signs in, and the page hears it', async () => {
  const p = loadPage({
    hash: '#points&signin=AB12CD',
    answer: (path) => (path === '/v1/link/redeem' ? { status: 200, body: { accessToken: 'at', refreshToken: 'rt', playerKey: 'pk_new', me: emailMe } } : { status: 404, body: {} }),
  });
  assert.equal(p.replaced(), '/wallet.html#points', 'the code is out of the address before anything is asked');
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(p.calls.map((c) => [c.m, c.path, c.body && c.body.code]), [['POST', '/v1/link/redeem', 'AB12CD']]);
  assert.equal(JSON.parse(p.mem[KEY]).playerKey, 'pk_new');
  assert.equal(p.mem[FLAG], '1');
  assert.equal(p.s.signedIn(), true);
  assert.equal(p.heard.at(-1).signedIn, true, 'the window heard liquidity:account');
});

test('a browser already signed in ignores a carried code; a wrong-looking code is never sent', async () => {
  const p = loadPage({ hash: '#signin=AB12CD', mem: { [KEY]: '{"playerKey":"pk"}', [FLAG]: '1' } });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(p.calls.length, 0); assert.equal(p.replaced(), '/wallet.html');
  const q = loadPage({ hash: '#signin=../x' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(q.calls.length, 0);
});

test('a tap on a link to another of our sites, while signed in, carries a one-time code; other links are left alone', async () => {
  const p = loadPage({ mem: { [KEY]: JSON.stringify({ playerKey: 'pk', refreshToken: 'rt' }), [FLAG]: '1' }, answer: (path) => (
    path === '/v1/auth/refresh' ? {
      status: 200,
      body: { accessToken: 'at', refreshToken: 'rt2' },
    } : path === '/v1/link/code' ? { status: 201, body: { code: 'ZX98QW' } } : { status: 404, body: {} }) });
  const tap = (href) => {
    let stopped = false;
    const a = { href, target: '', hasAttribute: () => false };
    p.clicks[0]({ defaultPrevented: false, button: 0, target: { closest: () => a }, preventDefault: () => { stopped = true; } });
    return stopped;
  };
  assert.equal(tap('https://www.ofidcrypt.com/tokens.html'), false, 'same site: nothing to carry');
  assert.equal(tap('https://example.com/'), false, 'not ours');
  assert.equal(tap('https://blinko.giddys.ca/'), false, 'Blinko keeps its own linking');
  assert.equal(tap('https://giddys.ca/leaderboard.html#points'), true);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.win.location.href, 'https://giddys.ca/leaderboard.html#points&signin=ZX98QW');
});
