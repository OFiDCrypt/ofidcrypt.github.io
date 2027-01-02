// Checks the cash links admin page (admin/cashlinks.html) and its server function (functions/admin/api/cashlinks): the links live in
// the points engine, and the server saves the cards file to GitHub with the site's own token, so the page holds no token.
// Nothing is fetched for real: Access, the engine and GitHub are stand-ins.
// Run: node cloudflare/cashlinks-admin.test.mjs
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// ---------- the server function ----------
const root = mkdtempSync(join(tmpdir(), 'cashadmin-'));
const copy = (from, to, edit = s => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', s => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('x-test-signed-in') ? { ok: true } : { ok: false, status: 401 });"));
copy('cloudflare/functions-lib/github.js', 'lib/github.mjs');
copy('functions/admin/api/cashlinks/[[path]].js', 'fn/cashlinks.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const fn = await import(join(root, 'fn/cashlinks.mjs'));
const ADMIN = 'https://admin.giddys.ca';
const ENV = { ENGINE_URL: 'https://engine.example/', BLOG_GITHUB_TOKEN: 'site-token' };
const req = (path, { method = 'GET', body, signedIn = true, page } = {}) => new Request(ADMIN + path, { method, body, headers: { ...(signedIn ? { 'x-test-signed-in': '1' } : {}), ...(page ? { 'X-Cashlinks-Panel': '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' } });
const FILE = [
  { id: 'giddy', ticker: 'GIDDY', title: 'GIDDY DOLLAR', imageSrc: 'g.webp', imageHref: '/tokens#giddy', cashLink: 'https://kinnected-links.com/x/pay.html?id=old-giddy' },
  { id: 'expb', ticker: 'EXPB', title: 'BOUNCY BALL', imageSrc: 'e.webp', imageHref: 'bouncyball.html', cashLink: 'https://kinnected-links.com/x/pay.html?id=old-expb', extraClass: 'wide' },
];
const enc = (o) => Buffer.from(JSON.stringify(o, null, 2) + '\n').toString('base64');
const dec = (b) => JSON.parse(Buffer.from(b, 'base64').toString('utf8'));

// A stand-in for the points engine and GitHub; records each call.
function world({ claimsHere = true, engineLinks = {}, engineDown = false, engineRefuses = false, githubRefuses = [] } = {}) {
  const calls = { engine: [], read: [], write: [] };
  const files = { redesign: { content: enc(FILE), sha: 'sha-r' }, 'cloudflare-domains': { content: enc(FILE), sha: 'sha-c' } };
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.startsWith('https://engine.example/')) {
      calls.engine.push({ method: opts.method, access: opts.headers['X-Panel-Access'], body: opts.body ? JSON.parse(opts.body) : null });
      if (engineDown) throw new Error('down');
      if (opts.method === 'POST') {
        if (engineRefuses) return new Response('{"error":{"code":"bad_link","message":"the link for x must be a full https address"}}', { status: 400 });
        return new Response(JSON.stringify({ links: JSON.parse(opts.body).links, claimsHere }), { status: 200 });
      }
      return new Response(JSON.stringify({ links: engineLinks, claimsHere }), { status: 200 });
    }
    if (url.startsWith('https://api.github.com/repos/OFiDCrypt/ofidcrypt.github.io/contents/cashlinks-data.json')) {
      assert.equal(opts.headers.Authorization, 'Bearer site-token');
      if (!opts.method || opts.method === 'GET') {
        const branch = decodeURIComponent(new URL(url).searchParams.get('ref'));
        calls.read.push(branch);
        const f = files[branch];
        return f ? new Response(JSON.stringify(f), { status: 200 }) : new Response('{}', { status: 404 });
      }
      const b = JSON.parse(opts.body);
      if (githubRefuses.includes(b.branch)) return new Response('{"message":"no"}', { status: 403 });
      calls.write.push({ branch: b.branch, sha: b.sha, message: b.message, list: dec(b.content) });
      files[b.branch] = { content: b.content, sha: 'new' };
      return new Response('{"content":{"sha":"new"}}', { status: 200 });
    }
    throw new Error('unexpected fetch ' + url);
  };
  return calls;
}
const call = (r) => fn.onRequest({ request: r, env: ENV, params: {} });
const post = (body) => call(req('/admin/api/cashlinks', { method: 'POST', body: JSON.stringify(body), page: true }));

await ok('server: signed in only, changes only from the page, admin host only, one route, no token no service', async () => {
  const calls = world();
  assert.equal((await call(req('/admin/api/cashlinks', { signedIn: false }))).status, 401);
  assert.equal((await call(req('/admin/api/cashlinks', { method: 'POST', body: '{"cards":[]}' }))).status, 403, 'not from the page');
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks/other'), env: ENV, params: { path: ['other'] } })).status, 404);
  assert.equal((await call(req('/admin/api/cashlinks', { method: 'DELETE', page: true }))).status, 405);
  assert.equal((await call(new Request('https://giddys.ca/admin/api/cashlinks', { headers: { 'x-test-signed-in': '1' } }))).status, 404);
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks'), env: { ENGINE_URL: ENV.ENGINE_URL }, params: {} })).status, 503);
  assert.equal(calls.engine.length + calls.read.length + calls.write.length, 0);
});

await ok('server: Load Live gives the file\'s cards with the engine\'s link, else the file\'s own', async () => {
  world({ engineLinks: { giddy: 'https://kinnected-links.com/x/pay.html?id=engine-giddy' } });
  const r = await call(req('/admin/api/cashlinks'));
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.deepEqual(d.cards.map(c => c.cashLink), ['https://kinnected-links.com/x/pay.html?id=engine-giddy', FILE[1].cashLink]);
  assert.equal(d.claimsHere, true);
});

await ok('server: Submit saves the links to the engine first, then the cards on both branches with no links in them', async () => {
  const calls = world();
  const r = await post({ cards: FILE });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { claimsHere: true, saved: ['redesign', 'cloudflare-domains'], failed: [] });
  assert.deepEqual(calls.engine[0].body, { links: { giddy: FILE[0].cashLink, expb: FILE[1].cashLink } });
  assert.deepEqual(calls.write.map(w => [w.branch, w.sha]), [['redesign', 'sha-r'], ['cloudflare-domains', 'sha-c']]);
  for (const w of calls.write) {
    assert.ok(w.list.every(t => !('cashLink' in t)), 'no link in the public file');
    assert.equal(w.list[1].imageHref, '/tokens#expb', 'old page moved to the tokens page section');
    assert.equal(w.list[1].extraClass, 'wide');
    assert.match(w.message, /^Update via CashLinks Manager/);
  }
});

await ok('server: while the engine does not answer claims yet, the links stay in the file', async () => {
  const calls = world({ claimsHere: false });
  await post({ cards: FILE });
  assert.ok(calls.write.every(w => w.list.every(t => t.cashLink)));
});

await ok('server: a refused or failed engine save changes nothing on GitHub; bad cards are refused before anything', async () => {
  let calls = world({ engineRefuses: true });
  let r = await post({ cards: FILE });
  assert.equal(r.status, 400); assert.match((await r.json()).error, /were not saved: the link for x must be a full https address/);
  assert.equal(calls.write.length, 0);
  calls = world({ engineDown: true });
  r = await post({ cards: FILE });
  assert.equal(r.status, 502); assert.equal(calls.write.length, 0);
  calls = world();
  for (const cards of [[], [{ id: 'Bad ID' }], [{ id: 'a' }, { id: 'a' }], 'x']) assert.equal((await post({ cards })).status, 400);
  assert.equal((await call(req('/admin/api/cashlinks', { method: 'POST', body: 'nope', page: true }))).status, 400);
  assert.equal(calls.engine.length + calls.write.length, 0);
});

await ok('server: one branch refusing is reported, the other still saved; main is never written', async () => {
  const calls = world({ githubRefuses: ['cloudflare-domains'] });
  const d = await (await post({ cards: FILE })).json();
  assert.deepEqual([d.saved, d.failed], [['redesign'], ['cloudflare-domains']]);
  assert.ok(!calls.write.some(w => w.branch === 'main'));
});

// ---------- the admin page (admin/cashlinks.html + admin/cashlinks.js), with a stand-in for its server function ----------
const html = readFileSync(new URL('../admin/cashlinks.html', import.meta.url), 'utf8');
const pageJs = readFileSync(new URL('../admin/cashlinks.js', import.meta.url), 'utf8');
const commonJs = readFileSync(new URL('../admin/admin-common.js', import.meta.url), 'utf8');

await ok('admin page: no token box and nothing sent to GitHub from the page; values are written as text', async () => {
  for (const src of [html, pageJs]) assert.doesNotMatch(src, /id="pat"|Personal Access Token|api\.github\.com|raw\.githubusercontent/);
  assert.doesNotMatch(pageJs, /innerHTML/);
  assert.doesNotMatch(html, /onclick=/);
});

function page({ answer = { cards: FILE, links: {}, claimsHere: true }, down = false, saveAnswer } = {}) {
  const els = {}, sent = [];
  const node = (id = '') => ({
    id, value: '', textContent: '', className: '', disabled: false, children: [], listeners: {},
    addEventListener(type, fn) { this.listeners[type] = fn; },
    append(...kids) { this.children.push(...kids); }, replaceChildren() { this.children = []; },
    get lastElementChild() { return this.children[this.children.length - 1]; },
    querySelector() { return node(); }, closest() { return node(); }, scrollIntoView() {}, focus() {},
  });
  const el = id => (id === 'confirm' ? null : (els[id] ||= node(id)));
  const store = new Map([['ofid_updater_config', '{"pat":"github_pat_old"}']]);
  const fetch = async (url, opts = {}) => {
    assert.equal(String(url), '/admin/api/cashlinks');
    sent.push({ method: opts.method, headers: opts.headers, body: opts.body ? JSON.parse(opts.body) : null });
    if (down) return new Response('{"error":"The points engine did not answer: down"}', { status: 502 });
    if (opts.method === 'POST') return saveAnswer || new Response('{"claimsHere":true,"saved":["redesign","cloudflare-domains"],"failed":[]}', { status: 200 });
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  const ctx = {
    document: { readyState: 'complete', getElementById: el, querySelector: () => null, createElement: () => node() }, fetch, console, setTimeout, Response, JSON,
    localStorage: { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    navigator: { clipboard: { writeText: async () => {} } },
  };
  ctx.window = ctx;
  ctx.confirm = () => true;   // confirmChange falls back to confirm() without the dialog
  vm.createContext(ctx);
  vm.runInContext(commonJs, ctx);
  vm.runInContext(pageJs, ctx);
  const A = ctx.CashLinksAdmin;
  return { load: A.load, save: A.save, sent, store, status: () => el('status').textContent, note: () => el('engine-note').textContent, tokens: () => A.cards() };
}

await ok('admin page: an old saved token is cleared; Load live shows the server\'s cards', async () => {
  const p = page();
  assert.equal(p.store.has('ofid_updater_config'), false);
  await p.load();
  assert.deepEqual(p.tokens().map(t => t.id), ['giddy', 'expb']);
  assert.match(p.status(), /Latest cards and links loaded/);
  assert.match(p.note(), /answers claims/);
});

await ok('admin page: Save sends the cards to its server function with the page header, and reports both branches', async () => {
  const p = page();
  await p.load();
  await p.save();
  const post = p.sent.find(s => s.method === 'POST');
  assert.equal(post.headers['X-Cashlinks-Panel'], '1');
  assert.deepEqual(post.body.cards.map(c => c.id), ['giddy', 'expb']);
  assert.match(p.status(), /Saved.*points engine only.*redesign and cloudflare-domains/);
});

await ok('admin page: Save before Load live, or with the server down, saves nothing and says why', async () => {
  const p = page();
  await p.save();
  assert.equal(p.sent.length, 0); assert.match(p.status(), /Press Load live first/);
  const d = page({ down: true });
  await d.load();
  assert.match(d.status(), /Could not load the cards: The points engine did not answer/);
  await d.save();
  assert.equal(d.sent.filter(s => s.method === 'POST').length, 0);
  const half = page({ saveAnswer: new Response('{"claimsHere":true,"saved":["redesign"],"failed":["cloudflare-domains"]}', { status: 200 }) });
  await half.load();
  await half.save();
  assert.match(half.status(), /not to cloudflare-domains/);
});

console.log(`\n${passed} checks passed`);
