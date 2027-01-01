/* cabin-link shared/scan.js · sha256:da5e78c32b96baf8962392fa2cb2f25b4cc378fd3dfdabc2133a00613ab7269c · copied by cabin-link tools/sync.js: edit the shared file, then copy again */
/* ===== CABIN LINK SHARED: scan (cabin-link shared/scan.js; team 2 owns it from Dec 30 2026). =====
   Reads a QR code with the phone's camera, for codes made by qr.js (Blinko card swaps, Cabin Link pairing). Madden, Dec 31: "Build the
   camera scan", so one phone scans the other's swap code instead of copying and pasting it (the Play app had no camera permission).

   Two readers, picked once per phone:
     built-in   the browser's own BarcodeDetector, where it reads QR codes (Chrome and the Android app's WebView on most phones)
     jsQR       jsqr.js next to this file (Apache 2.0, copied unchanged), loaded only when there is no built-in reader (iPhone, Firefox)
   The camera is used for reading codes and nothing else: frames are looked at in memory, one every few hundred milliseconds, and never
   saved, drawn anywhere or sent. The app says so beside the picture (Google Play's Families rules ask for that).

   Works in a browser (window.CabinScan) and in Node 18+ for tests (module.exports; the camera parts need a browser).

   Public:
     CabinScan.hasCamera()                          -> true where the page can ask for a camera at all
     CabinScan.start(video, { onCode, onDenied, onLive, jsqrUrl })  -> { stop() }
        video     a <video> element to show the camera in (muted, playsinline)
        onCode    (text) once, when a code is read; the camera stops by itself
        onDenied  (why)  the camera was turned down or isn't there ('denied' | 'none' | 'error'): the app falls back to a paste box
        onLive    ()     the picture is showing
        jsqrUrl   where jsqr.js is, for the fallback reader (default: 'jsqr.js' next to the page)
     CabinScan.decode(imageData)                    -> text | null   (the fallback reader on one frame; used by tests)
     CabinScan.reader()                             -> Promise<'built-in' | 'jsqr'>  which reader this phone uses */
(function (root) {
  'use strict';

  var LOOK_MS = 250;      // how often a frame is looked at
  var MAX_SIDE = 640;     // frames are scaled down to this for the fallback reader (enough for a phone held 10 to 30 cm away)
  var loading = null;     // the fallback reader, loaded once

  function nav() { return root.navigator || null; }
  function hasCamera() { var n = nav(); return !!(n && n.mediaDevices && typeof n.mediaDevices.getUserMedia === 'function'); }

  /** The browser's own QR reader, or null (a BarcodeDetector that can't do QR codes counts as none). */
  function builtIn() {
    if (typeof root.BarcodeDetector !== 'function') return Promise.resolve(null);
    var ask = typeof root.BarcodeDetector.getSupportedFormats === 'function' ? root.BarcodeDetector.getSupportedFormats() : Promise.resolve(['qr_code']);
    return Promise.resolve(ask).then(function (f) {
      if (!f || f.indexOf('qr_code') < 0) return null;
      try { return new root.BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { return null; }
    }, function () { return null; });
  }
  /** jsqr.js, loaded by a script tag the first time it is needed. */
  function loadJsqr(url) {
    if (typeof root.jsQR === 'function') return Promise.resolve(root.jsQR);
    if (loading) return loading;
    var doc = root.document;
    if (!doc) return Promise.reject(new Error('no page'));
    loading = new Promise(function (resolve, reject) {
      var s = doc.createElement('script');
      s.src = url || 'jsqr.js'; s.async = true;
      s.onload = function () { typeof root.jsQR === 'function' ? resolve(root.jsQR) : reject(new Error('no reader')); };
      s.onerror = function () { loading = null; reject(new Error('no reader')); };
      doc.head.appendChild(s);
    });
    return loading;
  }
  function reader() { return builtIn().then(function (d) { return d ? 'built-in' : 'jsqr'; }); }

  /** The fallback reader on one frame of pixels ({ data, width, height }, RGBA). */
  function decode(img) {
    var J = root.jsQR;
    if (typeof J !== 'function' || !img) return null;
    var r = J(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });   // our codes are dark on light
    return r && r.data ? r.data : null;
  }

  function start(video, opts) {
    opts = opts || {};
    var live = true, stream = null, timer = null, canvas = null, ctx = null, done = false;
    function stop() {
      live = false;
      if (timer) { clearTimeout(timer); timer = null; }
      if (stream) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* already off */ } }); stream = null; }
      try { video.srcObject = null; } catch (e) { /* gone */ }
    }
    function found(text) { if (done || !live) return; done = true; stop(); if (opts.onCode) opts.onCode(String(text)); }
    function denied(why) { stop(); if (opts.onDenied) opts.onDenied(why); }
    if (!hasCamera()) { setTimeout(function () { denied('none'); }, 0); return { stop: stop }; }

    /** One frame for the fallback reader: the middle of the picture, scaled down, as pixels. */
    function frame() {
      var w = video.videoWidth, h = video.videoHeight;
      if (!w || !h) return null;
      var k = Math.min(1, MAX_SIDE / Math.max(w, h)), cw = Math.round(w * k), ch = Math.round(h * k);
      if (!canvas) { canvas = root.document.createElement('canvas'); ctx = canvas.getContext('2d', { willReadFrequently: true }); }
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      ctx.drawImage(video, 0, 0, cw, ch);
      return ctx.getImageData(0, 0, cw, ch);
    }

    nav().mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function (st) {
      stream = st;
      if (!live) { stop(); return null; }
      video.srcObject = st;
      return Promise.resolve(video.play()).then(function () { if (opts.onLive) opts.onLive(); });
    }, function (e) {
      var n = e && e.name;
      denied(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'none' : 'error');
      return null;
    }).then(function () {
      if (!live) return null;
      return builtIn().then(function (det) {
        var readOne = det
          ? function () { return det.detect(video).then(function (r) { return r && r[0] && r[0].rawValue ? r[0].rawValue : null; }); }
          : function () { return loadJsqr(opts.jsqrUrl).then(function () { return decode(frame()); }); };
        (function look() {
          if (!live) return;
          readOne().then(function (t) { if (t) found(t); else timer = setTimeout(look, LOOK_MS); },
            function () { timer = setTimeout(look, LOOK_MS * 2); });   // a frame that wasn't ready: try the next one
        })();
      });
    }).catch(function () { denied('error'); });
    return { stop: stop };
  }

  var api = { hasCamera: hasCamera, start: start, decode: decode, reader: reader, LOOK_MS: LOOK_MS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CabinScan = api;
})(typeof window !== 'undefined' ? window : globalThis);
