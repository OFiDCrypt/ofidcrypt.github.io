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
