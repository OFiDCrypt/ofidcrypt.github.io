// Checks the redeem module's reCAPTCHA box and answer (liquidity/wallet/redeem.js, security review Dec 26) and that both redeem
// pages pass the answer on. Run: node cloudflare/redeem-check.test.mjs   (no network: the server and Google are stand-ins)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

// The module is a browser ES module in a CommonJS package: copy it and the file it imports as .mjs, keeping their places.
const root = mkdtempSync(join(tmpdir(), 'redeem-'));
const copy = (from, to, edit = (s) => s) => { const p = join(root, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, edit(readFileSync(new URL(`../${from}`, import.meta.url), 'utf8'))); };
copy('assets/js/site/servers.js', 'assets/js/site/servers.mjs');
copy('liquidity/wallet/redeem.js', 'liquidity/wallet/redeem.mjs', (s) => s.replace("'../../assets/js/site/servers.js'", "'../../assets/js/site/servers.mjs'"));
const R = await import(join(root, 'liquidity/wallet/redeem.mjs'));

let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };
const CODE = '1234567890123';
const WALLET = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const reply = (body) => async (url, opts) => ({ json: async () => (typeof body === 'function' ? body(url, opts) : body) });

await ok('the answer goes with the try when there is one, and nothing extra when there is none', async () => {
  const seen = [];
  const f = async (url, opts) => { seen.push(JSON.parse(opts.body)); return { json: async () => ({ success: true }) }; };
  await R.redeemToWallet({ code: CODE, wallet: WALLET, captchaToken: 'answer', fetch: f });
  await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: f });
  assert.deepEqual(seen[0], { linkId: CODE, destinationWallet: WALLET, captchaToken: 'answer' });
  assert.deepEqual(seen[1], { linkId: CODE, destinationWallet: WALLET });
});

await ok('the server\'s plain refusal is shown as it is', async () => {
  const r = await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: reply({ success: false, message: 'Invalid, expired or used code. Check it or try another.' }) });
  assert.equal(r.ok, false); assert.equal(r.message, 'Invalid, expired or used code. Check it or try another.');
});

await ok('no box when the server does not ask for one, or cannot be reached', async () => {
  const box = { hidden: true };
  let loaded = 0;
  const load = async () => { loaded++; return {}; };
  for (const f of [reply({ success: true, captcha: { required: false, siteKey: null } }), async () => { throw new Error('offline'); }, reply({})]) {
    const b = await R.mountRedeemCheck(box, { fetch: f, load });
    assert.equal(b.required, false); assert.equal(b.token(), ''); b.reset();
  }
  assert.equal(box.hidden, true); assert.equal(loaded, 0, 'Google\'s script is never loaded');
});

await ok('the box is shown with the server\'s site key, and gives and resets its answer', async () => {
  const box = { hidden: true };
  const calls = [];
  const g = { render: (el, opts) => { calls.push(['render', el, opts.sitekey]); return 7; }, getResponse: (id) => (calls.push(['get', id]), 'answer'), reset: (id) => calls.push(['reset', id]) };
  const seen = [];
  const f = async (url) => { seen.push(String(url)); return { json: async () => ({ success: true, captcha: { required: true, siteKey: 'site-key' } }) }; };
  const b = await R.mountRedeemCheck(box, { fetch: f, load: async () => g });
  assert.equal(seen[0], R.REDEEM_CONFIG_URL); assert.ok(R.REDEEM_CONFIG_URL.endsWith('/api/redeem/config'));
  assert.equal(b.required, true); assert.equal(box.hidden, false);
  assert.deepEqual(calls[0], ['render', box, 'site-key']);
  assert.equal(b.token(), 'answer'); b.reset();
  assert.deepEqual(calls.slice(1), [['get', 7], ['reset', 7]]);
});

await ok('a box that cannot load still counts as required, so no try goes without an answer', async () => {
  const b = await R.mountRedeemCheck({ hidden: true }, { fetch: reply({ success: true, captcha: { required: true, siteKey: 'k' } }), load: async () => { throw new Error('blocked'); } });
  assert.equal(b.required, true); assert.equal(b.token(), '');
});

await ok('both redeem pages show the box and send its answer', async () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  for (const [html, js] of [['redeem.html', 'liquidity/wallet/redeem-page.js'], ['wallet.html', 'assets/js/webapp/wallet.js']]) {
    assert.match(read(html), /<div id="redeem-check" class="redeem-check[^"]*" hidden><\/div>/, html);
    const src = read(js);
    assert.match(src, /mountRedeemCheck\(document\.getElementById\('redeem-check'\)\)/, js);
    assert.match(src, /captchaToken: box\.token\(\)/, js);
    assert.match(src, /box\.reset\(\)/, js);
    assert.match(src, /Please tick the reCAPTCHA box first\./, js);
  }
});

console.log(`\n${passed} checks passed`);
