// The store plans page's server function (functions/admin/api/plans): only GET and PUT of the plans pass, changes only from the
// page, with the Access sign-in passed on to Commerce. Run: node --test cloudflare/admin-plans.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// The function and its shared library as modules, with a stand-in for Cloudflare Access (as cloudflare/admin-concierge.test.mjs does)
const root = mkdtempSync(join(tmpdir(), 'admin-plans-'));
const copy = (from, to, edit = (s) => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
copy('functions/admin/api/plans/[[path]].js', 'fn/plans.mjs', (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const fn = await import(join(root, 'fn/plans.mjs'));

test('only reading and saving the plans pass', () => {
  assert.equal(fn.routeFor('GET', []), '/v1/commerce/staff/plans');
  assert.equal(fn.routeFor('PUT', []), '/v1/commerce/staff/plans');
  for (const [m, p] of [['POST', []], ['DELETE', []], ['GET', ['plus']], ['PUT', ['..', 'x']]]) assert.equal(fn.routeFor(m, p), null);
});

test('calls go on to Commerce with the sign-in; a save only from the page', async () => {
  const ADMIN = 'https://admin.ofidcrypt.com', env = { COMMERCE_URL: 'https://commerce.test' };
  const token = `h.${Buffer.from(JSON.stringify({ email: 'madden@example.com' })).toString('base64url')}.s`;
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => { seen.push({ url: String(url), method: opts.method || 'GET', access: (opts.headers || {})['X-Panel-Access'] }); return Response.json({ plans: [] }); };
  const go = ({ method = 'GET', page = true, body } = {}) => fn.onRequest({ env, params: { path: [] },
    request: new Request(ADMIN + '/admin/api/plans', { method, body, headers: { 'Cf-Access-Jwt-Assertion': token, 'Content-Type': 'application/json', ...(page && method !== 'GET' ? { 'X-Plans-Panel': '1', Origin: ADMIN } : {}) } }) });
  assert.equal((await go()).status, 200);
  assert.deepEqual(seen.at(-1), { url: 'https://commerce.test/v1/commerce/staff/plans', method: 'GET', access: token });
  assert.equal((await go({ method: 'PUT', page: false, body: '{"plans":[]}' })).status, 403, 'not from the page');
  assert.equal((await go({ method: 'PUT', body: '{"plans":[]}' })).status, 200);
  assert.equal(seen.at(-1).method, 'PUT');
  assert.equal((await fn.onRequest({ env: {}, params: { path: [] }, request: new Request(ADMIN + '/admin/api/plans', { headers: { 'Cf-Access-Jwt-Assertion': token } }) })).status, 503);
});
