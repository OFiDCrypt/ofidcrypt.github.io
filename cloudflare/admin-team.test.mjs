// Checks the Team and Activity log pages' server functions (functions/admin/api/team and activity, staff roles step 3): only their
// routes pass, changes only from the page, the sign-in goes on to the account service, and the log is read only. Stand-ins for
// Cloudflare Access and the account service; nothing is fetched for real. Run: node --test cloudflare/admin-team.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

const root = mkdtempSync(join(tmpdir(), 'admin-team-'));
const copy = (from, to, edit = (s) => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
const fnEdit = (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'");
copy('functions/admin/api/team/[[path]].js', 'fn/team.mjs', fnEdit);
copy('functions/admin/api/activity/[[path]].js', 'fn/activity.mjs', fnEdit);
const team = await import(join(root, 'fn/team.mjs'));
const activity = await import(join(root, 'fn/activity.mjs'));

const ADMIN = 'https://admin.giddys.ca', ACCOUNTS = 'https://accounts.test', ID = '0b6f1a2c-3d4e-4f50-8a6b-7c8d9e0f1a2b';
const token = `h.${Buffer.from(JSON.stringify({ email: 'madden@example.com' })).toString('base64url')}.s`;
const req = (path, { method = 'GET', page, body, signedIn = true } = {}) => new Request(ADMIN + path, {
  method, body, headers: { ...(signedIn ? { 'Cf-Access-Jwt-Assertion': token } : {}), ...(page ? { [page]: '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' },
});
const seen = [];
globalThis.fetch = async (url, opts) => { seen.push({ url: String(url), method: opts.method, body: opts.body, access: opts.headers['X-Panel-Access'] }); return Response.json({ ok: true }); };
const env = { ACCOUNTS_URL: ACCOUNTS };

test('team: the five routes pass to the account service with the sign-in; anything else stays out', async () => {
  const run = (path, parts, opts) => team.onRequest({ request: req(path, opts), env, params: { path: parts } });
  assert.equal((await run('/admin/api/team', [], { signedIn: false })).status, 401);
  assert.equal((await run('/admin/api/team', [])).status, 200);
  assert.deepEqual([seen.at(-1).url, seen.at(-1).access], [`${ACCOUNTS}/v1/staff?site=giddys`, token]);
  assert.equal((await run('/admin/api/team/roles', ['roles'])).status, 200);
  assert.equal(seen.at(-1).url, `${ACCOUNTS}/v1/staff/roles`);
  const add = '{"email":"sam@example.com","name":"Sam","role":"support","scope":"giddys"}';
  assert.equal((await run('/admin/api/team', [], { method: 'POST', body: add })).status, 403, 'not from the page');
  assert.equal((await run('/admin/api/team', [], { method: 'POST', body: add, page: 'X-Team-Panel' })).status, 200);
  assert.deepEqual([seen.at(-1).url, seen.at(-1).method, seen.at(-1).body], [`${ACCOUNTS}/v1/staff?site=giddys`, 'POST', add]);
  assert.equal((await run(`/admin/api/team/${ID}`, [ID], { method: 'PUT', body: '{"role":"viewer"}', page: 'X-Team-Panel' })).status, 200);
  assert.equal(seen.at(-1).url, `${ACCOUNTS}/v1/staff/${ID}?site=giddys`);
  assert.equal((await run(`/admin/api/team/${ID}`, [ID], { method: 'DELETE', page: 'X-Team-Panel' })).status, 200);
  assert.equal(seen.at(-1).method, 'DELETE');
  assert.equal((await run('/admin/api/team', [], { method: 'POST', body: 'x'.repeat(3000), page: 'X-Team-Panel' })).status, 413);
  assert.equal(team.routeFor('PUT', ['../keys']), null);
  assert.equal(team.routeFor('DELETE', []), null, 'never the whole list');
  assert.equal(team.routeFor('GET', ['activity']), null);
  assert.equal(team.routeFor('POST', ['roles']), null);
  assert.equal((await team.onRequest({ request: req('/admin/api/team'), env: {}, params: {} })).status, 503, 'no ACCOUNTS_URL');
});

test('activity: read only, newest first from the account service; before and limit pass only as numbers', async () => {
  const run = (path, opts, parts = []) => activity.onRequest({ request: req(path, opts), env, params: { path: parts } });
  assert.equal((await run('/admin/api/activity')).status, 200);
  assert.equal(seen.at(-1).url, `${ACCOUNTS}/v1/staff/activity?site=giddys`);
  await run('/admin/api/activity?before=42&limit=20');
  assert.equal(seen.at(-1).url, `${ACCOUNTS}/v1/staff/activity?site=giddys&before=42&limit=20`);
  await run('/admin/api/activity?before=1%20OR%201&limit=-5');
  assert.equal(seen.at(-1).url, `${ACCOUNTS}/v1/staff/activity?site=giddys`);
  assert.equal((await run('/admin/api/activity', { method: 'POST', page: 'X-Activity-Panel', body: '{}' })).status, 404, 'nothing can be added from the page');
  assert.equal((await run('/admin/api/activity/1', {}, ['1'])).status, 404);
});

test('the pages escape what they show and draw from the shared words', () => {
  for (const f of ['admin/team.js', 'admin/activity.js']) {
    const js = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    // In every line that builds HTML, each value is escaped or is HTML the page made itself (options(), result(), changes(), a nested map)
    for (const line of js.split('\n').filter((l) => /<(td|th|tr|option|p|span)\b/.test(l))) {
      for (const m of line.matchAll(/\$\{([^}]*)/g)) assert.match(m[1], /^\s*(esc\(|options\(|result\(|changes\(|roles\.roles\.map|live\.map|gone\.map|order\.map|entries\.map)|\? '[^']*' : ''\s*$/, `${f}: unescaped \${${m[1]}}`);
    }
    assert.match(js, /window\.AdminStaff/);
  }
  for (const p of ['admin/team.html', 'admin/activity.html']) {
    const html = readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
    assert.ok(html.indexOf('/admin/staff-words.js') > 0 && html.indexOf('/admin/staff-words.js') < html.indexOf(p.replace('.html', '.js').replace('admin/', '/admin/')), `${p}: words before the page script`);
  }
});
