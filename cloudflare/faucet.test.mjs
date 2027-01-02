// Checks the Devnet test token faucet box (liquidity/faucet/faucet.js, giddys.ca/tokens): the faucet's own wallet is caught on the page
// with its own message (Madden, Jan 2: he put that address in and got a wrong message), and Google's box is the compact one where the
// normal one would be cut off. Run: node cloudflare/faucet.test.mjs   (no network: the engine and Google are stand-ins)
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { copyEsm } from './load-middleware.mjs';

const root = copyEsm(['assets/js/site/servers.js', 'liquidity/wallet/redeem.js', 'liquidity/wallet/receipt.js', 'liquidity/faucet/faucet.js'], 'faucet-');
const R = await import(join(root, 'liquidity/wallet/redeem.js'));
globalThis.CSS ||= { escape: (s) => s };
const { mountFaucet } = await import(join(root, 'liquidity/faucet/faucet.js'));

let passed = 0;
const ok = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };
const FAUCET = '52mGgDZM8CzboMZ95DM3djebjTZnXX9nshzaai2YGe8G';
const MINE = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM';

/** A pretend form: the input, the check box, the button and the message line the page gives. */
function fakeForm() {
  const el = (extra = {}) => ({
    textContent: '',
    children: [],
    hidden: false,
    disabled: false,
    focus() {},
    replaceChildren() { this.children = []; },
    append(...c) { this.children.push(...c); },
    ...extra,
  });
  const parts = { '[data-faucet-address]': el({ value: '' }), '[data-faucet-check]': el({ hidden: true, clientWidth: 270 }), '[data-faucet-send]': el(), '[data-faucet-msg]': el() };
  let onSubmit = null;
  return {
    parts,
    form: { querySelector: (q) => parts[q] || null, addEventListener: (t, fn) => { if (t === 'submit') onSubmit = fn; } },
    submit: () => onSubmit({ preventDefault() {} }),
  };
}
const text = (m) => m.children.map((c) => c.textContent ?? c.data ?? '').join('');
globalThis.document ||= { createElement: () => ({ textContent: '' }), createTextNode: (data) => ({ data }) };

await ok('Google\'s box is compact where the normal one would be cut off, normal where it fits', async () => {
  assert.equal(R.captchaSize({ clientWidth: 270 }), 'compact');
  assert.equal(R.captchaSize({ clientWidth: 303 }), 'compact');
  assert.equal(R.captchaSize({ clientWidth: 304 }), 'normal', 'exactly room for it');
  assert.equal(R.captchaSize({ clientWidth: 360 }), 'normal');
  assert.equal(R.captchaSize(null), 'normal', 'no box measured: the normal size');
});

await ok('the faucet\'s own address gets its own plain message and never reaches the engine', async () => {
  const { parts, form, submit } = fakeForm();
  const posts = [];
  const fetch = async (url, opts) => { if (opts?.method === 'POST') posts.push(opts.body); return {
    ok: true,
    json: async () => ({ on: true, faucetAddress: FAUCET, drip: [] }),
  }; };
  const g = { render: (_el, o) => { g.size = o.size; return 1; }, getResponse: () => 'answer', reset() {} };
  const f = mountFaucet(form, { siteKey: 'k', api: 'https://engine.test', fetch, load: async () => g });
  await f.mountCheck();
  assert.equal(g.size, 'compact', 'a phone-width box gets the compact check');
  parts['[data-faucet-address]'].value = ` ${FAUCET} `;
  await submit();
  assert.equal(posts.length, 0);
  assert.match(text(parts['[data-faucet-msg]']), /faucet's own wallet.*your own Devnet wallet address/);
  parts['[data-faucet-address]'].value = MINE;
  await submit();
  assert.equal(posts.length, 1, 'a real wallet address is sent as before');
});

console.log(`${passed} passed`);
