// Checks the Testing page's server function (functions/admin/api/testing, Dec 29): only signed in, only its routes, changes only from
// the page, the sign-in passed on to the engine. Stand-ins for Cloudflare Access and the engine; nothing is fetched for real.
// Run: node cloudflare/admin-testing.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'admin-testing-'));
const copy = (from, to, edit = s => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', s => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('x-test-signed-in') ? { ok: true } : { ok: false, status: 401 });"));
copy('functions/admin/api/testing/[[path]].js', 'fn/testing.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const testing = await import(join(root, 'fn/testing.mjs'));

const ADMIN = 'https://admin.giddys.ca';
const req = (path, { method = 'GET', body, signedIn = true, page } = {}) => new Request(ADMIN + path, { method, body, headers: { ...(signedIn ? { 'x-test-signed-in': '1' } : {}), ...(page ? { [page]: '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' } });
const seen = [];
globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, body: opts.body }); return new Response('{"ok":true}', { status: 200 }); };
const env = { ENGINE_URL: 'https://engine.example' };
const run = (path, parts, opts) => testing.onRequest({ request: req(path, opts), env, params: { path: parts } });

assert.equal((await run('/admin/api/testing', [], { signedIn: false })).status, 401);
assert.equal((await run('/admin/api/testing', [])).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/testing');
assert.equal((await run('/admin/api/testing/drops', ['drops'], { method: 'PATCH', body: '{"on":false}' })).status, 403, 'not from the page');
assert.equal((await run('/admin/api/testing/drops', ['drops'], { method: 'PATCH', body: '{"on":false}', page: 'X-Testing-Panel' })).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/testing/drops'); assert.equal(seen.at(-1).body, '{"on":false}');
assert.equal((await run('/admin/api/testing/series/bouncy-s2', ['series', 'bouncy-s2'], { method: 'PATCH', body: '{"state":"live"}', page: 'X-Testing-Panel' })).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/testing/series/bouncy-s2');
assert.equal((await run('/admin/api/testing/history/p_VToHnPIFJVkyjvK6', ['history', 'p_VToHnPIFJVkyjvK6'])).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/players/p_VToHnPIFJVkyjvK6/history');
assert.equal((await run('/admin/api/testing/owner', ['owner'], { method: 'POST', body: '{"playerId":"p_VToHnPIFJVkyjvK6"}', page: 'X-Testing-Panel' })).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/testing/owner');
assert.equal((await run('/admin/api/testing/features/plinko-bonus', ['features', 'plinko-bonus'], { method: 'PATCH', body: '{"state":"testers"}', page: 'X-Testing-Panel' })).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/testing/features/plinko-bonus');
// Anything else stays out
assert.equal(testing.routeFor('POST', ['drops']), null);
assert.equal(testing.routeFor('PATCH', ['series', '../keys']), null);
assert.equal(testing.routeFor('GET', ['history', 'bad']), null);
assert.equal(testing.routeFor('DELETE', ['owner']), null, 'the owner is never removed');
assert.equal(testing.routeFor('PATCH', ['switches']), null, 'Control panel switches stay on Control');
assert.equal((await run('/admin/api/testing/faucet', ['faucet'], { method: 'PATCH', body: 'x'.repeat(5000), page: 'X-Testing-Panel' })).status, 413);
console.log('admin testing: ok');
