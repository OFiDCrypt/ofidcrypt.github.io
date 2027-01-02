// Checks the wallet's Send sheet and token cards after Madden's Jan 2 notes (liquidity/wallet/send-sheet.js, wallet/currency.js):
// a Review that Solana never answers ends in words that name the step; the balance's whole units are bold; Demo mode's Worth
// about carries the TEST tag (no "test value" words); I hold cuts decimals as amounts grow. Run: node cloudflare/wallet-send.test.mjs
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { copyEsm } from './load-middleware.mjs';

const root = copyEsm(['liquidity/wallet/send-sheet.js', 'liquidity/wallet/send-transfer.js', 'liquidity/wallet/network.js', 'liquidity/ticker.js', 'assets/js/webapp/wallet/currency.js', 'assets/js/webapp/wallet/state.js'], 'wallet-send-');
let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// ---------- a small stand-in page ----------
function node(tag = 'div') {
  const n = { tag, textContent: '', value: '', hidden: false, disabled: false, checked: false, dataset: {}, style: {}, children: [], listeners: {},
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); },
      contains(c) { return this.set.has(c); },
    },
    addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); }, replaceChildren(...c) { this.children = c; }, append(...c) { this.children.push(...c); },
    get firstElementChild() { return this.children.find((c) => typeof c === 'object') || null; }, closest: () => null, focus() {} };
  Object.defineProperty(n, 'innerHTML', { set(v) { this.html = v; }, get() { return this.html || ''; } });
  return n;
}
const text = (n) => (typeof n === 'string' ? n : n.children.length ? n.children.map(text).join('') : n.textContent);
globalThis.document = { createElement: (t) => node(t) };
globalThis.addEventListener = () => {};
globalThis.GIDDYS_SERVERS = { swap: 'https://api.test' };

function page() {
  const ids = ['sendNet', 'sendForm', 'sendCheck', 'sendDone', 'sendToken', 'sendLogo', 'sendHave', 'sendHaveLabel', 'sendTo', 'sendPaste', 'sendAmount', 'sendMax',
    'sendWorth', 'sendMsg', 'sendReview', 'sendCheckLogo', 'sendCheckAmount', 'sendCheckWorth', 'sendCheckTo', 'sendCheckFee', 'sendCheckAccountRow', 'sendCheckAccount',
    'sendWarnings', 'sendChecked', 'sendCheckMsg', 'sendGo', 'sendBack', 'sendDoneText', 'sendDoneLink', 'sendDoneClose'];
  const els = Object.fromEntries(ids.map((id) => [id, node()]));
  const sum = node(); els.sendWorth.closest = () => sum;
  return { els, sum, root: Object.assign(node(), { querySelector: (q) => els[q.slice(1)] }) };
}
const click = async (n) => { for (const fn of n.listeners.click || []) await fn(); };

/** A stand-in web3: keys are plain strings; the connection answers getBalance and never answers anything after it. */
function web3With({ hang }) {
  class PublicKey { constructor(s) { if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) throw new Error('bad'); this.s = s; }
    toBase58() { return this.s; } toBytes() { return new Uint8Array(32); } toBuffer() { return new Uint8Array(32); } static isOnCurve() { return true; } }
  class Connection { constructor(url, cfg) { this.cfg = cfg; }
    async getBalance() { return 26876131000; }
    async getAccountInfo() { return null; }
    async getLatestBlockhash() { if (hang) { const err = new DOMException('The operation was aborted due to timeout', 'TimeoutError'); throw err; } return { blockhash: 'x', lastValidBlockHeight: 1 }; } }
  class TransactionInstruction { constructor(o) { Object.assign(this, o); } }
  return { PublicKey, Connection, TransactionInstruction };
}

