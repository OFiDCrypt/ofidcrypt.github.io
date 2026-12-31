/* cabin-link shared/link.js · sha256:6cde70536603d743e499a17a497d15c5585726b70b1a63a1e042f644f32a8e2f · copied by cabin-link tools/sync.js: edit the shared file, then copy again */
/* ===== CABIN LINK SHARED: link (cabin-link shared/link.js; team 2 owns it from Dec 30 2026). =====
   A small two-phone message link that any app can use, with one message type per feature, so Trip Sheet's Cabin Link and Blinko's card
   swaps share one piece of code (Madden, Dec 29: keep the cabin-link code "aligned/shared"; Dec 30: "You can take charge of the shared
   cabin link code", Bluetooth in the Play app "with wifi fall back", and "consider the iPhone build as that will come next").

   Layers (each swappable on its own):
     1. a PIPE moves text between two phones. Two kinds today:
          wifi  WebRTC data channel. The two phones swap an offer and an answer (as QR codes, a paste, or the pairing relay with signal).
                Works in any modern browser and in the apps; needs both phones on the same Wi-Fi or hotspot when there is no signal.
          ble   Bluetooth Low Energy through a native plug-in named CabinBle (Blinko's Android app: mobile/android/.../CabinBlePlugin.java).
                The iPhone app will add the same plug-in with the same calls (see BLE_API below), and nothing here changes.
     2. FRAMES split a message that is too big for one pipe write (Bluetooth sends ~180 bytes at a time) and join it back.
     3. a LINK says hello both ways (app, name, a random token) and gives both phones the same 4-character match code, so two people in a
        crowd can see they linked the right phones. Then: link.send(kind, obj), link.on(kind, fn), link.close().
   Nothing here signs, stores or decides anything: apps put their own checks on top (Blinko's swap codes are signed per phone).

   Works in a browser (window.CabinLink) and in Node 18+ for tests (module.exports). One copy is the source; tools/sync.js copies it into
   each app with a hash header (see shared/README.md).

   BLE_API (the native plug-in CabinBle; Android now, iPhone later, the same names and shapes):
     isAvailable() -> { available, reason? }          Bluetooth on, permissions granted (asks for them once)
     start({ service, token, name }) / stop()        advertise this phone and scan for others with the same service
     connect({ id }) / disconnect({ id })            become the central for a phone that was found
     send({ id, data })                              data: base64 of up to MAX_BLE bytes
     events: 'found' { id, token, name, rssi } · 'connected' { id, role: 'central'|'peripheral' } · 'data' { id, data } · 'disconnected' { id } */
