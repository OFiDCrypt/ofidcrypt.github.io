/* cabin-link shared/codes.js · sha256:ca14e6790cb0a1a1c08a334657d936d60b5abb505c5f7d0a917e51e6508efbef · copied by cabin-link tools/sync.js: edit the shared file, then copy again */
/* ===== CABIN LINK SHARED: codes (cabin-link shared/codes.js; team 2 owns it from Dec 30 2026). =====
   Packs what two phones pass to each other (a WebRTC description, or any small JSON message) into text that fits a QR code or a paste.
   One copy of this file is the source; tools/sync.js copies it byte for byte into each app (cabin-link public/, Blinko vendor/cabin-link/),
   each copy headed with this file's hash so a copy edited on its own fails that app's tests. Edit here, then run the sync.
   Works in a browser (window.CabinCodes) and in Node 18+ (module.exports).

   Public:
     CabinCodes.b64u(bytes) / unb64u(text)        base64url without padding
     CabinCodes.pack(desc)   -> Promise<'z…'|'j…'> a WebRTC description { type, sdp }, deflated where the browser can (z) or plain (j).
                                                  The same format Trip Sheet's Cabin Link and the rider page have used since Dec 19.
     CabinCodes.unpack(code) -> Promise<{ type, sdp }>   also takes a full link (…#o=CODE) or a CLR: reply prefix; rejects anything else
     CabinCodes.packJSON(prefix, obj) / unpackJSON(prefix, code) -> text / obj | null   small app messages (Blinko swap codes: 'GBSW1:') */
(function (root) {
  'use strict';
  function b64u(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(t) { t = String(t).replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function through(bytes, ts) { return new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

  function pack(desc) {
    var j = new TextEncoder().encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
    if (typeof CompressionStream === 'function') return through(j, new CompressionStream('deflate-raw')).then(function (z) { return 'z' + b64u(z); });
    return Promise.resolve('j' + b64u(j));
  }
  function unpack(code) {
    code = String(code || '').trim().replace(/^.*#[a-z]=/, '').replace(/^CLR:/, '').replace(/\s+/g, '');
    var k = code.charAt(0), body;
    try { body = unb64u(code.slice(1)); } catch (e) { return Promise.reject(new Error('code')); }
    var p = k === 'z' && typeof DecompressionStream === 'function' ? through(body, new DecompressionStream('deflate-raw')) : k === 'j' ? Promise.resolve(body) : Promise.reject(new Error('code'));
    return p.then(function (b) { var o = JSON.parse(new TextDecoder().decode(b)); if (!o || !/^v=0/.test(o.s || '')) throw new Error('code'); return { type: o.t, sdp: o.s }; });
  }
  function packJSON(prefix, obj) { return prefix + b64u(new TextEncoder().encode(JSON.stringify(obj))); }
  function unpackJSON(prefix, code) {
    try { var s = String(code || '').trim(); if (s.indexOf(prefix) !== 0) return null; return JSON.parse(new TextDecoder().decode(unb64u(s.slice(prefix.length)))); }
    catch (e) { return null; }
  }

  var api = { b64u: b64u, unb64u: unb64u, pack: pack, unpack: unpack, packJSON: packJSON, unpackJSON: unpackJSON };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CabinCodes = api;
})(typeof window !== 'undefined' ? window : globalThis);
