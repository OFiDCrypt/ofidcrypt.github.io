// Checks the claim steps in assets/js/webapp/cashlinks.js without a browser: a small stand-in page,
// a stand-in reCAPTCHA box and a stand-in server.
// Run: node cloudflare/cashlinks-page.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../assets/js/webapp/cashlinks.js', import.meta.url), 'utf8');

function page({ answer = 'tok', server }) {
  const log = { posts: [], alerts: [], resets: 0, went: null, opened: null };
  const button = (attrs) => ({
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    closest: () => ({ id: attrs['data-id'] }),
  });
  const ctx = {
    console,
    setTimeout: (fn) => fn(),
    alert: (m) => log.alerts.push(m),
    document: { documentElement: {}, addEventListener() {}, getElementById: () => null, querySelector: () => null },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),   // the brand's --captcha-theme (none here: dark)
    grecaptcha: { getResponse: () => answer, reset: () => { log.resets++; }, render: () => 1 },
    fetch: async (url, init) => {
      log.posts.push({ url, body: JSON.parse(init.body) });
      const r = server(JSON.parse(init.body));
      return { ok: r.status === 200, status: r.status, json: async () => r.body };
    },
  };
  ctx.window = ctx;
  ctx.window.location = { set href(v) { log.went = v; } };
  ctx.window.open = (u) => { log.opened = u; return {}; };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return { ctx, log, button };
}
const settle = () => new Promise((r) => setImmediate(r));
let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

await ok('card without a link: asks the server with the card id and the answer, then opens the link', async () => {
  const { ctx, log, button } = page({ server: () => ({ status: 200, body: { ok: true, link: 'https://kinnected-links.com/x/pay.html?id=2' } }) });
  ctx.verifyRecaptchaForLinks(button({ 'data-id': 'giddy' }));
  await settle(); await settle();
  assert.deepEqual(log.posts, [{ url: '/api/cashlinks/claim', body: { id: 'giddy', token: 'tok' } }]);
  assert.equal(log.went, 'https://kinnected-links.com/x/pay.html?id=2');
  assert.equal(log.resets, 1);
});
await ok('server says no: shows its message, no link opened, box reset', async () => {
  const { ctx, log, button } = page({ server: () => ({ status: 403, body: { ok: false, error: 'The reCAPTCHA check did not go through. Please tick the box again.' } }) });
  ctx.verifyRecaptchaForLinks(button({ 'data-id': 'giddy' }));
  await settle(); await settle();
  assert.equal(log.went, null);
  assert.deepEqual(log.alerts, ['The reCAPTCHA check did not go through. Please tick the box again.']);
  assert.equal(log.resets, 1);
});
await ok('box not ticked yet: no request, asks to tick it', async () => {
  const { ctx, log, button } = page({ answer: '', server: () => { throw new Error('should not call'); } });
  assert.equal(ctx.verifyRecaptchaForLinks(button({ 'data-id': 'giddy' })), false);
  assert.equal(log.posts.length, 0); assert.equal(log.alerts.length, 1);
});
await ok('ticking the box after pressing Claim: asks the server, opens the link in a new tab', async () => {
  const { ctx, log, button } = page({ server: () => ({ status: 200, body: { ok: true, link: 'https://kinnected-links.com/x/pay.html?id=1' } }) });
  const card = { id: 'expb', querySelector: () => button({ 'data-id': 'expb' }), style: {}, scrollIntoView() {} };
  ctx.document.getElementById = (id) => (id === 'expb' ? card : null);
  ctx.pendingScrollTokenId = 'expb';
  ctx.onLinksRecaptchaSuccess('tok2');
  await settle(); await settle();
  assert.deepEqual(log.posts[0].body, { id: 'expb', token: 'tok2' });
  assert.equal(log.opened, 'https://kinnected-links.com/x/pay.html?id=1');
});
await ok('old site (card still has its link, no server): works as before with no request', async () => {
  const { ctx, log, button } = page({ server: () => { throw new Error('should not call'); } });
  ctx.verifyRecaptchaForLinks(button({ 'data-id': 'kin', 'data-link': 'https://kinnected-links.com/x/pay.html?id=3' }));
  await settle(); await settle();
  assert.equal(log.posts.length, 0);
  assert.equal(log.went, 'https://kinnected-links.com/x/pay.html?id=3');
});
await ok('page with no contact form box: reCAPTCHA set-up does not fail', async () => {
  const { ctx } = page({ server: () => ({ status: 500, body: {} }) });
  ctx.onloadCallback();
});

console.log(`\n${passed} checks passed`);
