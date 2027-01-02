/**
 * The small piece of NaCl that Phantom's and Solflare's deeplinks use (Dec 25): an X25519 key pair (WebCrypto), the shared key
 * (crypto_box_beforenm: HSalsa20 over the X25519 secret), and XSalsa20-Poly1305 to seal and open the JSON the wallet app sends back.
 * Plain JavaScript, no library (Madden's rule). Also base58, the way Solana writes keys and signatures.
 * Only ever used to prove a wallet is the player's: nothing here can move money.
 */
(function (GB) {
  'use strict';

  // ---- base58 ----
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58encode(bytes) {
    const d = [];
    for (const b of bytes) { let c = b; for (let i = 0; i < d.length; i++) { c += d[i] << 8; d[i] = c % 58; c = (c / 58) | 0; } while (c) { d.push(c % 58); c = (c / 58) | 0; } }
    let out = ''; for (const b of bytes) { if (b) break; out += '1'; }
    for (let i = d.length - 1; i >= 0; i--) out += B58[d[i]];
    return out;
  }
  function b58decode(str) {
    const b = [];
    for (const ch of String(str)) {
      let c = B58.indexOf(ch); if (c < 0) throw new Error('bad base58');
      for (let i = 0; i < b.length; i++) { c += b[i] * 58; b[i] = c & 255; c >>= 8; }
      while (c) { b.push(c & 255); c >>= 8; }
    }
    for (const ch of String(str)) { if (ch !== '1') break; b.push(0); }
    return Uint8Array.from(b.reverse());
  }

  // ---- Salsa20 core ----
  const rotl = (v, n) => (v << n) | (v >>> (32 - n));
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];   // "expand 32-byte k"
  /** 20 rounds over the 16-word state; `hsalsa` returns words 0,5,10,15,6,7,8,9 without the feed-forward. */
  function core(k, n16, hsalsa) {
    const x = [
      SIGMA[0],
      u32(k, 0),
      u32(k, 4),
      u32(k, 8),
      u32(k, 12),
      SIGMA[1],
      u32(n16, 0),
      u32(n16, 4),
      u32(n16, 8),
      u32(n16, 12),
      SIGMA[2],
      u32(k, 16),
      u32(k, 20),
      u32(k, 24),
      u32(k, 28),
      SIGMA[3],
    ];
    const s = x.slice();
    const qr = (a, b, c, d) => { s[b] ^= rotl((s[a] + s[d]) | 0, 7); s[c] ^= rotl((s[b] + s[a]) | 0, 9); s[d] ^= rotl((s[c] + s[b]) | 0, 13); s[a] ^= rotl((s[d] + s[c]) | 0, 18); };
    for (let i = 0; i < 10; i++) {
      qr(0, 4, 8, 12); qr(5, 9, 13, 1); qr(10, 14, 2, 6); qr(15, 3, 7, 11);
      qr(0, 1, 2, 3); qr(5, 6, 7, 4); qr(10, 11, 8, 9); qr(15, 12, 13, 14);
    }
    const words = hsalsa ? [0, 5, 10, 15, 6, 7, 8, 9].map(i => s[i] >>> 0) : s.map((v, i) => (v + x[i]) >>> 0);
    const out = new Uint8Array(words.length * 4);
    words.forEach((w, i) => { out[i * 4] = w & 255; out[i * 4 + 1] = (w >>> 8) & 255; out[i * 4 + 2] = (w >>> 16) & 255; out[i * 4 + 3] = w >>> 24; });
    return out;
  }
  const hsalsa20 = (key, n16) => core(key, n16, true);
  /** XSalsa20 keystream of `len` bytes for a 24-byte nonce. */
  function xsalsaStream(key, nonce, len) {
    const sub = hsalsa20(key, nonce.subarray(0, 16)), out = new Uint8Array(len), n = new Uint8Array(16);
    n.set(nonce.subarray(16, 24), 0);
    for (let blk = 0, o = 0; o < len; blk++, o += 64) {
      let c = blk; for (let i = 8; i < 16; i++) { n[i] = c & 255; c = Math.floor(c / 256); }
      const ks = core(sub, n, false); out.set(ks.subarray(0, Math.min(64, len - o)), o);
    }
    return out;
  }

  // ---- Poly1305 (BigInt: short messages only) ----
  function poly1305(key, msg) {
    const le = b => b.reduceRight((a, v) => (a << 8n) | BigInt(v), 0n);
    const r = le(key.subarray(0, 16)) & 0x0ffffffc0ffffffc0ffffffc0fffffffn, s = le(key.subarray(16, 32)), p = (1n << 130n) - 5n;
    let h = 0n;
    for (let i = 0; i < msg.length; i += 16) {
      const chunk = msg.subarray(i, i + 16);
      h = ((h + le(chunk) + (1n << BigInt(8 * chunk.length))) * r) % p;
    }
    h = (h + s) & ((1n << 128n) - 1n);
    const out = new Uint8Array(16); for (let i = 0; i < 16; i++) { out[i] = Number(h & 255n); h >>= 8n; }
    return out;
  }

  /** secretbox: tag (16) + ciphertext. */
  function seal(msg, nonce, key) {
    const ks = xsalsaStream(key, nonce, 32 + msg.length), c = new Uint8Array(msg.length);
    for (let i = 0; i < msg.length; i++) c[i] = msg[i] ^ ks[32 + i];
    const out = new Uint8Array(16 + c.length); out.set(poly1305(ks.subarray(0, 32), c), 0); out.set(c, 16);
    return out;
  }
  /** Opens a secretbox, or null when the tag does not match. */
  function open(box, nonce, key) {
    if (box.length < 16) return null;
    const c = box.subarray(16), ks = xsalsaStream(key, nonce, 32 + c.length), tag = poly1305(ks.subarray(0, 32), c);
    let diff = 0; for (let i = 0; i < 16; i++) diff |= tag[i] ^ box[i];
    if (diff) return null;
    const m = new Uint8Array(c.length); for (let i = 0; i < c.length; i++) m[i] = c[i] ^ ks[32 + i];
    return m;
  }

  // ---- X25519 (WebCrypto) ----
  const subtle = () => (globalThis.crypto && globalThis.crypto.subtle) || null;
  const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
  /** A fresh key pair: { publicKey (32 bytes), secret (32 bytes) }. Null where the browser has no X25519. */
  async function keyPair() {
    const S = subtle(); if (!S) return null;
    try {
      const kp = await S.generateKey({ name: 'X25519' }, true, ['deriveBits']);
      const jwk = await S.exportKey('jwk', kp.privateKey);
      return { publicKey: unb64u(jwk.x), secret: unb64u(jwk.d) };
    } catch (e) { return null; }
  }
  /** crypto_box_beforenm: the key both sides share, from our pair and their public key. */
  async function shared(pair, theirPublic) {
    const S = subtle();
    const pub = await S.importKey('raw', theirPublic, { name: 'X25519' }, false, []);
    const ours = await S.importKey('jwk', { kty: 'OKP', crv: 'X25519', d: b64u(pair.secret), x: b64u(pair.publicKey) }, { name: 'X25519' }, false, ['deriveBits']);
    const dh = new Uint8Array(await S.deriveBits({ name: 'X25519', public: pub }, ours, 256));
    return hsalsa20(dh, new Uint8Array(16));
  }

  GB.NaclBox = { b58encode, b58decode, seal, open, keyPair, shared, hsalsa20, poly1305, randomNonce: () => (globalThis.crypto.getRandomValues(new Uint8Array(24))) };
})(globalThis.GBlinko = globalThis.GBlinko || {});
