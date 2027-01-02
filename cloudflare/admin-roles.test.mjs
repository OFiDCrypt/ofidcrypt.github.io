// Checks staff roles on the admin site's own functions (cloudflare/functions-lib/admin-api.js whoIs, needRole, withRole; /admin/api/me;
// the cash links and blog permissions). Stand-ins for Cloudflare Access, the account service and GitHub; nothing is fetched for real.
// Run: node --test cloudflare/admin-roles.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copier } from './test-copy.mjs';

const root = mkdtempSync(join(tmpdir(), 'admin-roles-'));
const copy = copier(root);
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
copy('cloudflare/functions-lib/github.js', 'lib/github.mjs');
const fnEdit = (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'");
copy('functions/admin/api/me.js', 'fn/me.mjs', fnEdit);
copy('functions/admin/api/cashlinks/[[path]].js', 'fn/cashlinks.mjs', fnEdit);
const api = await import(join(root, 'lib/admin-api.mjs'));
const me = await import(join(root, 'fn/me.mjs'));
const cashlinks = await import(join(root, 'fn/cashlinks.mjs'));

// The blog function's permissions (its module pulls in the whole blog build, so only permFor is read here)
const blogSrc = readFileSync(new URL('../functions/admin/api/blog/[[path]].js', import.meta.url), 'utf8');
const blogPermFor = new Function(`${/export function permFor[\s\S]*?\n\}/.exec(blogSrc)[0].replace('export ', '')}; return permFor;`)();

const ADMIN = 'https://admin.giddys.ca', ACCOUNTS = 'https://accounts.test';
const token = (email) => `h.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.s`;
const req = (path, email, { method = 'GET', page, body } = {}) => new Request(ADMIN + path, {
  method, body, headers: { ...(email ? { 'Cf-Access-Jwt-Assertion': token(email) } : {}), ...(page ? { [page]: '1', Origin: ADMIN } : {}), 'Content-Type': 'application/json' },
});

/** The account service and GitHub in one stand-in. */
const TEAM = { 'sam@example.com': { role: 'support', can: ['orders.view', 'status.view'] }, 'ada@example.com': { role: 'admin', can: ['cashlinks.view', 'cashlinks.edit', 'blog.view', 'blog.write', 'blog.publish', 'status.view'] } };
const logged = [], asked = [];
let down = false;
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.startsWith(ACCOUNTS)) {
    if (down) throw new Error('down');
    const email = JSON.parse(Buffer.from(opts.headers['X-Panel-Access'].split('.')[1], 'base64url').toString()).email;
    if (url.includes('/v1/staff/me')) { asked.push(email); const m = TEAM[email]; return m ? Response.json({
      email,
      role: m.role,
      owner: false,
      can: m.can,
    }) : new Response('{}', { status: 403 }); }
    if (url.endsWith('/v1/staff/activity')) { logged.push({ email, ...JSON.parse(opts.body) }); return Response.json({ recorded: true }); }
  }
  if (url.startsWith('https://api.github.com/')) return Response.json({ content: Buffer.from('{"links":{}}').toString('base64'), sha: 'abc' });
  if (url.startsWith('https://engine.example/')) return Response.json({ links: {}, claimsHere: false });
  throw new Error(`unexpected ${url}`);
};

test('no owners set, or the owner: everything, and nothing is asked of the account service', async () => {
  const open = await (await me.onRequest({ request: req('/admin/api/me', 'anyone@example.com'), env: {} })).json();
  assert.deepEqual(open, { email: 'anyone@example.com', role: 'owner', scope: 'all', owner: true, can: [] });
  const env = { ADMIN_EMAILS: 'madden@example.com', ACCOUNTS_URL: ACCOUNTS };
  assert.equal((await (await me.onRequest({ request: req('/admin/api/me', 'Madden@Example.com'), env })).json()).owner, true, 'ADMIN_EMAILS counts as the owner list');
  assert.equal((await me.onRequest({ request: req('/admin/api/me'), env })).status, 401);
  assert.deepEqual(asked, []);
});

