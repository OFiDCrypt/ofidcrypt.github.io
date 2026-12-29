// Checks the address checker (liquidity/address-check/, "Check an address" on giddys.ca/tokens): the kinds of result, the
// words for each, that the list matches the tokens page and the original site's list, and that the page wires it up.
// Run: node cloudflare/address-check.test.mjs   (no network)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyEsm } from './load-middleware.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// Browser ES modules in a CommonJS package: copy them with what they import into a folder that says ESM.
const dir = copyEsm(['assets/js/site/servers.js', 'liquidity/wallet/redeem.js', 'liquidity/wallet/receipt.js',
  'liquidity/address-check/address-check.js', 'liquidity/address-check/trusted-addresses.js'], 'address-check-');
const A = await import(join(dir, 'liquidity/address-check/address-check.js'));
const { TRUSTED } = await import(join(dir, 'liquidity/address-check/trusted-addresses.js'));

let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

const GIDDY = '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z';
const STRANGER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';

await ok('each of our addresses is a match, and names what it is', async () => {
  for (const e of TRUSTED) {
    const r = A.checkAddress(e.address);
    assert.equal(r.kind, 'match', e.address); assert.equal(r.entry, e);
    assert.ok(A.resultText(r).head.startsWith('Match: '));
  }
});

await ok('spaces, line breaks and invisible characters from a copy don\'t stop a match', async () => {
  assert.equal(A.checkAddress(`  ${GIDDY}\n`).kind, 'match');
  assert.equal(A.checkAddress(`\u200B${GIDDY.slice(0, 10)} ${GIDDY.slice(10)}\uFEFF`).kind, 'match');
});

await ok('letter case counts, as it does on Solana', async () => {
  assert.notEqual(A.checkAddress(GIDDY.toLowerCase()).kind, 'match');
});

await ok('a real-looking address that isn\'t ours is "No match", with the warning', async () => {
  const r = A.checkAddress(STRANGER);
  assert.equal(r.kind, 'unknown');
  const t = A.resultText(r);
  assert.equal(t.tone, 'bad'); assert.match(t.body, /Don.t send anything/);
});

await ok('an address that starts and ends like ours but isn\'t is called a lookalike', async () => {
  const fake = GIDDY.slice(0, 4) + STRANGER.slice(4, -4) + GIDDY.slice(-4);
  assert.ok(fake.length >= 32 && fake.length <= 44);
  const r = A.checkAddress(fake);
  assert.equal(r.kind, 'lookalike'); assert.equal(r.entry.address, GIDDY);
  assert.match(A.resultText(r).body, /GIDDY \(GIDDY Dollar\) contract/);
});

await ok('text that isn\'t a Solana address, and an empty box, get their own lines', async () => {
  for (const bad of ['hello', '0x' + 'a'.repeat(40), GIDDY + 'abc', 'O0Il'.repeat(10)]) assert.equal(A.checkAddress(bad).kind, 'invalid', bad);
  assert.equal(A.checkAddress('   ').kind, 'empty');
  assert.equal(A.resultText({ kind: 'empty' }).tone, 'plain');
});

await ok('a test mint says it has no money value', async () => {
  const t = A.resultText(A.checkAddress(TRUSTED.find((e) => e.kind === 'test').address));
  assert.equal(t.tone, 'test'); assert.match(t.body, /no money value/);
});

await ok('the list has no repeats, and every address is a real base58 address', async () => {
  assert.equal(new Set(TRUSTED.map((e) => e.address)).size, TRUSTED.length);
  for (const e of TRUSTED) assert.match(e.address, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  for (const e of TRUSTED) assert.ok(['wallet', 'contract', 'test', 'test-wallet'].includes(e.kind));
});

await ok('every address the original site trusted is still trusted', async () => {
  // From the "Validate Address" box on the old onegiddy.html, bouncyball.html and cadg.html (main branch, archive).
  const OLD = ['BaRKpuXPDtr5XUsvS52ihd189BXDJe7BYt1nS9zRAJ5', 'DjEttUjqtTFS2kVsZtyac1FZCjKTekJ2tHSFua97sbXC', 'H5BFAKChmjddYr7GpV2AE7cg4nGWcg2CoVVpecaLFXqc',
    'GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump', '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z', 'CADGKVBTfVqcTaTAFko4P6Vd5ZMMr7tXYs5Sn1GyLoyu'];
  for (const a of OLD) assert.equal(A.checkAddress(a).kind, 'match', a);
});

await ok('every contract and test mint shown on the tokens page is in the list', async () => {
  const html = read('tokens.html');
  const shown = [...html.matchAll(/<code id="ca-[a-z]+">([1-9A-HJ-NP-Za-km-z]{32,44})<\/code>/g)].map((m) => m[1]);
  assert.ok(shown.length >= 6, 'found the page\'s addresses');
  for (const a of shown) assert.equal(A.checkAddress(a).kind, 'match', a);
});

await ok('the Devnet test swap wallet and our tUSDC are matches, named as test only', async () => {
  const w = A.checkAddress('8rpGe7n2ua9jBRKMnrYWwkUGXedazosH1HXZ2JXmeTLx');
  assert.equal(w.kind, 'match'); assert.equal(w.entry.kind, 'test-wallet');
  const tw = A.resultText(w); assert.equal(tw.tone, 'test'); assert.match(tw.body, /test network/); assert.match(tw.body, /never real ones/);
  const u = A.checkAddress('12X6dGxFt7Wc68xHD8bVSC7BFY6GajU8Nage5MWeAdKd');
  assert.equal(u.kind, 'match'); assert.equal(u.entry.kind, 'test'); assert.match(A.resultText(u).body, /no money value/);
});

await ok('the developers panel shows the test swap wallet, and TEST sits on each icon, not beside the names', async () => {
  const html = read('tokens.html');
  assert.match(html, /<code id="ca-twallet">8rpGe7n2ua9jBRKMnrYWwkUGXedazosH1HXZ2JXmeTLx<\/code>/);
  const names = html.match(/<div class="tt-head">[\s\S]*?<\/h3>/g) || [];
  assert.equal(names.length, 4);
  for (const n of names) assert.doesNotMatch(n.replace(/<div class="tt-logo">[\s\S]*?<\/div>/, ''), /test-mark/, 'no TEST mark beside a token or wallet name');
  const icons = html.match(/<div class="tt-logo">[\s\S]*?<span class="test-mark">TEST<\/span><\/div>/g) || [];
  assert.equal(icons.length, 4, 'three test tokens and the test wallet each have TEST on the icon');
});

await ok('the tokens page has the checker form and loads its script and looks', async () => {
  const html = read('tokens.html');
  assert.match(html, /id="check-address"/);
  assert.match(html, /<form class="addr-check" id="addr-check"/);
  assert.match(html, /data-check-input/); assert.match(html, /data-check-msg aria-live="polite"/);
  assert.match(html, /\/liquidity\/address-check\/address-check\.css/);
  assert.match(html, /import \{ mountAddressCheck \} from "\/liquidity\/address-check\/address-check\.js/);
});

await ok('the result is built as text, never as HTML', async () => {
  const src = read('liquidity/address-check/address-check.js');
  assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/);
});

console.log(`\n${passed} passed`);
