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
 * Only messages that come from the parent window are believed.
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
    const waiting = new Map();   // leaderboard request id -> { resolve, timer }
    let next = 1;

    const send = (type, data) => { try { parent.postMessage({ source: SOURCE, type, ...data }, '*'); } catch (e) { /* the host page is gone */ } };

    const onMessage = e => {
      const m = e && e.data;
      if (!m || e.source !== parent || m.target !== SOURCE) return;   // only the parent page, only messages meant for the game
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

  GB.FrameBridge = { profileFromUrl, connect, SOURCE };
})(globalThis.GBlinko = globalThis.GBlinko || {});
