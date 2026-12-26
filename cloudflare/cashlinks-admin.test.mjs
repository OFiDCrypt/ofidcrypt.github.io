// Checks the cash links admin page (admin/cashlinks.html) and its server function (functions/admin/api/cashlinks), now that the
// links live in the points engine (security review, Dec 26). Nothing is fetched for real: Access, the engine and GitHub are stand-ins.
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
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', s => s.replace(/import \{ accessCheck, ADMIN_HOST \} from .*;/, "const ADMIN_HOST = 'admin.giddys.ca'; const accessCheck = async (req) => (req.headers.get('x-test-signed-in') ? { ok: true } : { ok: false, status: 401 });"));
copy('functions/admin/api/cashlinks/[[path]].js', 'fn/cashlinks.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const fn = await import(join(root, 'fn/cashlinks.mjs'));
const ADMIN = 'https://admin.giddys.ca';
const req = (path, { method = 'GET', body, signedIn = true, page } = {}) => new Request(ADMIN + path, { method, body, headers: { ...(signedIn ? { 'x-test-signed-in': '1' } : {}), ...(page ? { 'X-Cashlinks-Panel': '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' } });

await ok('server function: signed in only, changes only from the page, two routes, passed on to the engine', async () => {
  const seen = [];
  globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, access: opts.headers['X-Panel-Access'], body: opts.body }); return new Response('{"links":{},"claimsHere":true}', { status: 200 }); };
  const env = { ENGINE_URL: 'https://engine.example/' };
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks', { signedIn: false }), env, params: {} })).status, 401);
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks'), env, params: {} })).status, 200);
  assert.equal(seen[0].url, 'https://engine.example/v1/panel/cashlinks'); assert.equal(seen[0].method, 'GET');
  const body = '{"links":{"giddy":"https://kinnected-links.com/x"}}';
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks', { method: 'POST', body }), env, params: {} })).status, 403, 'not from the page');
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks', { method: 'POST', body, page: true }), env, params: {} })).status, 200);
  assert.equal(seen[1].url, 'https://engine.example/v1/panel/cashlinks'); assert.equal(seen[1].method, 'POST'); assert.equal(seen[1].body, body);
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks/other', { method: 'POST', body, page: true }), env, params: { path: ['other'] } })).status, 404);
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks', { method: 'DELETE', page: true }), env, params: {} })).status, 405);
  assert.equal((await fn.onRequest({ request: req('/admin/api/cashlinks', { method: 'POST', body: 'nope', page: true }), env, params: {} })).status, 400);
  assert.equal((await fn.onRequest({ request: new Request('https://giddys.ca/admin/api/cashlinks', { headers: { 'x-test-signed-in': '1' } }), env, params: {} })).status, 404, 'admin host only');
  assert.equal(seen.length, 2);
});

// ---------- the admin page's script, run with stand-ins for the page, the engine and GitHub ----------
const html = readFileSync(new URL('../admin/cashlinks.html', import.meta.url), 'utf8');
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
const FILE = [
  { id: 'giddy', ticker: 'GIDDY', title: 'GIDDY DOLLAR', imageSrc: 'g.webp', imageHref: '/tokens#giddy', cashLink: 'https://kinnected-links.com/x/pay.html?id=old-giddy' },
  { id: 'expb', ticker: 'EXPB', title: 'BOUNCY BALL', imageSrc: 'e.webp', imageHref: '/tokens#expb', cashLink: 'https://kinnected-links.com/x/pay.html?id=old-expb' },
];

