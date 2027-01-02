/**
 * FRAME BRIDGE: the easy way to plug the game into another app that shows it in an <iframe> (Kinnected, a website). The host page writes no
 * game code: it listens for messages from the frame and answers a few of them. Nothing here runs when the game is not in a frame.
 *
 * WHO IS PLAYING (no messages needed): put it in the frame's address, e.g.  .../apps/giddys-blinko/?embed&id=u123&name=Ann
 *   `id` keeps that player's saves apart on this device, `name` is shown on the home screen and the leaderboard. (The address can be edited
 *   by anyone, so a server must never trust it: it verifies scores from the replayable events.)
 *
 * MESSAGES FROM THE GAME (to window.parent), all shaped { source: 'giddys-blinko', type, ... }:
 *   ready                          the game has started; answer with `capabilities` if you offer a leaderboard
 *   event          { event }       every game event (round_started, ball_caught, round_won ...), the same objects as onEvent
 *   leaderboard_request { id, query }   the trophy was opened; query = { metric: 'points'|'time', period: 'all'|'week' }
 *   action         { name, data }  the player tapped 'profile' or 'leaderboard' (open your own screen if you like); from the theme store: 'theme-selected' / 'unlock-theme' with data { id, collection }; a tap on a locked character: 'unlock-character' with data { id }
 * MESSAGES TO THE GAME (from the parent page), shaped { target: 'giddys-blinko', type, ... }:
 *   capabilities   { leaderboard: true }        switches the trophy from "coming soon" to the real leaderboard
 *   leaderboard_rows { id, rows }               the answer to a request: rows = [{ rank, name, value, isYou }]
 *   themes         { unlocked: ['classic/royal-violet'], selected: 'classic/royal-violet', menuTheme: 'legacy' }   the card back colour themes the player owns and the one in use (theme store); menuTheme (optional) = the menu look, 'legacy' or 'liquidity'
 *   unlocked       { unlocked: ['buster', 'rex'] }              the characters that are open now ('all' opens everyone); send again whenever it changes
 *   round          { roundId, seed }                            the server's round for the next START (one use); without one the round is a practice round
 *   link           { token }                                    a link token from Trip Sheet ("Link Giddy's Blinko"): the game shows which account it
 *                                                               joins and asks before anything changes (src/linkFlow.js); answered with link_result { ok }
 *   account_query  {}                                           Trip Sheet asks which account this game is on: answered with account { id, progress }
 *                                                               (id null for a guest). Only while CONFIG.links.followHost is on.
 *   sign_in        { code }                                     Trip Sheet's sign-in code: a guest or an account with nothing in it signs in to Trip
 *                                                               Sheet's account, with no second code to type; answered with sign_in_result { ok, reason }
 *   hello          {}                                           optional: a host that missed `ready` asks for it again
 * link, account_query and sign_in carry an account, so they are taken only from CONFIG.links.identityHosts (Trip Sheet's own addresses),
 * a narrower list than frameHosts.
 *
 * WHO MAY BE THE HOST: only a parent page whose origin is on GB.CONFIG.frameHosts (exact origins, or '*.example.com' for its subdomains) is
 * believed, and the game only ever posts to that one origin, never to '*'. The parent's origin comes from location.ancestorOrigins where the
 * browser has it, else from the first allowed message the parent sends (a host on such a browser sends `hello` after the frame loads).
 * Until then `ready` goes to each exact origin on the list, which carries nothing private. Any other page that frames the game gets nothing.
 */
