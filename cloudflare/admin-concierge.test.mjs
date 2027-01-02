// The Concierge review queue's server function (functions/admin/api/concierge): only its own routes pass, with well-formed ids,
// and a photo is passed on only as a picture. Run: node --test cloudflare/admin-concierge.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// The function and its shared library as modules, with a stand-in for Cloudflare Access (as cloudflare/admin-team.test.mjs does)
const root = mkdtempSync(join(tmpdir(), 'admin-concierge-'));
const copy = (from, to, edit = (s) => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
copy('functions/admin/api/concierge/[[path]].js', 'fn/concierge.mjs', (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const fn = await import(join(root, 'fn/concierge.mjs'));
const { routeFor } = fn;

const ID = '11111111-2222-4333-8444-555555555555', PID = '66666666-7777-4888-9999-aaaaaaaaaaaa';

test('the queue, options, one request, a photo and the four decisions pass; nothing else does', () => {
  assert.deepEqual(routeFor('GET', []), { path: '/v1/concierge/staff/requests?show=waiting' });
  assert.deepEqual(routeFor('GET', [], '?show=closed'), { path: '/v1/concierge/staff/requests?show=closed' });
  assert.equal(routeFor('GET', [], '?show=everything'), null);
  assert.deepEqual(routeFor('GET', ['options']), { path: '/v1/concierge/staff/options' });
  assert.deepEqual(routeFor('GET', [ID]), { path: `/v1/concierge/staff/requests/${ID}` });
  assert.deepEqual(routeFor('GET', [ID, 'photos', PID]), { path: `/v1/concierge/staff/requests/${ID}/photos/${PID}`, photo: true });
  for (const a of ['ask', 'decline', 'offer', 'test']) assert.deepEqual(routeFor('POST', [ID, a]), { path: `/v1/concierge/staff/requests/${ID}/${a}` });
  assert.equal(routeFor('POST', [ID, 'delete']), null);
  assert.equal(routeFor('GET', ['not-an-id']), null);
  assert.equal(routeFor('GET', [ID, 'photos', '../x']), null);
  assert.equal(routeFor('DELETE', [ID]), null);
  assert.equal(routeFor('POST', [ID, 'ask', 'more']), null);
});

test('the page sends its own change header and writes customer words as text only', () => {
  const js = readFileSync(new URL('../admin/concierge.js', import.meta.url), 'utf8');
  assert.match(js, /api\('\/admin\/api\/concierge', 'X-Concierge-Panel'\)/);
  assert.doesNotMatch(js, /innerHTML/);
  const fn = readFileSync(new URL('../functions/admin/api/concierge/[[path]].js', import.meta.url), 'utf8');
  assert.match(fn, /adminGate\(request, env, 'X-Concierge-Panel'\)/);
  assert.match(fn, /image\\\/\(jpeg\|png\|webp\)/);
});

test('calls go on to Commerce with the sign-in; changes only from the page; photos only as pictures', async () => {
  const ADMIN = 'https://admin.giddys.ca', env = { COMMERCE_URL: 'https://commerce.test' };
  const token = `h.${Buffer.from(JSON.stringify({ email: 'madden@example.com' })).toString('base64url')}.s`;
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), method: opts.method || 'GET', access: (opts.headers || {})['X-Panel-Access'] });
    if (String(url).includes('/photos/')) return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'Content-Type': String(url).endsWith('aaaa') ? 'image/jpeg' : 'text/html' } });
    return Response.json({ status: 'needs_info' });
  };
  const go = (path, { method = 'GET', page = true, body } = {}) => fn.onRequest({ env, params: { path: path.split('?')[0].split('/').filter(Boolean) },
    request: new Request(ADMIN + '/admin/api/concierge/' + path, { method, body, headers: { 'Cf-Access-Jwt-Assertion': token, 'Content-Type': 'application/json', ...(page && method !== 'GET' ? { 'X-Concierge-Panel': '1', Origin: ADMIN } : {}) } }) });

  assert.equal((await go('?show=asked')).status, 200);
  assert.equal(seen.at(-1).url, 'https://commerce.test/v1/concierge/staff/requests?show=asked');
  assert.equal(seen.at(-1).access, token);
  assert.equal((await go(`${ID}/ask`, { method: 'POST', page: false, body: '{"message":"Which size?"}' })).status, 403, 'not from the page');
  const n = seen.length;
  assert.equal((await go(`${ID}/ask`, { method: 'POST', body: '{"message":"Which size?"}' })).status, 200);
  assert.equal(seen.length, n + 1); assert.equal(seen.at(-1).method, 'POST');
  const pic = await go(`${ID}/photos/${PID}`);
  assert.equal(pic.headers.get('Content-Type'), 'image/jpeg'); assert.equal(pic.headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await go(`${ID}/photos/66666666-7777-4888-9999-bbbbbbbbbbbb`)).status, 502, 'anything but a picture is refused');
  assert.equal((await fn.onRequest({ env: {}, params: { path: [] }, request: new Request(ADMIN + '/admin/api/concierge/', { headers: { 'Cf-Access-Jwt-Assertion': token } }) })).status, 503);
});
