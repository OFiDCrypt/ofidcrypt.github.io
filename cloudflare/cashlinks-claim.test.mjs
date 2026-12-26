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

// The links kept in the points engine (security review, Dec 26): the engine checks the answer and holds the link.
const ENGINE = { ENGINE_URL: 'https://engine.test' };
const ENGINE_LINK = 'https://kinnected-links.com/x/pay.html?id=engine';
const engineStandIn = ({ on = true, ids = ['giddy'], claim: answer = { ok: true, link: ENGINE_LINK }, status = 200, down = false } = {}) => {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), body: String(url).includes('/v1/') && init.body ? JSON.parse(init.body) : null });
    if (down) throw new Error('down');
    if (String(url).endsWith('/v1/cashlinks/status')) return new Response(JSON.stringify({ on, ids }), { status: 200 });
    if (String(url).endsWith('/v1/cashlinks/claim')) return new Response(JSON.stringify(answer), { status });
    if (String(url).startsWith('https://www.google.com/')) return new Response(JSON.stringify(good()), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  return { calls, fetcher };
};
const postEngine = async (body, env, stand) => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = stand.fetcher;
  try {
    const request = new Request('https://giddys.ca/api/cashlinks/claim', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify(body) });
    const res = await claim.onRequestPost({ request, env: { ASSETS, ...env } });
    return { status: res.status, body: await res.json() };
  } finally { globalThis.fetch = realFetch; }
};

await ok('engine holds the card: the answer goes to the engine once, and its link comes back', async () => {
  const stand = engineStandIn();
  const r = await postEngine({ id: 'giddy', token: 'tok' }, { ...SECRET, ...ENGINE }, stand);
  assert.equal(r.status, 200); assert.equal(r.body.link, ENGINE_LINK);
  assert.ok(!stand.calls.some(c => c.url.startsWith('https://www.google.com/')), 'the answer is not spent here');
  const sent = stand.calls.find(c => c.url.endsWith('/v1/cashlinks/claim')).body;
  assert.deepEqual(sent, { id: 'giddy', token: 'tok', remoteip: '203.0.113.9' });
});
await ok('engine refuses: no link, and a plain message', async () => {
  for (const [code, status] of [['failed_check', 403], ['wrong_site', 403], ['no_link', 404], ['check_unavailable', 502], ['not_set_up', 503], ['no_answer', 400]]) {
    const r = await postEngine({ id: 'giddy', token: 'tok' }, ENGINE, engineStandIn({ claim: { error: { code } }, status }));
    assert.equal(r.status, status, code); assert.equal(r.body.link, undefined); assert.equal(r.body.ok, false);
  }
  const odd = await postEngine({ id: 'giddy', token: 'tok' }, ENGINE, engineStandIn({ claim: { ok: true, link: 'javascript:alert(1)' } }));
  assert.equal(odd.status, 403); assert.equal(odd.body.link, undefined);
});
await ok('engine not answering claims yet, or not holding this card: the file and the check here, as before', async () => {
  for (const stand of [engineStandIn({ on: false }), engineStandIn({ ids: ['expb'] })]) {
    const r = await postEngine({ id: 'giddy', token: 'tok' }, { ...SECRET, ...ENGINE }, stand);
    assert.equal(r.status, 200); assert.equal(r.body.link, 'https://kinnected-links.com/x/pay.html?id=2');
    assert.ok(!stand.calls.some(c => c.url.endsWith('/v1/cashlinks/claim')), 'the engine is not asked to claim');
    assert.ok(stand.calls.some(c => c.url.startsWith('https://www.google.com/')), 'the answer is checked here');
  }
});
await ok('engine status helper reads only on, ids and this card', async () => {
  assert.equal(await claim.engineHas('giddy', {}, engineStandIn().fetcher), false);   // no ENGINE_URL
  assert.equal(await claim.engineHas('giddy', ENGINE, engineStandIn().fetcher), true);
  assert.equal(await claim.engineHas('giddy', ENGINE, engineStandIn({ on: false }).fetcher), false);
  assert.equal(await claim.engineHas('giddy', ENGINE, engineStandIn({ down: true }).fetcher), false);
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
