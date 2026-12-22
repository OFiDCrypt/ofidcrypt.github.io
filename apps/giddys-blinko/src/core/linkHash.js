/**
 * LINK HASH: the "Link Giddy's Blinko" hand-off from another app (Trip Sheet), read before anything else on the page.
 *
 * Trip Sheet opens  https://blinko.giddys.ca/#link=<token>  (or sends the token over the frame bridge when the game sits in its drawer).
 * The token joins this Blinko's account into the account that made it, only after the player sees a preview and confirms (src/engineHost.js).
 * It sits after # so it never reaches a server, a log or Cloudflare, and it is taken out of the address bar and the history at once, before
 * any other script, the service worker or a share could see it. It is kept in memory only, never saved.
 *
 *   GB.LinkHash.read(win)       takes a token from win.location.hash (if any) and clears it; done once at load below
 *   GB.LinkHash.offer(token, done)   a token from the frame bridge (done(ok) tells Trip Sheet how it went)
 *   GB.LinkHash.onToken(fn)     the engine host's handler fn(token, done): gets the waiting token now, and any later one
 *
 * FOLLOW THE HOST (Blinko inside Trip Sheet): the frame bridge asks GB.LinkHash.host for this game's account when Trip Sheet asks
 * (account_query), and passes it Trip Sheet's sign-in code (sign_in). src/linkFlow.js fills GB.LinkHash.host while
 * CONFIG.links.followHost is on; with it off, or before the engine host is ready, host is null and the bridge ignores both.
 */
(function (GB) {
  'use strict';

  const TOKEN = /^lt_[A-Za-z0-9_-]{43}$/;   // the engine's link tokens: lt_ + 256 random bits, base64url
  let pending = null, handler = null;

  /** Take #link=<token> out of the address (keeping the rest of the hash, path and query), and return the token if it is well formed. */
  function read(win) {
    const loc = win && win.location;
    if (!loc || typeof loc.hash !== 'string' || loc.hash.indexOf('link=') < 0) return null;
    const parts = loc.hash.replace(/^#/, '').split('&');
    const found = parts.find(p => p.indexOf('link=') === 0);
    const rest = parts.filter(p => p.indexOf('link=') !== 0).join('&');
    const clean = loc.pathname + loc.search + (rest ? '#' + rest : '');
    try { win.history.replaceState(win.history.state, '', clean); } catch (e) { try { loc.hash = rest; } catch (e2) { /* nothing more to do */ } }
    let token = null;
    try { token = decodeURIComponent(found.slice(5)); } catch (e) { token = null; }
    return TOKEN.test(token || '') ? token : (token ? 'bad' : null);
  }

  let pendingDone = null;
  function offer(token, done) {
    if (!token) return;
    if (handler) { const h = handler; Promise.resolve().then(() => h(token, done)); } else { pending = token; pendingDone = done || null; }
  }

  function onToken(fn) {
    handler = typeof fn === 'function' ? fn : null;
    if (handler && pending) { const t = pending, d = pendingDone; pending = null; pendingDone = null; offer(t, d); }
  }

  GB.LinkHash = { read, offer, onToken, isToken: t => TOKEN.test(String(t || '')), TOKEN, host: null };
  if (typeof window !== 'undefined' && window.location) offer(read(window));   // at load, before any other script
})(globalThis.GBlinko = globalThis.GBlinko || {});