function page({ engine = { links: {}, claimsHere: true }, engineDown = false, engineSaveFails = false } = {}) {
  const els = {}, calls = { engine: [], github: [] };
  const el = id => (els[id] ||= { id, value: '', checked: false, innerHTML: '', textContent: '', className: '', style: {}, disabled: false, classList: { add() {}, remove() {} }, appendChild() {}, querySelector: () => null });
  el('owner').value = 'OFiDCrypt'; el('repo').value = 'ofidcrypt.github.io'; el('branch').value = 'redesign'; el('path').value = 'cashlinks-data.json'; el('pat').value = 'github_pat_test';
  const store = new Map();
  const fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.startsWith('https://raw.githubusercontent.com/')) return new Response(JSON.stringify(FILE), { status: 200 });
    if (url.startsWith('/admin/api/cashlinks')) {
      calls.engine.push({ method: opts.method, headers: opts.headers, body: opts.body ? JSON.parse(opts.body) : null });
      if (engineDown) return new Response('{"error":"The points engine did not answer."}', { status: 502 });
      if (opts.method === 'POST') {
        if (engineSaveFails) return new Response('{"error":{"code":"bad_link","message":"the link for x must be a full https address"}}', { status: 400 });
        return new Response(JSON.stringify({ links: JSON.parse(opts.body).links, claimsHere: engine.claimsHere }), { status: 200 });
      }
      return new Response(JSON.stringify(engine), { status: 200 });
    }
    if (url.startsWith('https://api.github.com/repos/') && (!opts.method || opts.method === 'GET')) return new Response(JSON.stringify({ sha: 'abc' }), { status: 200 });
    if (url.startsWith('https://api.github.com/repos/') && opts.method === 'PUT') {
      const b = JSON.parse(opts.body);
      calls.github.push({ branch: b.branch, list: JSON.parse(decodeURIComponent(escape(atob(b.content)))) });
      return new Response('{}', { status: 200 });
    }
    throw new Error('unexpected fetch ' + url);
  };
  const ctx = {
    document: { getElementById: el, querySelectorAll: () => [], createElement: () => ({ style: {}, className: '', innerHTML: '' }) }, window: {}, fetch, console, setTimeout, atob, btoa, escape, unescape, encodeURIComponent, decodeURIComponent, Response, JSON,
    localStorage: { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    confirm: () => true, navigator: { clipboard: { writeText: async () => {} } },
  };
  vm.createContext(ctx);
  vm.runInContext(script, ctx);
  ctx.window.onload();
  return { ctx, calls, status: () => el('push-status').innerHTML, note: () => el('engine-note').textContent, tokens: () => vm.runInContext('tokensData', ctx) };
}

await ok('admin page: Load Live shows the engine\'s link for each card, and the file\'s until the first Submit moves it', async () => {
  const p = page({ engine: { links: { giddy: 'https://kinnected-links.com/x/pay.html?id=engine-giddy' }, claimsHere: true } });
  await p.ctx.loadLiveData();
  assert.deepEqual(p.tokens().map(t => t.cashLink), ['https://kinnected-links.com/x/pay.html?id=engine-giddy', 'https://kinnected-links.com/x/pay.html?id=old-expb']);
  assert.match(p.status(), /Latest cards and links loaded/);
  assert.match(p.note(), /answers claims/);
});

await ok('admin page: Submit saves the links to the engine first, then the cards to GitHub with no links in them', async () => {
  const p = page({ engine: { links: {}, claimsHere: true } });
  await p.ctx.loadLiveData();
  await p.ctx.pushToGitHub();
  const post = p.calls.engine.find(c => c.method === 'POST');
  assert.equal(post.headers['X-Cashlinks-Panel'], '1');
  assert.deepEqual(post.body.links, { giddy: FILE[0].cashLink, expb: FILE[1].cashLink });
  assert.deepEqual(p.calls.github.map(g => g.branch), ['redesign', 'cloudflare-domains']);
  for (const g of p.calls.github) {
    assert.ok(g.list.every(t => !('cashLink' in t)), 'no link in the public file');
    assert.deepEqual(g.list.map(t => t.title), ['GIDDY DOLLAR', 'BOUNCY BALL']);
  }
  assert.match(p.status(), /points engine only/);
});

await ok('admin page: while the engine does not answer claims yet, the links also stay in the file so the page keeps working', async () => {
  const p = page({ engine: { links: {}, claimsHere: false } });
  await p.ctx.loadLiveData();
  await p.ctx.pushToGitHub();
  assert.ok(p.calls.engine.some(c => c.method === 'POST'));
  assert.ok(p.calls.github.every(g => g.list.every(t => t.cashLink)), 'links kept in the file');
  assert.match(p.status(), /kept in the file until RECAPTCHA_SECRET/);
  assert.match(p.note(), /RECAPTCHA_SECRET is not set/);
});

await ok('admin page: engine down or a refused save changes nothing on GitHub', async () => {
  const down = page({ engineDown: true });
  await down.ctx.loadLiveData();
  assert.match(down.status(), /did not answer/);
  await down.ctx.pushToGitHub();
  assert.equal(down.calls.github.length, 0); assert.match(down.status(), /Press Load Live first/);

  const refused = page({ engineSaveFails: true });
  await refused.ctx.loadLiveData();
  await refused.ctx.pushToGitHub();
  assert.equal(refused.calls.github.length, 0); assert.match(refused.status(), /were not saved: the link for x must be a full https address/);
});

await ok('admin page: Submit before Load Live is refused', async () => {
  const p = page();
  await p.ctx.pushToGitHub();
  assert.equal(p.calls.engine.length, 0); assert.equal(p.calls.github.length, 0);
});

console.log(`\n${passed} checks passed`);
