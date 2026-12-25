// Checks the server-side reCAPTCHA check for cash link claims (functions/api/cashlinks/claim.js)
// and that functions/_middleware.js takes the links out of the public cashlinks-data.json.
// Run: node cloudflare/cashlinks-claim.test.mjs   (no network: Google and the asset server are stand-ins)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadMiddleware } from './load-middleware.mjs';

const dir = mkdtempSync(join(tmpdir(), 'claim-'));
const load = async (rel, name) => {
  const copy = join(dir, name);
  writeFileSync(copy, readFileSync(new URL(rel, import.meta.url)));
  return import(copy);
};
const claim = await load('../functions/api/cashlinks/claim.js', 'claim.mjs');
const mw = await loadMiddleware();   // with the files it imports (load-middleware.mjs)

const DATA = [
  { id: 'expb', title: 'BOUNCY BALL', cashLink: 'https://kinnected-links.com/x/pay.html?id=1' },
  { id: 'giddy', title: 'GIDDY DOLLAR', cashLink: 'https://kinnected-links.com/x/pay.html?id=2' },
  { id: 'bad', title: 'BAD', cashLink: 'javascript:alert(1)' },
];
const ASSETS = {
  async fetch(req) {
    // Lenient on purpose (decodes, folds slashes, ignores case), so odd spellings of the address are tested too.
    const u = new URL(req.url);
    if (decodeURIComponent(u.pathname).replace(/\/{2,}/g, '/').toLowerCase() === '/cashlinks-data.json') return new Response(JSON.stringify(DATA), { headers: { 'Content-Type': 'application/json' } });
    return new Response('not found', { status: 404 });
  },
};

let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// A stand-in for Google's siteverify: records what it was sent and answers as told.
const google = (answer, status = 200) => {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, body: new URLSearchParams(init.body) }); return new Response(JSON.stringify(answer), { status }); };
  return { calls, fetcher };
};
const fresh = () => new Date().toISOString();
const SECRET = { RECAPTCHA_SECRET: 'test-secret-not-real' };

await ok('no secret set: refuses (fails closed) without asking Google', async () => {
  const g = google({ success: true, hostname: 'giddys.ca', challenge_ts: fresh() });
  const r = await claim.verifyToken('tok', {}, '', g.fetcher);
  assert.equal(r.ok, false); assert.equal(r.status, 503); assert.equal(g.calls.length, 0);
});
await ok('missing or junk answer: refused without asking Google', async () => {
  for (const t of [undefined, '', 42, 'x'.repeat(5000)]) {
    const g = google({ success: true, hostname: 'giddys.ca' });
    const r = await claim.verifyToken(t, SECRET, '', g.fetcher);
    assert.equal(r.ok, false); assert.equal(r.status, 400); assert.equal(g.calls.length, 0);
  }
});
await ok('good answer from giddys.ca: passes, and Google gets the secret, answer and visitor IP', async () => {
  const g = google({ success: true, hostname: 'giddys.ca', challenge_ts: fresh() });
  const r = await claim.verifyToken('tok', SECRET, '203.0.113.9', g.fetcher);
  assert.equal(r.ok, true);
  assert.equal(g.calls[0].url, 'https://www.google.com/recaptcha/api/siteverify');
  assert.equal(g.calls[0].body.get('secret'), 'test-secret-not-real');
  assert.equal(g.calls[0].body.get('response'), 'tok');
  assert.equal(g.calls[0].body.get('remoteip'), '203.0.113.9');
});
await ok('Google says no: refused', async () => {
  const g = google({ success: false, 'error-codes': ['timeout-or-duplicate'] });
  const r = await claim.verifyToken('tok', SECRET, '', g.fetcher);
  assert.equal(r.ok, false); assert.equal(r.status, 403);
});
await ok('Google turns down the secret: answers "not set up", not "tick the box again"', async () => {
  const r = await claim.verifyToken('tok', SECRET, '', google({ success: false, 'error-codes': ['invalid-input-secret'] }).fetcher);
  assert.equal(r.ok, false); assert.equal(r.status, 503); assert.equal(r.reason, 'bad secret');
});
await ok('solved on another site: refused', async () => {
  for (const hostname of ['ofidcrypt.com', 'evil.example', 'giddys.ca.evil.example', '', 'localhost']) {
    const g = google({ success: true, hostname, challenge_ts: fresh() });
    const r = await claim.verifyToken('tok', SECRET, '', g.fetcher);
    assert.equal(r.ok, false, hostname); assert.equal(r.reason, 'wrong site');
  }
});
await ok('RECAPTCHA_HOSTNAMES replaces the default list', async () => {
  const env = { ...SECRET, RECAPTCHA_HOSTNAMES: 'shop.giddys.ca, Giddys.ca' };
  assert.equal((await claim.verifyToken('t', env, '', google({ success: true, hostname: 'shop.giddys.ca', challenge_ts: fresh() }).fetcher)).ok, true);
  assert.equal((await claim.verifyToken('t', env, '', google({ success: true, hostname: 'www.giddys.ca', challenge_ts: fresh() }).fetcher)).ok, false);
});
await ok('answer solved over 5 minutes ago: refused', async () => {
  const old = new Date(Date.now() - 6 * 60 * 1000).toISOString();
  const r = await claim.verifyToken('tok', SECRET, '', google({ success: true, hostname: 'giddys.ca', challenge_ts: old }).fetcher);
  assert.equal(r.ok, false); assert.equal(r.reason, 'too old');
});
await ok('Google unreachable or erroring: refused', async () => {
  assert.equal((await claim.verifyToken('t', SECRET, '', async () => { throw new Error('down'); })).status, 502);
  assert.equal((await claim.verifyToken('t', SECRET, '', google({}, 500).fetcher)).status, 502);
});

