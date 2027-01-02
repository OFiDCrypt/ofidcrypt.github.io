// The admin at two addresses (Madden, Jan 2, 2027: "Build step 1"): admin.giddys.ca is the Giddy's admin and admin.ofidcrypt.com
// the OFiDCrypt admin. Both serve the same admin/ folder behind the same Access check; the admin functions ask the account service
// for the role on the address's own site, and keep the two roles apart. Stand-ins for Access and the account service.
// Run: node --test cloudflare/admin-two-addresses.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copier } from './test-copy.mjs';
import { loadMiddleware } from './load-middleware.mjs';

const M = await loadMiddleware();

test('both addresses are admin addresses, each with its own site, and no other address is', () => {
  assert.equal(M.adminSiteOf('admin.giddys.ca'), 'giddys');
  assert.equal(M.adminSiteOf('ADMIN.ofidcrypt.com.'), 'ofidcrypt');
  for (const h of ['www.ofidcrypt.com', 'giddys.ca', 'shop.giddys.ca', 'x.giddys-ofidcrypt.pages.dev']) assert.equal(M.adminSiteOf(h), null, h);
  assert.equal(M.SITES['admin.ofidcrypt.com'].folder, '/admin/');
  assert.equal(M.previewAs(new URL('https://b.giddys-ofidcrypt.pages.dev/?_as=admin.ofidcrypt.com')), null, 'a preview never opens as an admin');
});

test('admin.ofidcrypt.com stays shut without the Access sign-in, as admin.giddys.ca does', async () => {
  const ASSETS = { fetch: async () => new Response('admin page', { status: 200 }) };
  const open = (address, env) => M.onRequest({ request: new Request(address), env: { ASSETS, ...env }, next: async () => ASSETS.fetch() });
  for (const host of ['admin.giddys.ca', 'admin.ofidcrypt.com']) {
    assert.equal((await open(`https://${host}/`, {})).status, 503, `${host}: not set up`);
    const res = await open(`https://${host}/concierge`, { ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com', ACCESS_AUD: 'aud1,aud2' });
    assert.equal(res.status, 403, `${host}: no sign-in`);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  }
  assert.equal((await open('https://www.ofidcrypt.com/admin/', {})).status, 404, 'the folder stays hidden on the public site');
});

// ---- the admin functions: which site's role, kept apart ----
const root = mkdtempSync(join(tmpdir(), 'admin-two-'));
const copy = copier(root);
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
const fnEdit = (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'");
copy('functions/admin/api/me.js', 'fn/me.mjs', fnEdit);
copy('functions/admin/api/activity/[[path]].js', 'fn/activity.mjs', fnEdit);
const me = await import(join(root, 'fn/me.mjs'));
const activity = await import(join(root, 'fn/activity.mjs'));

const ACCOUNTS = 'https://accounts.test', env = { ACCOUNTS_URL: ACCOUNTS, PANEL_OWNER_EMAILS: 'owner@example.com' };
const token = (email) => `h.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.s`;
const req = (host, path, email) => new Request(`https://${host}${path}`, { headers: { 'Cf-Access-Jwt-Assertion': token(email) } });
const asked = [];
globalThis.fetch = async (url) => {
  url = String(url); asked.push(url);
  if (url.includes('/v1/staff/me?site=giddys')) return Response.json({ email: 'sam@example.com', role: 'support', scope: 'giddys', owner: false, can: ['orders.view'] });
  if (url.includes('/v1/staff/me?site=ofidcrypt')) return Response.json({ email: 'sam@example.com', role: 'support', scope: 'giddys', owner: false, can: [] });
  if (url.includes('/v1/staff/activity?')) return Response.json({ entries: [] });
  throw new Error(`unexpected ${url}`);
};

test('the role is asked for the address\u2019s own site, and the two answers are kept apart', async () => {
  const g = await (await me.onRequest({ request: req('admin.giddys.ca', '/admin/api/me', 'sam@example.com'), env })).json();
  const o = await (await me.onRequest({ request: req('admin.ofidcrypt.com', '/admin/api/me', 'sam@example.com'), env })).json();
  assert.deepEqual(g.can, ['orders.view']);
  assert.deepEqual(o.can, [], 'a Giddy\u2019s-only role can do nothing on the OFiDCrypt admin');
  assert.equal(g.scope, 'giddys');
  assert.ok(asked.some((u) => u.endsWith('site=giddys')) && asked.some((u) => u.endsWith('site=ofidcrypt')));
  const owner = await (await me.onRequest({ request: req('admin.ofidcrypt.com', '/admin/api/me', 'owner@example.com'), env })).json();
  assert.equal(owner.scope, 'all', 'the owner has both, so sees the switch');
});

test('the activity log reads the address\u2019s own site, and other addresses get nothing', async () => {
  await activity.onRequest({ request: req('admin.ofidcrypt.com', '/admin/api/activity', 'owner@example.com'), env, params: {} });
  assert.match(asked.at(-1), /\/v1\/staff\/activity\?site=ofidcrypt/);
  assert.equal((await me.onRequest({ request: req('www.ofidcrypt.com', '/admin/api/me', 'owner@example.com'), env })).status, 404);
});

test('the nav: each admin shows only its own areas; Concierge is on the OFiDCrypt admin and Sales tax on both', () => {
  const nav = readFileSync(new URL('../admin/admin-nav.js', import.meta.url), 'utf8');
  const areas = new Function(`${/const AREAS = \[[\s\S]*?\n  \];/.exec(nav)[0]}; return AREAS;`)();
  const shown = (admin) => areas.filter((a) => a.pages.some((p) => !p.admin || p.admin === admin)).map((a) => a.id);
  assert.deepEqual(shown('giddys'), ['shop', 'players', 'games', 'content', 'testing', 'system']);
  assert.deepEqual(shown('ofidcrypt'), ['shop', 'content', 'system']);
  const concierge = areas.flatMap((a) => a.pages).find((p) => p.path === '/concierge');
  assert.equal(concierge.admin, 'ofidcrypt');
  assert.equal(areas.flatMap((a) => a.pages).find((p) => p.path === '/tax').admin, undefined);
  for (const a of areas) {
    for (const key of ['name', 'desc']) {
      if (typeof a[key] !== 'string') assert.ok(a[key].giddys && a[key].ofidcrypt, `${a.id}: a ${key} for each admin`);
    }
  }
});
