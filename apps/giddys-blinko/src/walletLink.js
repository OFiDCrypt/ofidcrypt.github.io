/**
 * Link a wallet (web only, Dec 25): the player's own Solana wallet app signs a one-time message from the points engine, which proves the
 * wallet is theirs. Signing costs nothing and moves nothing, and no key ever leaves the wallet app. Cards that wallet holds (Golden Giddy
 * first) then show in the collection. Store builds never load this.
 *
 * No library: wallets announce themselves with the Wallet Standard events (the same ones the site's wallet page uses), and only wallets that
 * can connect and sign a message on Solana are offered.
 */
(function (GB) {
  'use strict';

  const found = [];
  const register = (...ws) => { ws.forEach(w => { if (w && !found.includes(w)) found.push(w); }); return () => {}; };
  let listening = false;
  function listen(win) {
    if (listening || !win || !win.addEventListener) return;
    listening = true;
    win.addEventListener('wallet-standard:register-wallet', e => { try { e.detail({ register }); } catch (err) { /* a wallet that registers badly is skipped */ } });
    try { win.dispatchEvent(new win.CustomEvent('wallet-standard:app-ready', { detail: { register } })); } catch (err) { /* very old browser */ }
  }

  const canSign = w => !!(w && w.features && w.features['standard:connect'] && w.features['solana:signMessage']
    && (!Array.isArray(w.chains) || !w.chains.length || w.chains.some(c => String(c).startsWith('solana:'))));

  /** Bytes to base64, for the signature the engine checks. */
  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return (globalThis.btoa || (x => Buffer.from(x, 'binary').toString('base64')))(s);
  }

  const WalletLink = {
    /** Solana wallets in this browser that can sign a message (installed extensions, or the wallet app's own browser). */
    wallets(win) { listen(win || globalThis.window); return found.filter(canSign); },

    /**
     * Connects to the wallet, asks the engine for the message for that address, has the wallet sign it and sends the signature back.
     * `api(method, path, body)` is the engine host's request. Resolves with the engine's answer ({ linked, address, me }).
     */
    async link(wallet, api) {
      const conn = await wallet.features['standard:connect'].connect();
      const accounts = (conn && conn.accounts) || wallet.accounts || [];
      const account = accounts.find(a => a && a.address) || null;
      if (!account) throw new Error('no_account');
      const ch = await api('POST', '/v1/wallet/challenge', { address: account.address });
      const bytes = new TextEncoder().encode(ch.message);
      const out = await wallet.features['solana:signMessage'].signMessage({ account, message: bytes });
      const first = Array.isArray(out) ? out[0] : out;
      if (!first || !first.signature) throw new Error('not_signed');
      return api('POST', '/v1/wallet/verify', { nonce: ch.nonce, signature: toBase64(first.signature) });
    },

    /** "8czQ…vfGF": a wallet address shortened for the Account drawer. */
    short(address) { const a = String(address || ''); return a.length > 10 ? `${a.slice(0, 4)}\u2026${a.slice(-4)}` : a; },

    _reset() { found.length = 0; listening = false; },
  };

  GB.WalletLink = WalletLink;
})(globalThis.GBlinko = globalThis.GBlinko || {});
