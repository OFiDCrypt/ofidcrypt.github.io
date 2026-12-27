// Checks the shared redeem module (liquidity/wallet/redeem.js) and the two pages that use it
// (redeem.html and wallet.html with assets/js/webapp/wallet.js). Run: node cloudflare/redeem.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyEsm } from './load-middleware.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
// The module is a browser ES module in a CommonJS package: copy it with the files it imports into a folder that says ESM.
const R = await import(join(copyEsm(['assets/js/site/servers.js', 'liquidity/wallet/redeem.js', 'liquidity/wallet/receipt.js'], 'redeem-'), 'liquidity/wallet/redeem.js'));
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };

const CODE = '1234567890123';
const WALLET = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
const SIG = '5'.repeat(88);
const fakeFetch = (reply, seen = []) => async (url, opts) => { seen.push({ url, opts }); return { json: async () => reply }; };

// ---------- checks ----------
ok(R.isGiftCode(CODE) && R.isGiftCode(` ${CODE} `), '13 digits pass');
ok(!R.isGiftCode('123') && !R.isGiftCode('12345678901234') && !R.isGiftCode('12345678901a3'), 'other codes fail');
ok(R.isSolanaAddress(WALLET), 'a Solana address passes');
ok(!R.isSolanaAddress('0OIl' + WALLET.slice(4)) && !R.isSolanaAddress('short'), 'non-base58 or short fails');

// ---------- way 1: redeem into a wallet ----------
{
  const seen = [];
  const r = await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: fakeFetch({ success: true, amount: 5, token_name: 'GIDDY', transaction_hash: SIG }, seen) });
  ok(r.ok && r.amount === '5' && r.token === 'GIDDY' && r.solscanUrl === `https://solscan.io/tx/${SIG}`, 'success is read');
  ok(seen.length === 1 && seen[0].url === R.REDEEM_URL, 'one call, to the live server only');
  ok(JSON.parse(seen[0].opts.body).linkId === CODE && seen[0].opts.signal, 'sends the code, with a time limit');
}
{
  const r = await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: fakeFetch({ success: true, transaction_hash: '"><img src=x onerror=alert(1)>' }) });
  ok(r.ok && r.solscanUrl === '' && r.signature === '', 'a transaction that is not a Solana signature gets no link');
}
{
  const r = await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: fakeFetch({ success: false, message: 'Code already used' }) });
  ok(!r.ok && r.message === 'Code already used', "the server's own message is passed on");
}
{
  const r = await R.redeemToWallet({ code: CODE, wallet: WALLET, fetch: async () => { throw new Error('offline'); } });
  ok(!r.ok && /could not be reached/.test(r.message), 'a network failure is a message, not a crash');
}
{
  let called = false;
  const r = await R.redeemToWallet({ code: '123', wallet: WALLET, fetch: async () => { called = true; } });
  ok(!r.ok && !called, 'a bad code is stopped before the server');
}

// ---------- way 2: Kinnected ----------
ok(R.kinnectedRedeemUrl(CODE) === `https://kinnected-links.com/k7m9x2qw8e4r5t6y/pay.html?id=${CODE}`, 'Kinnected address');
ok(R.kinnectedRedeemUrl('12<b>') === '', 'no Kinnected address for a bad code');

// ---------- receipt is text, never HTML ----------
{
  // A tiny stand-in for the browser's document: enough for renderReceipt.
  const el = (tag) => ({ tag, children: [], textContent: '', append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = c; } });
  globalThis.document = { createElement: el };
  const box = el('div');
  R.renderReceipt(box, { amount: '<script>x</script>', token: '', model: '', signature: SIG, solscanUrl: `https://solscan.io/tx/${SIG}` });
  const values = box.children.map((row) => row.children[1]);
  ok(box.children.length === 3 && values[0].textContent === '<script>x</script>', 'server text stays text');
  ok(values[2].tag === 'a' && values[2].href.endsWith(SIG), 'transaction link');
  ok(!('innerHTML' in values[0]), 'no HTML is written');
  delete globalThis.document;
}

// ---------- both pages use the one module ----------
const page = read('redeem.html'), wallet = read('wallet.html'), walletJs = read('assets/js/webapp/wallet.js'), pageJs = read('liquidity/wallet/redeem-page.js');
for (const [name, src] of [['redeem.html', page], ['wallet.js', walletJs], ['redeem-page.js', pageJs]]) {
  ok(!/127\.0\.0\.1|localhost:5000|secure-redeem/.test(src), `${name}: no server addresses of its own`);
}
ok(pageJs.includes("from './redeem.js'") && walletJs.includes("liquidity/wallet/redeem.js'"), 'both import the module');
ok(page.includes('/liquidity/wallet/redeem-page.js') && !/onclick=/.test(page), 'redeem page: module script, no inline handlers');
ok(page.includes('id="kinnected-btn"') && wallet.includes('id="redeem-kinnected-btn"'), 'both pages have both ways');
ok(!wallet.includes('redeemInKinnected') && !walletJs.includes('redeemInKinnected'), 'Kinnected button has one handler');
ok(!/redeem-result-details'\)\.innerHTML/.test(walletJs), 'wallet receipt not written as HTML');
console.log(`redeem: ${n} checks passed`);
