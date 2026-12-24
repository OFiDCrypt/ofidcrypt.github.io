/**
 * SYNC NOTE: says whose numbers a screen is showing. Shared with Trip Sheet and any partner app on the points engine, so it knows nothing about
 * Blinko: give it what the host knows and the words (CONFIG.syncNote), and it answers the short label and what its ? button explains.
 *
 *   GB.SyncNote.describe({ source, offline, syncedAt, pending, pendingPoints, hasAccounts, now }, words)
 *     source       'account' (the numbers come from a signed-in account) or 'phone' (this phone's own: a guest, or no points module plugged in)
 *     offline      true when an account's numbers are the last ones synced (no connection now); syncedAt = when, in ms
 *     pending      counted rounds played but not yet confirmed by the points engine (any number above 0 shows "Points pending")
 *     pendingPoints  optional: the points those rounds earned on the phone; above 0 the label names them ("1,240 points pending") and the
 *                  ? explains that the server confirms the real number. An app that does not pass it keeps "Points pending"
 *     hasAccounts  true when the host offers accounts (the points module is plugged in): the phone note then offers to create one or sign in
 *   -> null (nothing to say: an account, online, nothing waiting) or
 *      { label, kind, help: { title, headline, message, signIn: { line, button } | null } }
 *
 *   GB.SyncNote.account(profile, words) -> { title: 'Account ending 7F3A', body: 'Signed in and synced. Tap to copy the full account ID.', id }   (the Settings account line; id only when signed in)
 *
 * Phone-only numbers are never added to an account: the note only says where the numbers come from.
 */
(function (GB) {
  'use strict';

  const points = n => Math.round(+n).toLocaleString('en-US');
  const rounds = n => `${n} round${+n === 1 ? '' : 's'}`;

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
    if (+s.pending > 0) {
      const pts = +s.pendingPoints > 0 && w.pendingPoints;
      labels.push(pts ? w.pendingPoints.replace('{n}', points(s.pendingPoints)) : w.pending);
      lines.push(pts && h.pendingPoints ? h.pendingPoints.replace('{rounds}', rounds(s.pending)) : h.pending);
    }
    if (!labels.length) return null;
    return { kind: s.offline ? 'synced' : 'pending', label: labels.join('  \u00b7  '), help: { title: h.title, headline: labels[0], message: lines.join(' '), signIn: null } };
  }

  /** The last 4 characters of a public account id, upper case, after any "kind:" prefix (Trip Sheet's kcAcct.short), so two apps can be compared. */
  const short = id => { const a = String(id || ''), b = a.slice(a.indexOf(':') + 1); return b ? b.slice(-4).toUpperCase() : ''; };

  /**
   * The account line for a Settings screen (Trip Sheet's "This device" row): { title, body }.
   *   profile      what the host passes (null = a guest): its public id, offline, syncedAt, pending. Never a key or a token.
   */
  function account(profile, words, now) {
    const w = (words || (GB.CONFIG && GB.CONFIG.syncNote) || {}).account || {}, p = profile && profile.id ? profile : null;
    if (!p) return { title: w.none, body: w.guest };
    const body = [p.offline ? String(w.offline || '').replace('{at}', p.syncedAt ? ` ${when(p.syncedAt, now)}` : '') : w.signedIn];
    if (+p.pending > 0) body.push(+p.pendingPoints > 0 && w.pendingPoints ? w.pendingPoints.replace('{n}', points(p.pendingPoints)) : w.pending);
    if (w.copy) body.push(w.copy);   // the full id is public (never a key or token): tap the line to copy it, to compare accounts between apps
    return { title: String(w.title || '').replace('{id}', short(p.id)), body: body.join(' '), id: p.id };
  }

  GB.SyncNote = { describe, account, short, when };
})(globalThis.GBlinko = globalThis.GBlinko || {});
