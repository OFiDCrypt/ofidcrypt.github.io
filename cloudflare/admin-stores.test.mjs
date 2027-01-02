// The Stores page's server function (functions/admin/api/stores): only the list and a business's grant and grant end pass,
// changes only from the page, with the Access sign-in passed on to Commerce. Run: node --test cloudflare/admin-stores.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// The function and its shared library as modules, with a stand-in for Cloudflare Access (as cloudflare/admin-plans.test.mjs does)
const root = mkdtempSync(join(tmpdir(), 'admin-stores-'));
const copy = (from, to, edit = (s) => s) => {
  const p = join(root, to);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8')));
};
const accessStub = "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; " +
  "const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });";
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, accessStub));
copy('functions/admin/api/stores/[[path]].js', 'fn/stores.mjs', (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const fn = await import(join(root, 'fn/stores.mjs'));
const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

test('only the list, a grant and its end pass', () => {
  assert.equal(fn.routeFor('GET', []), '/v1/commerce/staff/stores?show=open');
  assert.equal(fn.routeFor('GET', [], '?show=closed'), '/v1/commerce/staff/stores?show=closed');
  assert.equal(fn.routeFor('POST', [ID, 'grant']), `/v1/commerce/staff/stores/${ID}/grant`);
  assert.equal(fn.routeFor('POST', [ID, 'grant', 'end']), `/v1/commerce/staff/stores/${ID}/grant/end`);
  assert.equal(fn.routeFor('GET', ['st-0a1b2c3d4e5f', 'products']), '/v1/commerce/staff/stores/st-0a1b2c3d4e5f/products');
  assert.equal(fn.routeFor('GET', ['giddys', 'products']), '/v1/commerce/staff/stores/giddys/products');
  const refused = [
    ['GET', [], '?show=everything'],
    ['GET', [ID]],
    ['POST', []],
    ['POST', ['not-an-id', 'grant']],
    ['POST', [ID, 'plan']],
    ['POST', [ID, 'grant', 'stop']],
    ['POST', [ID, 'grant', 'end', 'x']],
    ['DELETE', [ID, 'grant']],
    ['PUT', [ID, 'grant']],
    ['POST', ['giddys', 'products']],
    ['GET', ['Giddys', 'products']],
    ['GET', ['giddys', 'products', 'x']],
    ['GET', ['../x', 'products']],
  ];
  for (const [m, p, q] of refused) assert.equal(fn.routeFor(m, p, q), null, `${m} ${p.join('/')}${q || ''}`);
});

test('calls go on to Commerce with the sign-in; a grant only from the page', async () => {
  const ADMIN = 'https://admin.ofidcrypt.com', env = { COMMERCE_URL: 'https://commerce.test' };
  const token = `h.${Buffer.from(JSON.stringify({ email: 'owner@example.com' })).toString('base64url')}.s`;
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), method: opts.method || 'GET', access: (opts.headers || {})['X-Panel-Access'] });
    return Response.json({ businesses: [] });
  };
  const go = ({ method = 'GET', page = true, path = [], search = '', body } = {}) => {
    const headers = { 'Cf-Access-Jwt-Assertion': token, 'Content-Type': 'application/json' };
    if (page && method !== 'GET') Object.assign(headers, { 'X-Stores-Panel': '1', Origin: ADMIN });
    const request = new Request(`${ADMIN}/admin/api/stores/${path.join('/')}${search}`, { method, body, headers });
    return fn.onRequest({ env, params: { path }, request });
  };
  assert.equal((await go({ search: '?show=all' })).status, 200);
  assert.deepEqual(seen.at(-1), { url: 'https://commerce.test/v1/commerce/staff/stores?show=all', method: 'GET', access: token });
  const grant = { method: 'POST', path: [ID, 'grant'], body: '{"plan":"pro","endsOn":"2027-04-02"}' };
  assert.equal((await go({ ...grant, page: false })).status, 403, 'not from the page');
  assert.equal((await go(grant)).status, 200);
  assert.equal(seen.at(-1).url, `https://commerce.test/v1/commerce/staff/stores/${ID}/grant`);
  assert.equal((await go({ ...grant, body: 'x'.repeat(2100) })).status, 413, 'a grant is small');
  assert.equal((await go({ ...grant, path: [ID, 'grant', 'end'], body: '{}' })).status, 200);
  assert.equal(seen.at(-1).url, `https://commerce.test/v1/commerce/staff/stores/${ID}/grant/end`);
  const unset = new Request(`${ADMIN}/admin/api/stores`, { headers: { 'Cf-Access-Jwt-Assertion': token } });
  assert.equal((await fn.onRequest({ env: {}, params: { path: [] }, request: unset })).status, 503);
});
