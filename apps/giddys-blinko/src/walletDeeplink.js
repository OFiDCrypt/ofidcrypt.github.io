/**
 * Link a wallet from a phone's own browser (Dec 25, Madden: the collection stays in the normal browser window and the wallet only signs).
 * Where no wallet lives in the browser itself, Phantom or Solflare opens through its deeplink, connects, comes back here, opens again to sign
 * the engine's one-time message, and comes back once more; then the engine checks the signature, as for any wallet. Works the same on
 * iPhone and Android. Signing proves the wallet is the player's: it costs nothing and moves nothing, and no key leaves the wallet app.
 * What has to survive the trips out to the wallet (our one-time key pair, the wallet's session, the engine's challenge) is kept on the phone
 * under one key and removed as soon as the link finishes or fails. Needs core/naclBox.js.
 * Returning a test card to the vault uses the wallet's signTransaction link and the engine sends the signed transfer (Dec 26: Phantom
 * retired its signAndSendTransaction link; signTransaction is what Phantom's and Solflare's docs list now). A wallet's error comes back
 * as { declined, code } so the game can say what happened.
 */
(function (GB) {
  'use strict';

  const KEY = 'gb.walletDeeplink', MAX_AGE = 15 * 60 * 1000;
  const WALLETS = {
    phantom: { name: 'Phantom', base: 'https://phantom.com/ul/v1/' },   // the address Phantom's docs give today
    solflare: { name: 'Solflare', base: 'https://solflare.com/ul/v1/' },
  };
  const N = () => GB.NaclBox;
  const read = st => { try { const v = JSON.parse(st.getItem(KEY) || 'null'); return v && Date.now() - v.t < MAX_AGE ? v : null; } catch (e) { return null; } };
  const write = (st, v) => st.setItem(KEY, JSON.stringify(Object.assign(v, { t: Date.now() })));
  const clear = st => { try { st.removeItem ? st.removeItem(KEY) : st.setItem(KEY, ''); } catch (e) { /* nothing kept */ } };
  const back = loc => loc.origin + loc.pathname;   // where the wallet sends the player back to
  const hexish = bytes => Array.from(bytes);
  const toBytes = arr => Uint8Array.from(arr);

  /** The wallet's answer in the address, if this page was opened by a wallet coming back: { wallet, params } or null. */
  function answer(loc) {
    const q = new URLSearchParams(loc.search || '');
    const w = Object.keys(WALLETS).find(id => q.has(`${id}_encryption_public_key`)) || (q.has('nonce') && q.has('data') ? 'any' : null) || (q.has('errorCode') ? 'any' : null);
    return w ? { wallet: w, params: q } : null;
  }
  /** Takes the wallet's answer off the address, so a reload does not run it twice. */
  function tidy(loc, hist) { if (hist && hist.replaceState) hist.replaceState(null, '', loc.pathname + (loc.hash || '')); }

  async function unseal(st, s, q) {
    const walletPub = q.get(`${s.wallet}_encryption_public_key`) || s.walletPub;
    if (!walletPub) throw new Error('no_wallet_key');
    s.walletPub = walletPub;
    const pair = { publicKey: toBytes(s.pk), secret: toBytes(s.sk) };
    const key = await N().shared(pair, N().b58decode(walletPub));
    const opened = N().open(N().b58decode(q.get('data')), N().b58decode(q.get('nonce')), key);
    if (!opened) throw new Error('bad_answer');
    return { json: JSON.parse(new TextDecoder().decode(opened)), key };
  }

  const WalletDeeplink = {
    wallets: WALLETS,
    /** True where the browser can make the one-time key (X25519): every current phone browser. */
    supported() { return !!(globalThis.crypto && globalThis.crypto.subtle && N()); },
    /** True when this page load is a wallet coming back with a link in progress. */
    returning(st, loc) { return !!(read(st) && answer(loc)); },
    /**
     * True when a wallet's answer is in the address but this browser has no link in progress (Dec 29: Phantom sends https redirects to the
     * phone's default browser, so a link started in another browser comes back where our one-time key isn't). The game says so and the
     * answer is taken off the address; nothing in it can be opened here anyway.
     */
    stray(st, loc) { return !read(st) && !!answer(loc); },
    /** Takes a stray answer off the address (see stray). */
    dropAnswer(loc, hist) { tidy(loc, hist); },
    /** What the link in progress is for ('link' or 'return'), or null. */
    purpose(st) { const s = read(st); return s ? s.purpose : null; },

    /** Opens the wallet app to connect. `go(url)` leaves the page (location.assign). */
    async start(id, { storage, location, go, purpose = 'link', award = null, label = null, cluster = 'mainnet-beta' }) {
      const w = WALLETS[id]; if (!w) throw new Error('unknown_wallet');
      const pair = await N().keyPair(); if (!pair) throw new Error('no_x25519');
      write(storage, { wallet: id, stage: 'connect', purpose, award, label, pk: hexish(pair.publicKey), sk: hexish(pair.secret) });
      const q = new URLSearchParams({ app_url: location.origin, dapp_encryption_public_key: N().b58encode(pair.publicKey), redirect_link: back(location), cluster });
      go(`${w.base}connect?${q}`);
    },

    /**
     * The wallet came back. After connecting: asks the engine for the message and returns { next: 'sign', wallet, go() } (call go() from a tap,
     * which opens the wallet to sign). After signing: sends the signature to the engine and returns { done: answer }. Declined: { declined: true }.
     * `api(method, path, body)` is the engine host's request.
     */
    async resume({ storage, location, history, api }) {
      const s = read(storage), a = answer(location);
      tidy(location, history);
      if (!s || !a) { clear(storage); return { lost: true }; }
      const q = a.params;
      if (q.has('errorCode')) { clear(storage); return { declined: true, wallet: s.wallet, purpose: s.purpose, label: s.label, code: String(q.get('errorCode')).slice(0, 12) }; }
      try {
        if (s.purpose === 'return') {   // Return to vault (testers): connect, the wallet signs the engine's transfer, the engine sends it
          const { json, key } = await unseal(storage, s, q);
          const path = `/v1/me/awards/${encodeURIComponent(s.award)}`;
          if (s.stage === 'connect') {
            const tx = await api('POST', `${path}/return`, {});
            if (json.public_key !== tx.holder) { clear(storage); return { wrongWallet: true, wallet: s.wallet, holder: tx.holder, label: s.label }; }
            const nonce = N().randomNonce();
            const payload = N().seal(new TextEncoder().encode(JSON.stringify({ transaction: tx.transaction, session: json.session })), nonce, key);
            write(storage, Object.assign(s, { stage: 'approve' }));
            const p = new URLSearchParams({ dapp_encryption_public_key: N().b58encode(toBytes(s.pk)), nonce: N().b58encode(nonce), redirect_link: back(location), payload: N().b58encode(payload) });
            return { next: 'send', wallet: s.wallet, label: s.label, url: `${WALLETS[s.wallet].base}signTransaction?${p}` };
          }
          clear(storage);
          const sent = await api('POST', `${path}/send`, { transaction: json.transaction });
          return { sent: true, wallet: s.wallet, award: s.award, label: s.label, signature: sent.signature };
        }
        if (s.stage === 'connect') {
          const { json, key } = await unseal(storage, s, q);
          const address = json.public_key, session = json.session;
          const ch = await api('POST', '/v1/wallet/challenge', { address });
          const nonce = N().randomNonce();
          const payload = N().seal(new TextEncoder().encode(JSON.stringify({ message: N().b58encode(new TextEncoder().encode(ch.message)), session, display: 'utf8' })), nonce, key);
          write(storage, Object.assign(s, { stage: 'sign', address, challenge: ch.nonce }));
          const p = new URLSearchParams({ dapp_encryption_public_key: N().b58encode(toBytes(s.pk)), nonce: N().b58encode(nonce), redirect_link: back(location), payload: N().b58encode(payload) });
          const url = `${WALLETS[s.wallet].base}signMessage?${p}`;
          return { next: 'sign', wallet: s.wallet, address, url };
        }
        const { json } = await unseal(storage, s, q);
        clear(storage);
        const ans = await api('POST', '/v1/wallet/verify', { nonce: s.challenge, signature: json.signature });
        return { done: ans, wallet: s.wallet };
      } catch (e) { clear(storage); throw e; }
    },
    _clear: clear,
  };
  GB.WalletDeeplink = WalletDeeplink;
})(globalThis.GBlinko = globalThis.GBlinko || {});