(function (GB) {
  'use strict';

  const SOURCE = 'giddys-blinko', TIMEOUT_MS = 6000;

  /** { id, name } from the page address (?id=..&name=..), or null when neither is there. */
  function profileFromUrl(search) {
    const q = new URLSearchParams(search || '');
    const id = q.get('id'), name = q.get('name');
    return id || name ? { id: id || undefined, name: name || undefined } : null;
  }

  /** Is this origin one of the allowed hosts? Exact 'https://a.b' entries, or 'https://*.b' for any subdomain of b (not b itself). */
  function allowed(origin, list) {
    if (typeof origin !== 'string' || !origin || origin === 'null') return false;
    return (list || []).some(o => {
      if (o === origin) return true;
      const m = /^(\w+:\/\/)\*\.(.+)$/.exec(o);
      return (
        !!m &&
        origin.indexOf(m[1]) === 0 &&
        origin.length > m[1].length + m[2].length + 1 &&
        origin.slice(-(m[2].length + 1)) === '.' + m[2] &&
        !/[/:@]/.test(origin.slice(m[1].length, -(m[2].length + 1)))
      );
    });
  }

  /** The parent page's origin when the browser tells it (Chrome, Safari: location.ancestorOrigins), else null. */
  function parentOrigin(win) {
    try { const a = win.location && win.location.ancestorOrigins; return a && a.length ? String(a[0]) : null; } catch (e) { return null; }
  }

  /** The page this one sits inside, or null when the game has the whole window. `win` is the window (a stand-in in tests). */
  function parentOf(win) {
    try { return win && win.parent && win.parent !== win && typeof win.parent.postMessage === 'function' ? win.parent : null; } catch (e) { return null; }
  }

  /**
   * Start listening. Returns { send(type, data), live, leaderboard(query), detach() } or null when not in a frame.
   * `onCapabilities(caps)` is called when the host says what it offers.
   */
  function connect(win, onCapabilities, onThemes, more = {}) {
    const parent = parentOf(win);
    if (!parent) return null;
    const hosts = more.hosts || (GB.CONFIG && GB.CONFIG.frameHosts) || [];
    const waiting = new Map();   // leaderboard request id -> { resolve, timer }
    let next = 1;
    let origin = parentOrigin(win);
    if (origin && !allowed(origin, hosts)) origin = false;   // a page that is not ours: nothing is sent to it or believed from it

    const post = (msg, to) => { try { parent.postMessage(msg, to); } catch (e) { /* the host page is gone, or another origin */ } };
    const send = (type, data) => {
      if (origin === false) return;
      const msg = { source: SOURCE, type, ...data };
      if (origin) post(msg, origin);
      else if (type === 'ready') hosts.filter(o => o.indexOf('*') < 0).forEach(o => post(msg, o));   // the host is not known yet: only to exact allowed origins
    };

    const onMessage = e => {
      const m = e && e.data;
      if (!m || e.source !== parent || m.target !== SOURCE || origin === false) return;   // only the parent page, only messages meant for the game
      if (origin ? e.origin !== origin : !allowed(e.origin, hosts)) return;              // only from an allowed host, and the same one every time
      if (!origin) origin = e.origin;
      if (m.type === 'hello') send('ready');
      // Account hand-offs: only from Trip Sheet's own addresses (CONFIG.links.identityHosts), never from the wider frameHosts.
      const idHosts = more.identityHosts || (GB.CONFIG && GB.CONFIG.links && GB.CONFIG.links.identityHosts) || [];
      if (m.type === 'link' || m.type === 'account_query' || m.type === 'sign_in') {
        if (!allowed(e.origin, idHosts)) return;
        const H = more.host || (GB.LinkHash && GB.LinkHash.host);
        if (m.type === 'link') { const take = more.link || (GB.LinkHash && GB.LinkHash.offer); if (take) take(typeof m.token === 'string' ? m.token : '', ok => send('link_result', { ok: !!ok })); }   // to the link screens (src/linkFlow.js)
        if (m.type === 'account_query' && H && H.account) Promise.resolve(H.account()).then(a => { if (a && !a.unknown) send('account', { id: a.id || null, progress: !!a.progress }); }, () => {});   // unknown: this game keeps a key the engine couldn't check just now; stay quiet rather than look like a guest
        if (m.type === 'sign_in' && H && H.signIn)
          Promise.resolve(H.signIn(typeof m.code === 'string' ? m.code : '')).then(
            r => send('sign_in_result', { ok: !!(r && r.ok), reason: (r && r.reason) || null }),
            () => send('sign_in_result', { ok: false, reason: null })
          );
        return;
      }
      if (m.type === 'capabilities') onCapabilities(m);
      if (m.type === 'themes' && onThemes) onThemes({ unlocked: m.unlocked, selected: m.selected, menuTheme: m.menuTheme });
      if (m.type === 'unlocked' && more.unlocked) more.unlocked(Array.isArray(m.unlocked) ? m.unlocked.map(String) : m.unlocked === 'all' ? ['all'] : []);
      if (m.type === 'round' && more.round) more.round({ roundId: m.roundId, seed: m.seed });
      if (m.type === 'leaderboard_rows' && waiting.has(m.id)) {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        clearTimeout(w.timer);
        w.resolve(Array.isArray(m.rows) ? m.rows : []);
      }
    };
    win.addEventListener('message', onMessage);

    return {
      send,
      /** Ask the host for rankings: resolves rows, or an empty list if the host does not answer in time. */
      leaderboard(query) {
        return new Promise(resolve => {
          const id = next++;
          waiting.set(id, { resolve, timer: setTimeout(() => { waiting.delete(id); resolve([]); }, TIMEOUT_MS) });
          send('leaderboard_request', { id, query });
        });
      },
      detach() { win.removeEventListener('message', onMessage); waiting.forEach(w => clearTimeout(w.timer)); waiting.clear(); },
    };
  }

  GB.FrameBridge = { profileFromUrl, connect, allowed, SOURCE };
})(globalThis.GBlinko = globalThis.GBlinko || {});