test('staff: /admin/api/me gives the role; withRole lets through what the role covers and logs changes and refusals', async () => {
  const env = { PANEL_OWNER_EMAILS: 'madden@example.com', ACCOUNTS_URL: ACCOUNTS, ENGINE_URL: 'https://engine.example', BLOG_GITHUB_TOKEN: 't' };
  const sam = await (await me.onRequest({ request: req('/admin/api/me', 'sam@example.com'), env })).json();
  assert.deepEqual([sam.role, sam.owner, sam.can], ['support', false, ['orders.view', 'status.view']]);
  assert.equal((await me.onRequest({ request: req('/admin/api/me', 'stranger@example.com'), env })).status, 403);

  // Cash links: support can't see or save them; an admin can
  assert.equal((await cashlinks.onRequest({ request: req('/admin/api/cashlinks', 'sam@example.com'), env, params: {} })).status, 403);
  const save = (who) => cashlinks.onRequest({ request: req('/admin/api/cashlinks', who, { method: 'POST', page: 'X-Cashlinks-Panel', body: '{"links":{}}' }), env, params: {} });
  assert.equal((await save('sam@example.com')).status, 403);
  const saved = await save('ada@example.com');
  assert.notEqual(saved.status, 403);

  // The same checks in code: a read isn't logged, a change is, with its real answer
  const ok = await api.withRole(req('/admin/api/x', 'sam@example.com'), env, 'status.view', async () => new Response('{}'));
  assert.equal(ok.status, 200);
  assert.equal((await api.needRole(req('/admin/api/x', 'sam@example.com', { method: 'PUT' }), env, 'tax.edit')).status, 403);
  assert.deepEqual(logged.map((l) => [l.email, l.service, l.method, l.path, l.perm, l.status, l.allowed]), [
    ['sam@example.com', 'pages', 'GET', '/admin/api/cashlinks', 'cashlinks.view', 403, false],
    ['sam@example.com', 'pages', 'POST', '/admin/api/cashlinks', 'cashlinks.edit', 403, false],
    ['ada@example.com', 'pages', 'POST', '/admin/api/cashlinks', 'cashlinks.edit', saved.status, true],
    ['sam@example.com', 'pages', 'PUT', '/admin/api/x', 'tax.edit', 403, false],
  ]);
  assert.equal(asked.filter((x) => x === 'sam@example.com').length, 1, 'a sign-in is asked about once a minute');

  // The account service can't be reached: a new sign-in waits; the owner still gets in
  down = true;
  assert.equal((await me.onRequest({ request: req('/admin/api/me', 'new@example.com'), env })).status, 503);
  assert.equal((await me.onRequest({ request: req('/admin/api/me', 'madden@example.com'), env })).status, 200);
  down = false;
  // Owners set but no account service: only the owner
  assert.equal((await me.onRequest({ request: req('/admin/api/me', 'sam@example.com'), env: { PANEL_OWNER_EMAILS: 'madden@example.com' } })).status, 403);
});

test('blog: reading, writing and publishing need their own permissions', () => {
  assert.equal(blogPermFor('GET', ['posts']), 'blog.view');
  assert.equal(blogPermFor('PUT', ['posts', 'hello']), 'blog.write', 'saving a held draft; committing to the repo checks blog.publish too');
  assert.equal(blogPermFor('POST', ['media']), 'blog.write');
  assert.equal(blogPermFor('POST', ['drafts', 'hello', 'approve']), 'blog.publish');
  assert.equal(blogPermFor('POST', ['drafts', 'hello', 'send-back']), 'blog.publish');
  assert.equal(blogPermFor('DELETE', ['drafts', 'hello']), 'blog.write');
  assert.match(blogSrc, /const publishing = await needRole\(request, env, 'blog\.publish'\);/);
});

test('the engine and the swap server are told who is signed in, not a fixed "admin"', async () => {
  let sent;
  globalThis.fetch = async (url, opts) => { sent = opts.headers; return Response.json({}); };
  await api.serverCall(req('/admin/api/x', 'ada@example.com'), 'https://engine.example', 'The engine', 'GET', '/v1/panel');
  assert.equal(sent['X-Panel-User'], 'ada@example.com');
  assert.equal(sent['X-Panel-Access'], token('ada@example.com'));
  assert.equal(sent['X-Panel-Site'], 'giddys', 'which admin asked');
  await api.serverCall(new Request('https://admin.ofidcrypt.com/admin/api/x'), 'https://engine.example', 'The engine', 'GET', '/v1/panel');
  assert.equal(sent['X-Panel-Site'], 'ofidcrypt');
});
