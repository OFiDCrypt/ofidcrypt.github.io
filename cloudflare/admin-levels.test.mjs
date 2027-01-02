// Checks the Builder levels page's server function (functions/admin/api/levels, Dec 29): only signed in, only its routes, changes only from
// the page, and only a decision and a note passed on to the engine. Stand-ins for Cloudflare Access and the engine; nothing is fetched for real.
// Run: node cloudflare/admin-levels.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'admin-levels-'));
const copy = (from, to, edit = s => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', s => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('x-test-signed-in') ? { ok: true } : { ok: false, status: 401 });"));
copy('functions/admin/api/levels/[[path]].js', 'fn/levels.mjs', s => s.replace(/'\.\.\/\.\.\/\.\.\/\.\.\/cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"));
const levels = await import(join(root, 'fn/levels.mjs'));

const ADMIN = 'https://admin.giddys.ca';
const req = (path, { method = 'GET', body, signedIn = true, page } = {}) => new Request(ADMIN + path, { method, body, headers: { ...(signedIn ? { 'x-test-signed-in': '1' } : {}), ...(page ? { 'X-Levels-Panel': '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' } });
const seen = [];
globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, body: opts.body }); return new Response('{"ok":true}', { status: 200 }); };
const env = { ENGINE_URL: 'https://engine.example' };
const run = (path, parts, opts) => levels.onRequest({ request: req(path, opts), env, params: { path: parts } });
const ID = 'lv_AbCdEf123456';

assert.equal((await run('/admin/api/levels', [], { signedIn: false })).status, 401);
assert.equal((await run('/admin/api/levels?status=approved', [])).status, 200);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/levels?status=approved');
await run('/admin/api/levels?status=<script>', []);
assert.equal(seen.at(-1).url, 'https://engine.example/v1/panel/levels', 'an unknown status is dropped');
assert.equal((await run(`/admin/api/levels/${ID}`, [ID])).status, 200);
assert.equal(seen.at(-1).url, `https://engine.example/v1/panel/levels/${ID}`);
assert.equal((await run('/admin/api/levels/bad-id', ['bad-id'])).status, 404);
assert.equal((await run(`/admin/api/levels/${ID}/decide`, [ID, 'decide'], { method: 'POST', body: '{"decision":"approved"}' })).status, 403, 'not from the page');
assert.equal((await run(`/admin/api/levels/${ID}/decide`, [ID, 'decide'], { method: 'POST', body: '{"decision":"maybe"}', page: true })).status, 400);
const n = seen.length;
assert.equal((await run(`/admin/api/levels/${ID}/decide`, [ID, 'decide'], { method: 'POST', body: '{"decision":"rejected","note":"Too hard","extra":1}', page: true })).status, 200);
assert.equal(seen.length, n + 1);
assert.equal(seen.at(-1).url, `https://engine.example/v1/panel/levels/${ID}/decide`);
assert.deepEqual(JSON.parse(seen.at(-1).body), { decision: 'rejected', note: 'Too hard' }, 'only the decision and the note go on');
assert.equal((await run(`/admin/api/levels/${ID}/delete`, [ID, 'delete'], { method: 'POST', body: '{}', page: true })).status, 404);
console.log('admin-levels: ok');
