/**
 * This phone's swap keys (card swaps step 2, offline; Madden, Dec 30: "Build offline swaps"). ECDSA P-256 key pairs made here with the
 * browser's own crypto (WebCrypto). The private half can't be read back out (made non-extractable) and stays in this browser's IndexedDB;
 * the public half is registered with the points engine while online (POST /v1/me/swap-keys). With no signal, the phone signs a swap's terms
 * (src/swapTerms.js) with it, and checks the other phone's signature with the public key in that phone's QR code.
 *
 * ONE KEY PER ACCOUNT ON THIS PHONE (fix Dec 31, Madden: a second account on the same phone, BkinoKing, kept being told to play online
 * first). The engine lets a key sign for one account only (409 key_taken), which is right: a phone key must never sign for two people.
 * Builds 139 to 149 kept one key per phone, so the second account's registration was refused and it never got set up. Now each account
 * signed in here gets its own pair (IndexedDB 'pair:<player>'), and the registrations are kept per account ('giddys-blinko-swap-keys').
 * The first account keeps the pair it already registered (the old 'pair' and 'giddys-blinko-swap-key'), so nobody has to set up again.
 *
 *   GB.SwapKeys.create({ request, subtle, store }) -> {
 *     ready(playerId)   makes this account's key if needed and registers it (once; remembered on the phone): -> true | false
 *     registeredFor(playerId)  true once this account's key on this phone is registered (works offline)
 *     publicKey(playerId)      that key's public half as spki base64url (for the QR code)
 *     sign(text, playerId)     -> signature, 64 raw bytes as base64url (the form the engine checks)
 *   }
 *   GB.SwapKeys.verify(spki, text, sig, subtle)  -> true | false   (the other phone's yes)
 * Leaving out playerId uses the phone's first key (tests, and the old one-key builds). subtle and store are for tests: by default
 * crypto.subtle and IndexedDB ('giddys-blinko-swaps', store 'keys').
 */
(function (GB) {
  'use strict';

  const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  const REGS = 'giddys-blinko-swap-keys';   // localStorage: { [player]: { keyId, spki } } for each account registered on this phone
  const OLD_REG = 'giddys-blinko-swap-key'; // builds 139-149: { player, keyId, spki } for the one key the phone had (read, never written)
  const FIRST = 'pair';                     // IndexedDB name of the phone's first pair (builds 139-149); later accounts: 'pair:<player>'

  const b64u = buf => { let s = ''; new Uint8Array(buf).forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => {
    const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(str).length + 3) % 4));
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  };
  const bytes = t => new TextEncoder().encode(t);

  /** IndexedDB holding key pairs by name (CryptoKey objects can be kept there without ever leaving the browser). */
  function idbStore() {
    const open = () =>
      new Promise((res, rej) => {
        const r = indexedDB.open('giddys-blinko-swaps', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('keys');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
    const run = (mode, fn) =>
      open().then(
        db =>
          new Promise((res, rej) => {
            const t = db.transaction('keys', mode);
            const q = fn(t.objectStore('keys'));
            t.oncomplete = () => res(q && q.result);
            t.onerror = () => rej(t.error);
          })
      );
    return { get: name => run('readonly', s => s.get(name)), set: (name, pair) => run('readwrite', s => s.put(pair, name)) };
  }
  const mem = () => { const v = new Map(); return { get: async name => v.get(name) || null, set: async (name, x) => { v.set(name, x); } }; };

  /** The accounts registered on this phone, with the old one-key record folded in (it named the first pair's account). */
  function regsRead() {
    let regs = {};
    try { regs = JSON.parse(globalThis.localStorage.getItem(REGS) || '{}') || {}; } catch (e) { regs = {}; }
    try {
      const old = JSON.parse(globalThis.localStorage.getItem(OLD_REG) || 'null');
      if (old && old.player && !regs[old.player]) regs[old.player] = { keyId: old.keyId, spki: old.spki, first: true };
    } catch (e) {
      /* none */
    }
    return regs;
  }
  function regsWrite(regs) { try { globalThis.localStorage.setItem(REGS, JSON.stringify(regs)); } catch (e) { /* private mode: asked again next time */ } }

  function create({ request, subtle, store }) {
    const S = subtle || (globalThis.crypto && globalThis.crypto.subtle);
    const keys = store || (typeof indexedDB !== 'undefined' ? idbStore() : mem());
    const loaded = new Map();   // pair name -> { pair, spki }

    /** Which stored pair is this account's: the first pair if the account registered it (or nobody did yet), else its own. */
    function nameFor(playerId) {
      if (!playerId) return FIRST;
      const regs = regsRead(), mine = regs[playerId];
      if (mine && mine.first) return FIRST;
      if (mine) return `${FIRST}:${playerId}`;
      return Object.values(regs).some(r => r.first) ? `${FIRST}:${playerId}` : FIRST;   // the first pair goes to the first account set up here
    }
    async function load(name, fresh) {
      if (!fresh && loaded.has(name)) return loaded.get(name);
      let pair = fresh ? null : await keys.get(name);
      if (!pair) { pair = await S.generateKey(ALG, false, ['sign', 'verify']); await keys.set(name, pair); }   // the private half is not extractable
      const k = { pair, spki: b64u(await S.exportKey('spki', pair.publicKey)) };   // the public half always can be
      loaded.set(name, k);
      return k;
    }
    async function ready(playerId) {
      if (!S || !playerId) return false;
      let name = nameFor(playerId), k = await load(name);
      const regs = regsRead();
      if (regs[playerId] && regs[playerId].spki === k.spki) return true;
      let ans;
      try { ans = await request('POST', '/v1/me/swap-keys', { publicKey: k.spki }); }
      catch (e) {
        if (!e || e.code !== 'key_taken') throw e;   // no signal or busy: tried again the next time the phone is online
        // This pair signs for another account (one set up here before this record existed): this account gets a pair of its own.
        name = `${FIRST}:${playerId}`; k = await load(name, true);
        ans = await request('POST', '/v1/me/swap-keys', { publicKey: k.spki });
      }
      regs[playerId] = { keyId: ans && ans.key && ans.key.id, spki: k.spki, first: name === FIRST };
      regsWrite(regs);
      return true;
    }
    const registeredFor = playerId => !!(playerId && regsRead()[playerId]);
    async function publicKey(playerId) { return (await load(nameFor(playerId))).spki; }
    async function sign(text, playerId) { const k = await load(nameFor(playerId)); return b64u(await S.sign(SIGN, k.pair.privateKey, bytes(text))); }
    return { ready, registeredFor, publicKey, sign };
  }

  async function verify(spki, text, sig, subtle) {
    try {
      const S = subtle || globalThis.crypto.subtle;
      const key = await S.importKey('spki', unb64u(spki), ALG, false, ['verify']);
      const raw = unb64u(sig);
      return raw.length === 64 && await S.verify(SIGN, key, raw, bytes(text));
    } catch (e) { return false; }
  }

  GB.SwapKeys = { create, verify, _b64u: b64u, _unb64u: unb64u };
})(globalThis.GBlinko = globalThis.GBlinko || {});
