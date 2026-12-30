/**
 * This phone's swap key (card swaps step 2, offline; Madden, Dec 30: "Build offline swaps"). One ECDSA P-256 key pair made here with the
 * browser's own crypto (WebCrypto). The private half can't be read back out (made non-extractable) and stays in this browser's IndexedDB;
 * the public half is registered with the points engine while online (POST /v1/me/swap-keys). With no signal, the phone signs a swap's terms
 * (src/swapTerms.js) with it, and checks the other phone's signature with the public key in that phone's QR code.
 *
 *   GB.SwapKeys.create({ request, subtle, store }) -> {
 *     ready(playerId)   makes the key if needed and registers it for this account (once; remembered on the phone): -> true | false
 *     registeredFor(playerId)  true once this phone's key is registered for that account (works offline)
 *     publicKey()       the public key as spki base64url (for the QR code)
 *     sign(text)        -> signature, 64 raw bytes as base64url (the form the engine checks)
 *   }
 *   GB.SwapKeys.verify(spki, text, sig, subtle)  -> true | false   (the other phone's yes)
 * subtle and store are for tests: by default crypto.subtle and IndexedDB ('giddys-blinko-swaps', store 'keys').
 */
(function (GB) {
  'use strict';

  const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIGN = { name: 'ECDSA', hash: 'SHA-256' };
  const REG = 'giddys-blinko-swap-key';   // localStorage: { player, keyId, spki } once registered

  const b64u = buf => { let s = ''; new Uint8Array(buf).forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = str => { const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(str).length + 3) % 4)); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  const bytes = t => new TextEncoder().encode(t);

  /** IndexedDB holding one key pair (CryptoKey objects can be kept there without ever leaving the browser). */
  function idbStore() {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('giddys-blinko-swaps', 1); r.onupgradeneeded = () => r.result.createObjectStore('keys'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction('keys', mode); const q = fn(t.objectStore('keys')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }));
    return { get: () => run('readonly', s => s.get('pair')), set: pair => run('readwrite', s => s.put(pair, 'pair')) };
  }
  const mem = () => { let v = null; return { get: async () => v, set: async x => { v = x; } }; };

  function create({ request, subtle, store }) {
    const S = subtle || (globalThis.crypto && globalThis.crypto.subtle);
    const keys = store || (typeof indexedDB !== 'undefined' ? idbStore() : mem());
    let pair = null, spki = null;
    const reg = () => { try { return JSON.parse(globalThis.localStorage.getItem(REG) || 'null'); } catch (e) { return null; } };

    async function load() {
      if (pair) return pair;
      pair = await keys.get();
      if (!pair) { pair = await S.generateKey(ALG, false, ['sign', 'verify']); await keys.set(pair); }   // the private half is not extractable
      spki = b64u(await S.exportKey('spki', pair.publicKey));   // the public half always can be
      return pair;
    }
    async function ready(playerId) {
      if (!S || !playerId) return false;
      await load();
      const r = reg();
      if (r && r.player === playerId && r.spki === spki) return true;
      const ans = await request('POST', '/v1/me/swap-keys', { publicKey: spki });
      try { globalThis.localStorage.setItem(REG, JSON.stringify({ player: playerId, keyId: ans.key && ans.key.id, spki })); } catch (e) { /* private mode: asked again next time */ }
      return true;
    }
    const registeredFor = playerId => { const r = reg(); return !!(r && r.player === playerId); };
    async function publicKey() { await load(); return spki; }
    async function sign(text) { await load(); return b64u(await S.sign(SIGN, pair.privateKey, bytes(text))); }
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
