/**
 * SYNC NOTE: says whose numbers a screen is showing. Shared with Trip Sheet and any partner app on the points engine, so it knows nothing about
 * Blinko: give it what the host knows and the words (CONFIG.syncNote), and it answers the short label and what its ? button explains.
 *
 *   GB.SyncNote.describe({ source, offline, syncedAt, pending, hasAccounts, now }, words)
 *     source       'account' (the numbers come from a signed-in account) or 'phone' (this phone's own: a guest, or no points module plugged in)
 *     offline      true when an account's numbers are the last ones synced (no connection now); syncedAt = when, in ms
 *     pending      counted rounds played but not yet confirmed by the points engine (any number above 0 shows "Points pending")
 *     hasAccounts  true when the host offers accounts (the points module is plugged in): the phone note then offers to create one or sign in
 *   -> null (nothing to say: an account, online, nothing waiting) or
 *      { label, kind, help: { title, headline, message, signIn: { line, button } | null } }
 *
 * Phone-only numbers are never added to an account: the note only says where the numbers come from.
 */
(function (GB) {
  'use strict';

  /** "4:20 PM" today, "Dec 18, 4:20 PM" on another day, in the phone's own clock style. */
  function when(at, now) {
    const d = new Date(at), today = new Date(now || Date.now());
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === today.toDateString() ? time : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`;
  }

  function describe(state, words) {
    const w = words || (GB.CONFIG && GB.CONFIG.syncNote) || {}, h = w.help || {}, s = state || {};
    if (s.source !== 'account') {
      return {
        kind: 'phone', label: w.phone,
        help: { title: h.title, headline: w.phone, message: h.phone, signIn: s.hasAccounts ? { line: h.signIn, button: h.signInButton } : null },
      };
    }
    const labels = [], lines = [];
    if (s.offline) { labels.push(s.syncedAt ? `${w.synced} ${when(s.syncedAt, s.now)}` : w.synced); lines.push(h.synced); }
    if (+s.pending > 0) { labels.push(w.pending); lines.push(h.pending); }
    if (!labels.length) return null;
    return { kind: s.offline ? 'synced' : 'pending', label: labels.join('  \u00b7  '), help: { title: h.title, headline: labels[0], message: lines.join(' '), signIn: null } };
  }

  GB.SyncNote = { describe, when };
})(globalThis.GBlinko = globalThis.GBlinko || {});