(function (root) {
  'use strict';

  var CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // the same easy alphabet as pairing codes
  var MAX_BLE = 180;                              // bytes per Bluetooth write (under the 185 most phones agree to; the plug-in asks for more)
  var SERVICE = '6a1f0c9e-2b7d-4c3a-9e51-0c1d5ab1e7a0';   // Cabin Link's Bluetooth service id; apps tell their own phones apart by `app` in hello

  // ---------- text <-> bytes, for pipes that move bytes ----------
  function utf8(s) { return new TextEncoder().encode(s); }
  function text(b) { return new TextDecoder().decode(b); }
  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function unb64(t) { var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }

  // ---------- 2. frames: "<id>:<i>/<n>:<part>" when a message is longer than the pipe takes at once ----------
  var seq = 0;
  /** Splits one message into frames of at most `max` bytes each (whole message as one frame when it fits). */
  function split(msg, max) {
    var bytes = utf8(msg);
    if (!max || bytes.length <= max) return ['=' + msg];
    var id = (++seq % 1e6).toString(36), parts = [], room = max - 24, i = 0;
    while (i < bytes.length) { var end = Math.min(bytes.length, i + room); while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--; parts.push(text(bytes.slice(i, end))); i = end; }
    return parts.map(function (p, n) { return '~' + id + ':' + n + '/' + parts.length + ':' + p; });
  }
  /** Joins frames back; calls done(message) once a message is whole. Parts of a message that never completes are dropped after 30 s. */
  function joiner(done) {
    var open = {};
    return function (frame) {
      if (frame.charAt(0) === '=') return done(frame.slice(1));
      var m = /^~([0-9a-z]+):(\d+)\/(\d+):([\s\S]*)$/.exec(frame);
      if (!m) return;
      var id = m[1], i = +m[2], n = +m[3], o = open[id] || (open[id] = { got: 0, parts: new Array(n), at: Date.now() });
      if (o.parts[i] === undefined) { o.parts[i] = m[4]; o.got++; }
      if (o.got === n) { delete open[id]; done(o.parts.join('')); }
      Object.keys(open).forEach(function (k) { if (Date.now() - open[k].at > 30000) delete open[k]; });
    };
  }

  // ---------- 3. the link: hello both ways, the match code, then messages by kind ----------
  function token() { var b = new Uint8Array(8); (root.crypto || globalThis.crypto).getRandomValues(b); var s = ''; for (var i = 0; i < 8; i++) s += CODE[b[i] % CODE.length]; return s; }
  /** The same 4 characters on both phones: from both tokens, whichever order they arrive in (FNV-1a; for eyes, not for security). */
  function matchCode(t1, t2) {
    var s = [t1, t2].sort().join('|'), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    var out = ''; for (var j = 0; j < 4; j++) { out += CODE[h % CODE.length]; h = Math.floor(h / CODE.length); }
    return out;
  }

  /**
   * Makes a link over a pipe: { via, maxChunk, send(text), onText(fn), onClose(fn), close() }.
   * me: { app, name, token? } -> Promise<link> once both hellos are in. link: { via, me, them { app, name, token }, match, send(kind, obj),
   * on(kind, fn), onClose(fn), close(), open }. A hello from another app ends the link (a Trip Sheet rider phone is not a swap partner).
   */
  function linkOver(pipe, me, opts) {
    opts = opts || {};
    var mine = { app: String(me.app || ''), name: String(me.name || '').slice(0, 40), token: me.token || token() };
    var handlers = {}, closers = [], them = null, open = true;
    var link = { via: pipe.via, me: mine, them: null, match: null, open: true };
    link.send = function (kind, obj) {
      if (!open) throw new Error('link closed');
      var msg = JSON.stringify(Object.assign({}, obj || {}, { k: String(kind) }));
      split(msg, pipe.maxChunk).forEach(function (f) { pipe.send(f); });
    };
    link.on = function (kind, fn) { (handlers[kind] = handlers[kind] || []).push(fn); return link; };
    link.onClose = function (fn) { closers.push(fn); return link; };
    link.close = function () { if (!open) return; open = false; link.open = false; try { pipe.close(); } catch (e) { /* already gone */ } closers.forEach(function (f) { try { f(); } catch (e) { /* one listener's fault */ } }); };
    /** Waits for the next message of this kind (or rejects after ms, or when the link closes). */
    link.next = function (kind, ms) {
      return new Promise(function (resolve, reject) {
        var t = ms ? setTimeout(function () { reject(new Error('timeout')); }, ms) : null, done = false;
        link.on(kind, function (m) { if (done) return; done = true; if (t) clearTimeout(t); resolve(m); });
        link.onClose(function () { if (done) return; done = true; if (t) clearTimeout(t); reject(new Error('closed')); });
      });
    };
    pipe.onClose(function () { link.close(); });
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('no hello')); link.close(); }, opts.helloMs || 15000);
      link.onClose(function () { if (!them) { clearTimeout(t); reject(new Error('closed')); } });   // gone before the hello: say so at once
      pipe.onText(joiner(function (msg) {
        var m; try { m = JSON.parse(msg); } catch (e) { return; }
        if (!m || typeof m.k !== 'string') return;
        if (m.k === 'hello') {
          if (them) return;
          if (String(m.app || '') !== mine.app) { clearTimeout(t); reject(new Error('other app')); link.close(); return; }
          them = { app: String(m.app), name: String(m.name || '').slice(0, 40), token: String(m.token || '') };
          // Say hello once more, marked as an answer: our first hello may have gone before the other phone was listening (a Bluetooth
          // phone not yet subscribed, a data channel that opened on one side first). An answer is never answered, so this stops here.
          if (!m.back) { try { split(JSON.stringify({ k: 'hello', back: true, app: mine.app, name: mine.name, token: mine.token }), pipe.maxChunk).forEach(function (f) { pipe.send(f); }); } catch (e) { /* the link closes on its own */ } }
          link.them = them; link.match = matchCode(mine.token, them.token);
          clearTimeout(t); resolve(link);
          return;
        }
        (handlers[m.k] || []).slice().forEach(function (fn) { try { fn(m); } catch (e) { /* one handler's fault */ } });
      }));
      try { split(JSON.stringify({ k: 'hello', app: mine.app, name: mine.name, token: mine.token }), pipe.maxChunk).forEach(function (f) { pipe.send(f); }); }
      catch (e) { clearTimeout(t); reject(e); }
    });
  }

  // ---------- 1a. the Wi-Fi pipe: a WebRTC data channel (browser only) ----------
  var wifi = {
    available: function () { return typeof root.RTCPeerConnection === 'function'; },
    /** A pipe from an open RTCDataChannel. */
    pipeOf: function (pc, dc) {
      var p = { via: 'wifi', maxChunk: 16000, send: function (t) { dc.send(t); }, onText: function (fn) { dc.addEventListener('message', function (e) { fn(String(e.data)); }); },
        onClose: function (fn) { dc.addEventListener('close', fn); pc.addEventListener('connectionstatechange', function () { if (/failed|closed|disconnected/.test(pc.connectionState)) fn(); }); },
        close: function () { try { dc.close(); } catch (e) { /* gone */ } try { pc.close(); } catch (e) { /* gone */ } } };
      return p;
    },
    /** Waits until ICE gathering is done (or 4 s), so the offer or answer carries its addresses and needs no second message. */
    gathered: function (pc) { return new Promise(function (r) { if (pc.iceGatheringState === 'complete') return r(); pc.addEventListener('icegatheringstatechange', function () { if (pc.iceGatheringState === 'complete') r(); }); setTimeout(r, 4000); }); },
    /** The phone that starts: -> { offer (description), accept(answer) -> Promise<pipe> }. servers: [] with no signal (hotspot / same Wi-Fi). */
    host: function (servers) {
      var pc = new root.RTCPeerConnection({ iceServers: servers || [] }), dc = pc.createDataChannel('cabin-link');
      return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return wifi.gathered(pc); }).then(function () {
        return { offer: pc.localDescription, close: function () { pc.close(); },
          accept: function (answer) { return pc.setRemoteDescription(answer).then(function () { return wifi.opened(pc, dc); }); } };
      });
    },
    /** The phone that answers: -> { answer (description), pipe: Promise<pipe> }. */
    join: function (offer, servers) {
      var pc = new root.RTCPeerConnection({ iceServers: servers || [] }), dcP = new Promise(function (r) { pc.addEventListener('datachannel', function (e) { r(e.channel); }); });
      return pc.setRemoteDescription(offer).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return wifi.gathered(pc); }).then(function () {
        return { answer: pc.localDescription, close: function () { pc.close(); }, pipe: dcP.then(function (dc) { return wifi.opened(pc, dc); }) };
      });
    },
    opened: function (pc, dc, ms) {
      return new Promise(function (resolve, reject) {
        var t = setTimeout(function () { reject(new Error('no link')); }, ms || 20000);
        var go = function () { clearTimeout(t); resolve(wifi.pipeOf(pc, dc)); };
        if (dc.readyState === 'open') go(); else dc.addEventListener('open', go);
      });
    },
  };

  // ---------- 1b. the Bluetooth pipe: the native CabinBle plug-in (Android app now, iPhone app next) ----------
  var ble = {
    plugin: function () { var c = root.Capacitor; return c && c.Plugins && c.Plugins.CabinBle ? c.Plugins.CabinBle : null; },
    /** -> Promise<{ available, reason? }>; never throws. */
    available: function () { var P = ble.plugin(); if (!P) return Promise.resolve({ available: false, reason: 'no_plugin' }); return P.isAvailable().catch(function () { return { available: false, reason: 'error' }; }); },
    /**
     * Shows this phone to others and looks for them: onFound({ id, token, name, rssi }) for each phone found; onIncoming(pipe) when a
     * phone connects to this one. -> Promise<{ connect(id) -> Promise<pipe>, stop() }>.
     */
    nearby: function (me, onFound, onIncoming) {
      var P = ble.plugin(), subs = [], pipes = {};
      if (!P) return Promise.reject(new Error('no bluetooth'));
      /** One pipe per connected phone. Bluetooth moves bytes in writes of MAX_BLE: every message ends with a line break (JSON never holds a
          raw one), and the pieces are joined back here until that line break arrives. */
      function pipeFor(id) {
        if (pipes[id]) return pipes[id];
        var listeners = [], closers = [], buf = new Uint8Array(0);   // bytes, so a letter cut between two writes is joined before it is read
        var p = { via: 'ble', maxChunk: 0, id: id,
          send: function (t) { var bytes = utf8(t + '\n'); for (var i = 0; i < bytes.length; i += MAX_BLE) P.send({ id: id, data: b64(bytes.slice(i, i + MAX_BLE)) }); },
          onText: function (fn) { listeners.push(fn); }, onClose: function (fn) { closers.push(fn); },
          close: function () { P.disconnect({ id: id }).catch(function () {}); },
          _data: function (data) {
            var add = unb64(data), next = new Uint8Array(buf.length + add.length); next.set(buf); next.set(add, buf.length); buf = next;
            var cut;
            while ((cut = buf.indexOf(10)) >= 0) { var line = text(buf.slice(0, cut)); buf = buf.slice(cut + 1); listeners.forEach(function (fn) { fn(line); }); }
          },
          _gone: function () { delete pipes[id]; closers.forEach(function (fn) { fn(); }); } };
        pipes[id] = p;
        return p;
      }
      return Promise.all([
        P.addListener('found', function (e) { onFound && onFound(e); }),
        P.addListener('connected', function (e) { var p = pipeFor(e.id); if (e.role === 'peripheral' && onIncoming) onIncoming(p); if (pipes[e.id] && pipes[e.id]._ready) pipes[e.id]._ready(p); }),
        P.addListener('data', function (e) { if (pipes[e.id]) pipes[e.id]._data(e.data); }),
        P.addListener('disconnected', function (e) { if (pipes[e.id]) pipes[e.id]._gone(); }),
      ]).then(function (handles) {
        subs = handles;
        return P.start({ service: SERVICE, token: me.token, name: String(me.name || '').slice(0, 12) });
      }).then(function () {
        return {
          connect: function (id) {
            var p = pipeFor(id);
            return new Promise(function (resolve, reject) {
              var t = setTimeout(function () { reject(new Error('no link')); }, 15000);
              p._ready = function (pp) { clearTimeout(t); resolve(pp); };
              P.connect({ id: id }).catch(function (e) { clearTimeout(t); reject(e); });
            });
          },
          stop: function () { subs.forEach(function (s) { try { s.remove(); } catch (e) { /* gone */ } }); return P.stop().catch(function () {}); },
        };
      });
    },
  };

  var api = { linkOver: linkOver, matchCode: matchCode, token: token, split: split, joiner: joiner, wifi: wifi, ble: ble, SERVICE: SERVICE, MAX_BLE: MAX_BLE };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CabinLink = api;
})(typeof window !== 'undefined' ? window : globalThis);
