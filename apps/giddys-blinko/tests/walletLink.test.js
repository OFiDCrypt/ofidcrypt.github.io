'use strict';
/** Link a wallet (Dec 25): Wallet Standard discovery, the signed message going to the engine, and the Golden Giddy page in the book. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

global.GBlinko = global.GBlinko || {};
require(path.join(__dirname, '..', 'src', 'config.js'));
require(path.join(__dirname, '..', 'src', 'walletLink.js'));
const GB = global.GBlinko;

function fakeWindow() {
  const handlers = {};
  return {
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    dispatchEvent(e) { (handlers[e.type] || []).forEach(fn => fn(e)); return true; },
    announce(wallet) { this.dispatchEvent(new this.CustomEvent('wallet-standard:register-wallet', { detail: api => api.register(wallet) })); },
  };
}

test('only Solana wallets that can connect and sign a message are offered', () => {
  GB.WalletLink._reset();
  const win = fakeWindow();
  GB.WalletLink.wallets(win);
  win.announce({ name: 'Signer', chains: ['solana:mainnet'], features: { 'standard:connect': {}, 'solana:signMessage': {} } });
  win.announce({ name: 'No sign', chains: ['solana:mainnet'], features: { 'standard:connect': {} } });
  win.announce({ name: 'Other chain', chains: ['eip155:1'], features: { 'standard:connect': {}, 'solana:signMessage': {} } });
  assert.deepEqual(GB.WalletLink.wallets(win).map(w => w.name), ['Signer']);
});

test('link: connect, ask the engine for the message, sign it in the wallet, send the signature back', async () => {
  const signed = [];
  const account = { address: '8czQvTCpkYdaHcxRnRbuiudfnkBWCoYfsszmnfoEvfGF' };
  const wallet = { name: 'Signer', features: {
    'standard:connect': { connect: async () => ({ accounts: [account] }) },
    'solana:signMessage': { signMessage: async ({ account: a, message }) => { signed.push([a.address, new TextDecoder().decode(message)]); return [{ signature: new Uint8Array([1, 2, 3]), signedMessage: message }]; } },
  } };
  const calls = [];
  const api = async (method, p, body) => {
    calls.push([method, p, body]);
    if (p === '/v1/wallet/challenge') return { nonce: 'n1', message: 'blinko.giddys.ca wants you to link this wallet' };
    return { linked: true, address: account.address, me: { walletCards: ['golden-giddy'] } };
  };
  const ans = await GB.WalletLink.link(wallet, api);
  assert.deepEqual(calls[0], ['POST', '/v1/wallet/challenge', { address: account.address }]);
  assert.deepEqual(signed, [[account.address, 'blinko.giddys.ca wants you to link this wallet']]);
  assert.deepEqual(calls[1], ['POST', '/v1/wallet/verify', { nonce: 'n1', signature: 'AQID' }]);
  assert.deepEqual(ans.me.walletCards, ['golden-giddy']);
});

test('Golden Giddy is a wallet card: never in the drop list or the CARDS count, ticker in place of stats', () => {
  const c = GB.CONFIG.card;
  assert.ok(!c.kinds.some(k => k.id === 'golden-giddy'), 'never drops in a round');
  const g = c.walletKinds.find(k => k.id === 'golden-giddy');
  assert.equal(g.ticker, '$GGIDDY');
  assert.equal(g.frame, 'gold');
  assert.equal(GB.sharedImages[g.slot], 'assets/cards/originals/golden-giddy.webp');
  assert.equal(GB.WalletLink.short('8czQvTCpkYdaHcxRnRbuiudfnkBWCoYfsszmnfoEvfGF'), '8czQ\u2026vfGF');
});

test('the book adds an Originals page only for a player whose wallet holds Golden Giddy', () => {
  require(path.join(__dirname, '..', 'src', 'view', 'cardBook.js'));
  const plain = GB.cardPages({ 'hero-giddy': 1 });
  assert.deepEqual(plain.map(p => p.id), ['challengers', 'heroes']);
  const withWallet = GB.cardPages({ 'golden-giddy': 1 });
  assert.deepEqual(withWallet.map(p => p.id), ['challengers', 'heroes', 'originals']);
  assert.deepEqual(withWallet[2].kinds.map(k => k.id), ['golden-giddy']);
});

test('the CARDS count adds a wallet card only for a player who holds it (1/9 with Golden Giddy, Madden Dec 25)', () => {
  const n = GB.CONFIG.card.kinds.length;
  assert.deepStrictEqual(GB.cardCount({}), { have: 0, total: n });
  assert.deepStrictEqual(GB.cardCount({ 'hero-giddy': 1 }), { have: 1, total: n });
  assert.deepStrictEqual(GB.cardCount({ 'golden-giddy': 1 }), { have: 1, total: n + 1 });
  assert.deepStrictEqual(GB.cardCount({ 'golden-giddy': 1, 'hero-giddy': 2 }), { have: 2, total: n + 1 });
});

test('a tester who can find Originals sees the whole Originals page, with Golden Giddy locked until won (Madden, Dec 25)', () => {
  require(path.join(__dirname, '..', 'src', 'view', 'cardBook.js'));
  const open = GB.cardPages({ 'hero-giddy': 1 }, { originals: true });
  assert.deepEqual(open.map(p => p.id), ['challengers', 'heroes', 'originals']);
  assert.deepEqual(open[2].kinds.map(k => k.id), ['golden-giddy'], 'shown even though not found yet (the tile is locked)');
  assert.deepEqual(GB.cardPages({ 'hero-giddy': 1 }, { originals: false }).map(p => p.id), ['challengers', 'heroes'], 'everyone else: only when held');
  assert.deepEqual(GB.cardCount({}), { have: 0, total: GB.CONFIG.card.kinds.length }, 'a locked Original adds nothing to the CARDS count');
});