// The whole endpoint, with Google stood in through the global fetch.
const post = async (body, env, answer) => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = google(answer).fetcher;
  try {
    const request = new Request('https://giddys.ca/api/cashlinks/claim', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const res = await claim.onRequestPost({ request, env: { ASSETS, ...env } });
    return { status: res.status, body: await res.json() };
  } finally { globalThis.fetch = realFetch; }
};
const good = () => ({ success: true, hostname: 'giddys.ca', challenge_ts: fresh() });

await ok('claim with a good answer gets that card\'s link', async () => {
  const r = await post({ id: 'giddy', token: 'tok' }, SECRET, good());
  assert.equal(r.status, 200); assert.equal(r.body.link, 'https://kinnected-links.com/x/pay.html?id=2');
});
await ok('claim with a failed answer gets no link', async () => {
  const r = await post({ id: 'giddy', token: 'tok' }, SECRET, { success: false });
  assert.equal(r.status, 403); assert.equal(r.body.link, undefined);
});
await ok('claim with no answer gets no link', async () => {
  const r = await post({ id: 'giddy' }, SECRET, good());
  assert.equal(r.status, 400); assert.equal(r.body.link, undefined);
});
await ok('claim from another site gets no link', async () => {
  const r = await post({ id: 'giddy', token: 'tok' }, SECRET, { success: true, hostname: 'evil.example', challenge_ts: fresh() });
  assert.equal(r.status, 403); assert.equal(r.body.link, undefined);
});
await ok('claim with no secret set gets no link', async () => {
  const r = await post({ id: 'giddy', token: 'tok' }, {}, good());
  assert.equal(r.status, 503); assert.equal(r.body.link, undefined);
});
await ok('unknown card, bad link or bad JSON: no link', async () => {
  assert.equal((await post({ id: 'nope', token: 'tok' }, SECRET, good())).status, 404);
  assert.equal((await post({ id: 'bad', token: 'tok' }, SECRET, good())).status, 404);
  assert.equal((await post('not json', SECRET, good())).status, 400);
  assert.equal((await post({ id: '', token: 'tok' }, SECRET, good())).status, 400);
});
await ok('GET on the endpoint: 405', async () => {
  assert.equal((await claim.onRequest()).status, 405);
});

// The middleware: the public file has no links, on every domain.
const get = async (address, method = 'GET') => {
  const request = new Request(address, { method });
  const res = await mw.onRequest({ request, env: { ASSETS }, next: async () => ASSETS.fetch(request) });
  return { status: res.status, text: method === 'HEAD' ? '' : await res.text() };
};
await ok('cashlinks-data.json loses its links on giddys.ca, pages.dev, coin and other domains', async () => {
  for (const a of ['https://giddys.ca/cashlinks-data.json', 'https://giddys-ofidcrypt.pages.dev/cashlinks-data.json', 'https://expb.ca/cashlinks-data.json',
    'https://blinko.giddys.ca/cashlinks-data.json', 'https://giddys.ca//cashlinks-data.json', 'https://giddys.ca/%63ashlinks-data.json', 'https://giddys.ca/CASHLINKS-DATA.JSON']) {
    const r = await get(a);
    assert.equal(r.status, 200, a);
    assert.ok(!r.text.includes('kinnected-links'), a);
    const cards = JSON.parse(r.text);
    assert.deepEqual(cards.map((c) => c.id), ['expb', 'giddy', 'bad'], a);
    assert.ok(cards.every((c) => !('cashLink' in c) && c.claim === 'server'), a);
  }
});
await ok('HEAD works and carries no body', async () => {
  const r = await get('https://giddys.ca/cashlinks-data.json', 'HEAD');
  assert.equal(r.status, 200);
});
await ok('withoutCashLinks keeps everything else and copes with odd input', async () => {
  assert.deepEqual(mw.withoutCashLinks([{ id: 'a', title: 'A', cashLink: 'x', extraClass: 'y' }]), [{ id: 'a', title: 'A', extraClass: 'y', claim: 'server' }]);
  assert.deepEqual(mw.withoutCashLinks({}), []);
});

console.log(`\n${passed} checks passed`);
