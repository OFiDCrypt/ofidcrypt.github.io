// The Newsletter page's server function (functions/admin/api/newsletter): only the test send passes, only on the OFiDCrypt admin,
// only from the page, with the Access sign-in passed on to the account service. Run: node --test cloudflare/admin-newsletter.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copier } from './test-copy.mjs';

// The function and its shared library as modules, with a stand-in for Cloudflare Access (as cloudflare/admin-plans.test.mjs does)
const root = mkdtempSync(join(tmpdir(), 'admin-newsletter-'));
const copy = copier(root);
copy('cloudflare/functions-lib/admin-api.js', 'lib/admin-api.mjs', (s) => s.replace(/import \{ accessCheck, adminSiteOf \} from .*;/, "const adminSiteOf = (h) => ({ 'admin.giddys.ca': 'giddys', 'admin.ofidcrypt.com': 'ofidcrypt' })[h] || null; const accessCheck = async (req) => (req.headers.get('Cf-Access-Jwt-Assertion') ? { ok: true } : { ok: false, status: 401 });"));
copy(
  'functions/admin/api/newsletter/[[path]].js',
  'fn/newsletter.mjs',
  (s) => s.replace(/'(?:\.\.\/)+cloudflare\/functions-lib\/(.+?)\.js'/g, "'../lib/$1.mjs'"),
);
const fn = await import(join(root, 'fn/newsletter.mjs'));

test('only the test send passes', () => {
  assert.equal(fn.routeFor('POST', ['test']), '/v1/staff/newsletter/test');
  for (const [m, p] of [['GET', ['test']], ['POST', []], ['POST', ['send']], ['POST', ['test', 'all']]]) assert.equal(fn.routeFor(m, p), null);
});

test('the send goes on to the account service with the sign-in, only from the page, only on the OFiDCrypt admin', async () => {
  const env = { ACCOUNTS_URL: 'https://accounts.test' };
  const token = `h.${Buffer.from(JSON.stringify({ email: 'tokin@example.com' })).toString('base64url')}.s`;
  const seen = [];
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), method: opts.method, access: opts.headers['X-Panel-Access'], body: opts.body });
    return Response.json({ sent: true });
  };
  const go = (host, page = true) => fn.onRequest({
    env,
    params: { path: ['test'] },
    request: new Request(`https://${host}/admin/api/newsletter/test`, {
      method: 'POST',
      body: '{"to":"me@example.com"}',
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        'Content-Type': 'application/json',
        Origin: `https://${host}`,
        ...(page ? { 'X-Newsletter-Panel': '1' } : {}),
      },
    }),
  });
  assert.equal((await go('admin.ofidcrypt.com', false)).status, 403, 'not from the page');
  assert.equal((await go('admin.giddys.ca')).status, 404, 'not on the Giddy\u2019s admin');
  assert.equal(seen.length, 0);
  assert.equal((await go('admin.ofidcrypt.com')).status, 200);
  assert.deepEqual(seen[0], {
    url: 'https://accounts.test/v1/staff/newsletter/test', method: 'POST', access: token, body: '{"to":"me@example.com"}',
  });
});
