'use strict';
// Linking a wallet from a phone's own browser through Phantom's or Solflare's deeplinks (Dec 25).
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
require(path.join(__dirname, '..', 'src', 'core', 'naclBox.js'));
require(path.join(__dirname, '..', 'src', 'walletDeeplink.js'));
const GB = globalThis.GBlinko, N = GB.NaclBox, D = GB.WalletDeeplink;

function store() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; }
const page = search => ({ origin: 'https://blinko.giddys.ca', pathname: '/', search, hash: '' });

test('connect, come back, sign, come back: the engine gets the address, then the signature', async () => {
  const st = store(); let opened = null;
  await D.start('phantom', { storage: st, location: page(''), go: u => { opened = new URL(u); } });
  assert.equal(opened.origin + opened.pathname, 'https://phantom.com/ul/v1/connect');
  assert.equal(opened.searchParams.get('redirect_link'), 'https://blinko.giddys.ca/');
  // the wallet's side: its own key pair, the shared key, the sealed answer
  const wallet = await N.keyPair(), dappPub = N.b58decode(opened.searchParams.get('dapp_encryption_public_key'));
  const key = await N.shared(wallet, dappPub);
  const seal = obj => { const nonce = N.randomNonce(); return { nonce: N.b58encode(nonce), data: N.b58encode(N.seal(new TextEncoder().encode(JSON.stringify(obj)), nonce, key)) }; };
  const c = seal({ public_key: '8czQvTCpkYdaHcxRnRbuiudfnkBWCoYfsszmnfoEvfGF', session: 'sess-1' });
  const back1 = page(`?phantom_encryption_public_key=${N.b58encode(wallet.publicKey)}&nonce=${c.nonce}&data=${c.data}`);
  assert.equal(D.returning(st, back1), true);
  const calls = [];
  const api = async (m, p, b) => { calls.push([m, p, b]); return p.endsWith('challenge') ? { message: 'blinko.giddys.ca wants you to link this wallet', nonce: 'n1' } : { me: { walletCards: ['golden-giddy'] } }; };
  const r1 = await D.resume({ storage: st, location: back1, history: null, api });
  assert.equal(r1.next, 'sign');
  assert.deepEqual(calls[0], ['POST', '/v1/wallet/challenge', { address: '8czQvTCpkYdaHcxRnRbuiudfnkBWCoYfsszmnfoEvfGF' }]);
  const sign = new URL(r1.url);
  assert.equal(sign.pathname, '/ul/v1/signMessage');
  const asked = JSON.parse(new TextDecoder().decode(N.open(N.b58decode(sign.searchParams.get('payload')), N.b58decode(sign.searchParams.get('nonce')), key)));
  assert.equal(new TextDecoder().decode(N.b58decode(asked.message)), 'blinko.giddys.ca wants you to link this wallet');
  assert.equal(asked.session, 'sess-1');
  const s2 = seal({ signature: 'SIG58' });
  const r2 = await D.resume({ storage: st, location: page(`?nonce=${s2.nonce}&data=${s2.data}`), history: null, api });
  assert.deepEqual(calls[1], ['POST', '/v1/wallet/verify', { nonce: 'n1', signature: 'SIG58' }]);
  assert.deepEqual(r2.done.me.walletCards, ['golden-giddy']);
  assert.equal(st.getItem('gb.walletDeeplink'), null, 'nothing kept once linked');
});

test('declined in the wallet app: nothing is sent and nothing is kept', async () => {
  const st = store();
  await D.start('solflare', { storage: st, location: page(''), go: () => {} });
  const r = await D.resume({ storage: st, location: page('?errorCode=4001&errorMessage=User+rejected'), history: null, api: async () => { throw new Error('no call'); } });
  assert.equal(r.declined, true);
  assert.equal(r.code, '4001', 'the wallet\u2019s error code comes back, so the game can say what happened');
  assert.equal(st.getItem('gb.walletDeeplink'), null);
});

test('a tampered answer is refused', async () => {
  const st = store(); let opened;
  await D.start('phantom', { storage: st, location: page(''), go: u => { opened = new URL(u); } });
  const wallet = await N.keyPair();
  const r = D.resume({ storage: st, location: page(`?phantom_encryption_public_key=${N.b58encode(wallet.publicKey)}&nonce=${N.b58encode(N.randomNonce())}&data=${N.b58encode(new Uint8Array(40))}`), history: null, api: async () => ({}) });
  await assert.rejects(r, /bad_answer/);
  assert.ok(opened);
});