const S = await import(join(root, 'liquidity/wallet/send-sheet.js'));
const C = await import(join(root, 'assets/js/webapp/wallet/currency.js'));
const T = await import(join(root, 'liquidity/wallet/send-transfer.js'));
const FROM = 'H7Y27MGoWa3MBUyvgcv1KNVbLPv1b5NEpiHZdnhwAo6C', TO = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';
function sheet(opts = {}) {
  const p = page();
  const s = S.createSendSheet({ root: p.root, web3: web3With(opts), tokens: { SOL: {} }, symbols: ['SOL'], label: (x) => x, priceUsd: () => 60, money: (u) => `$${u.toFixed(2)} CAD`,
    address: () => FROM, network: () => ({ name: 'devnet', tokens: { SOL: { mint: null, decimals: 9 } } }), connect() {}, signAndSend: async () => 'sig' });
  s.open('SOL');
  return { ...p, s };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

await ok('every call the sheet makes to Solana has a time limit', async () => {
  let cfg; const w = web3With({}); const Orig = w.Connection; w.Connection = class extends Orig { constructor(u, c) { super(u, c); cfg = c; } };
  const p = page();
  S.createSendSheet({
    root: p.root,
    web3: w,
    tokens: {},
    symbols: ['SOL'],
    label: (x) => x,
    priceUsd: () => 0,
    money: String,
    address: () => FROM,
    network: () => ({ name: 'devnet', tokens: null }),
    connect() {},
    signAndSend: async () => '',
  }).open('SOL');
  assert.equal(typeof cfg.fetch, 'function');
});

await ok('a Review the test network never answers ends in words that name the step, and Review comes back', async () => {
  const { els } = sheet({ hang: true });
  await settle();
  els.sendTo.value = TO; els.sendAmount.value = '1';
  for (const fn of els.sendAmount.listeners.input) fn();
  await click(els.sendReview);
  assert.equal(els.sendMsg.textContent, "Solana's test network didn't answer while getting the network fee. Nothing was sent. Please try again.");
  assert.equal(els.sendReview.textContent, 'Review');
  assert.equal(els.sendReview.disabled, false);
});

await ok('what Review finds stays on the line (it was wiped at once before)', async () => {
  const { els } = sheet({});
  await settle();
  els.sendTo.value = FROM; els.sendAmount.value = '1';
  for (const fn of els.sendAmount.listeners.input) fn();
  await click(els.sendReview);
  assert.equal(els.sendMsg.textContent, "That's your own address. Enter the other person's wallet address.");
});

await ok('the balance shows its whole units in bold, the decimals plain', async () => {
  const { els } = sheet({});
  await settle();
  const span = els.sendHave.children[0];
  assert.equal(span.children[0].tag, 'b'); assert.equal(span.children[0].textContent, '26');
  assert.equal(text(span), '26.876131');
});

await ok('Demo mode: Worth about has the TEST tag and no "test value" words', async () => {
  const { els, sum } = sheet({});
  await settle();
  els.sendAmount.value = '1';
  for (const fn of els.sendAmount.listeners.input) fn();
  assert.equal(els.sendWorth.textContent, '$60.00 CAD');
  assert.ok(sum.classList.contains('is-test'));
});

await ok('a SOL send is the System program transfer written out here: 2, then the lamports, little-endian', async () => {
  assert.equal(Buffer.from(T.solTransferData(1000000000n)).toString('hex'), '0200000000ca9a3b00000000');
  assert.equal(Buffer.from(T.solTransferData(1n)).toString('hex'), '020000000100000000000000');
});

await ok('I hold cuts decimals as the amount grows, never rounding up', async () => {
  assert.equal(C.holdAmount('6787484.07806'), '6,787,484');
  assert.equal(C.holdAmount('1107.2459'), '1,107.24');
  assert.equal(C.holdAmount('26.8761319'), '26.876');
  assert.equal(C.holdAmount('0.5'), '0.5');
  assert.equal(C.holdAmount('12.000'), '12');
  assert.equal(C.holdAmount('oops'), '0');
});

console.log(`${passed} passed`);
