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
 * SIGN IN FROM AN ADDRESS (#signin=, Dec 24): Trip Sheet's "Open in browser" opens  https://blinko.giddys.ca/#signin=AB12CD  with the
 * engine's one-time 6-character sign-in code (10 minutes, works once). It is taken out of the address at load like #link=, and used only as a
 * sign-in (src/engineHost.js, the same path as the frame bridge's sign_in): a guest or an empty Blinko joins the code's account; one with its
 * own points keeps it. Never a link, a join or a merge. CONFIG.links.signInHash false: still taken out of the address, then ignored.
 *
 *   GB.LinkHash.readSignIn(win)   takes a code from win.location.hash (if any) and clears it; done once at load below
 *   GB.LinkHash.onSignIn(fn)      the engine host's handler fn(code, from): gets the waiting code now, and any later one
 *
 * WHO SENT IT (Dec 29, Giddy's Shop's Play Blinko): the address may also carry  &from=giddys-shop&acct=<player id>. from names the app, so
 * the words say "Giddy's Shop" instead of "Trip Sheet"; acct is the account the code signs in to, so a Blinko that is already on that
 * account says nothing and leaves the code unused. Both are only hints (a wrong one can only skip the sign-in or change a word), taken
 * out of the address with the code, never saved.
 *   GB.LinkHash.readFrom(win)     { from, acct } from win.location.hash (each null when missing or not well formed), and clears them
 *
 * FOLLOW THE HOST (Blinko inside Trip Sheet): the frame bridge asks GB.LinkHash.host for this game's account when Trip Sheet asks
 * (account_query), and passes it Trip Sheet's sign-in code (sign_in). src/linkFlow.js fills GB.LinkHash.host while
 * CONFIG.links.followHost is on; with it off, or before the engine host is ready, host is null and the bridge ignores both.
 */
(function (GB) {
  'use strict';

  const TOKEN = /^lt_[A-Za-z0-9_-]{43}$/;   // the engine's link tokens: lt_ + 256 random bits, base64url
  const SIGN_IN = /^[A-Z0-9]{6}$/;          // the engine's sign-in codes: 6 of A to Z and 0 to 9
  let pending = null, handler = null;

  /** Take `name=` out of the address's hash (keeping the rest of it, the path and the query) and return its value, or null when it isn't there. */
  function take(win, name) {
    const loc = win && win.location, key = name + '=';
    if (!loc || typeof loc.hash !== 'string' || loc.hash.indexOf(key) < 0) return null;
    const parts = loc.hash.replace(/^#/, '').split('&');
    const found = parts.find(p => p.indexOf(key) === 0);
    if (found === undefined) return null;
    const rest = parts.filter(p => p.indexOf(key) !== 0).join('&');
    const clean = loc.pathname + loc.search + (rest ? '#' + rest : '');
    try { win.history.replaceState(win.history.state, '', clean); } catch (e) { try { loc.hash = rest; } catch (e2) { /* nothing more to do */ } }
    try { return decodeURIComponent(found.slice(key.length)); } catch (e) { return ''; }
  }

  /** Take #link=<token> out of the address, and return the token if it is well formed. */
  function read(win) {
    const token = take(win, 'link');
    if (token === null) return null;
    return TOKEN.test(token || '') ? token : (token ? 'bad' : null);
  }

  /** Take #signin=<code> out of the address, and return the code if it is well formed ('bad' when it isn't). */
  function readSignIn(win) {
    const code = take(win, 'signin');
    if (code === null) return null;
    return SIGN_IN.test(code) ? code : 'bad';
  }

  const FROM = /^[a-z][a-z-]{0,23}$/;         // an app id, as the engine names apps (giddys-shop, trip-sheet)
  const ACCT = /^[A-Za-z0-9_-]{1,64}$/;      // an engine player id
  /** Take &from= and &acct= out of the address (always, even when broken), and return the well formed ones. */
  function readFrom(win) {
    const from = take(win, 'from'), acct = take(win, 'acct');
    return { from: FROM.test(from || '') ? from : null, acct: ACCT.test(acct || '') ? acct : null };
  }

  let signInPending = null, signInHandler = null;
  function onSignIn(fn) {
    signInHandler = typeof fn === 'function' ? fn : null;
    if (signInHandler && signInPending) { const p = signInPending, h = signInHandler; signInPending = null; Promise.resolve().then(() => h(p.code, p.from)); }
  }
  /** A sign-in code to use, with who sent it ({ from, acct }, optional): from the address at load, or from a store app's app link. */
  function offerSignIn(code, from) {
    if (!code) return;
    const sent = from && typeof from === 'object' ? { from: FROM.test(from.from || '') ? from.from : null, acct: ACCT.test(from.acct || '') ? from.acct : null } : { from: null, acct: null };
    if (signInHandler) { const h = signInHandler; Promise.resolve().then(() => h(code, sent)); } else signInPending = { code, from: sent };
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

  GB.LinkHash = { read, offer, onToken, readSignIn, readFrom, onSignIn, offerSignIn, isToken: t => TOKEN.test(String(t || '')), TOKEN, SIGN_IN, FROM, ACCT, host: null };
  if (typeof window !== 'undefined' && window.location) { offer(read(window)); const sent = readFrom(window); offerSignIn(readSignIn(window), sent); }   // at load, before any other script
})(globalThis.GBlinko = globalThis.GBlinko || {});