test('return to vault: connect, the wallet signs the transfer (signTransaction, not the retired signAndSendTransaction), the engine sends it', async () => {
  const st = store(); let opened = null;
  await D.start('phantom', { storage: st, location: page(''), go: u => { opened = new URL(u); }, purpose: 'return', award: 'aw1', label: 'Golden Giddy #1 of 10', cluster: 'devnet' });
  assert.equal(opened.searchParams.get('cluster'), 'devnet');
  assert.equal(D.purpose(st), 'return');
  const wallet = await N.keyPair(), key = await N.shared(wallet, N.b58decode(opened.searchParams.get('dapp_encryption_public_key')));
  const seal = obj => { const nonce = N.randomNonce(); return { nonce: N.b58encode(nonce), data: N.b58encode(N.seal(new TextEncoder().encode(JSON.stringify(obj)), nonce, key)) }; };
  const holder = '8czQvTCpkYdaHcxRnRbuiudfnkBWCoYfsszmnfoEvfGF';
  const c = seal({ public_key: holder, session: 'sess-r' });
  const calls = [];
  const api = async (m, p, b) => { calls.push([m, p, b]); return p.endsWith('/return') ? { transaction: 'UNSIGNED58', holder, network: 'devnet' } : { signature: 'SIGR' }; };
  const r1 = await D.resume({ storage: st, location: page(`?phantom_encryption_public_key=${N.b58encode(wallet.publicKey)}&nonce=${c.nonce}&data=${c.data}`), history: null, api });
  assert.equal(r1.next, 'send');
  const ask = new URL(r1.url);
  assert.equal(ask.origin + ask.pathname, 'https://phantom.com/ul/v1/signTransaction');
  const asked = JSON.parse(new TextDecoder().decode(N.open(N.b58decode(ask.searchParams.get('payload')), N.b58decode(ask.searchParams.get('nonce')), key)));
  assert.deepEqual(asked, { transaction: 'UNSIGNED58', session: 'sess-r' });
  const s2 = seal({ transaction: 'SIGNED58' });
  const r2 = await D.resume({ storage: st, location: page(`?nonce=${s2.nonce}&data=${s2.data}`), history: null, api });
  assert.deepEqual(calls.map(x => x[1]), ['/v1/me/awards/aw1/return', '/v1/me/awards/aw1/send']);
  assert.deepEqual(calls[1][2], { transaction: 'SIGNED58' }, 'the engine gets exactly what the wallet signed');
  assert.deepEqual([r2.sent, r2.award, r2.signature], [true, 'aw1', 'SIGR']);
  assert.equal(st.getItem('gb.walletDeeplink'), null, 'nothing kept once sent');
});

test('return to vault from a different wallet: stopped before anything is signed', async () => {
  const st = store(); let opened;
  await D.start('solflare', { storage: st, location: page(''), go: u => { opened = new URL(u); }, purpose: 'return', award: 'aw2', label: 'X', cluster: 'devnet' });
  assert.equal(opened.origin + opened.pathname, 'https://solflare.com/ul/v1/connect');
  const wallet = await N.keyPair(), key = await N.shared(wallet, N.b58decode(opened.searchParams.get('dapp_encryption_public_key')));
  const nonce = N.randomNonce(), data = N.b58encode(N.seal(new TextEncoder().encode(JSON.stringify({ public_key: 'SomeoneElse', session: 's' })), nonce, key));
  const r = await D.resume({ storage: st, location: page(`?solflare_encryption_public_key=${N.b58encode(wallet.publicKey)}&nonce=${N.b58encode(nonce)}&data=${data}`), history: null, api: async () => ({ transaction: 'T', holder: 'TheHolder' }) });
  assert.equal(r.wrongWallet, true);
  assert.equal(st.getItem('gb.walletDeeplink'), null);
});

test('an answer that comes back to a browser with no link in progress is spotted as stray, and taken off the address', () => {
  const st = store();
  const back = page('?phantom_encryption_public_key=abc&nonce=n&data=d');
  assert.equal(D.returning(st, back), false);
  assert.equal(D.stray(st, back), true);
  assert.equal(D.stray(st, page('')), false, 'a plain visit is not stray');
  let replaced = null; D.dropAnswer(back, { replaceState: (a, b, u) => { replaced = u; } });
  assert.equal(replaced, '/');
});
