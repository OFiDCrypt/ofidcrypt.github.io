/**
 * REVIEWING A SUBMITTED LEVEL (Dec 29, Madden: players submit builder levels "to admin for review"). The admin site's Builder levels page
 * (admin.giddys.ca/levels) opens a submitted level here with its frozen copy in the address's #review= part:
 *
 *   builder/#review=<base64url of { name, difficulty, palette, swap, level }>
 *
 * The part after # never leaves the browser, so the level isn't sent anywhere by opening it. The board shows the level as it was sent,
 * a line at the top says it is a review, and this device's own draft is left alone (state.review keeps it out of the draft). Test play works
 * as for any level. Taking the address away (or Done) puts the builder back on the reviewer's own draft.
 */
(function () {
  'use strict';

  const GB = globalThis.GBlinko, APP = GB.BuilderApp;
  if (!APP) return;   // the builder is switched off

  /** The #review= data, or null when the address has none or it doesn't read as a level. Pure, for the tests. */
  function readHash(hash) {
    const m = /^#review=([A-Za-z0-9_-]{4,40000})$/.exec(String(hash || ''));
    if (!m) return null;
    try {
      const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      const bytes = Uint8Array.from(atob(b64 + '==='.slice((b64.length + 3) % 4)), c => c.charCodeAt(0));
      const d = JSON.parse(new TextDecoder().decode(bytes));
      return d && d.level && typeof d.level === 'object' ? d : null;
    } catch (e) { return null; }
  }

  function open(d) {
    const lv = Object.assign({ id: 'review' }, d.level);
    const problems = GB.validate.level(lv);
    if (problems.length) { APP.notice('This level could not be opened', problems[0]); return; }
    const s = APP.state;
    Object.assign(s, { level: APP.fromLevel(d.level), pal: d.palette || 'PAL-01', swap: d.swap || {}, name: String(d.name || 'Submitted level').slice(0, 40), sel: null, history: [], review: d });
    APP.renderPalettes(); APP.changed();
    banner(d);
  }

  /** The line above the board while a review is open: what it is, and Done to go back to your own draft. */
  function banner(d) {
    const top = document.querySelector('.bl-top');
    let el = document.getElementById('review-bar');
    if (!el) { el = document.createElement('div'); el.id = 'review-bar'; el.className = 'bl-review'; top.after(el); }
    const diff = Number(d.difficulty) >= 1 ? ` · difficulty ${Number(d.difficulty)} of 10` : '';
    el.innerHTML = `<div><strong>Reviewing a submitted level</strong><span>${APP.esc(APP.state.name)}${diff}. Changes here aren't saved to it.</span></div><button class="bl-btn" type="button" id="review-done">Done</button>`;
    document.getElementById('review-done').onclick = () => { history.replaceState(null, '', location.pathname + location.search); location.reload(); };
  }

  const d = readHash(location.hash);
  if (location.hash.startsWith('#review=')) {
    if (d) open(d); else APP.notice('This level could not be opened', 'The link looks cut short. Open it again from the admin page.');
  }
  addEventListener('hashchange', () => { const n = readHash(location.hash); if (n) open(n); });

  GB.BuilderReview = { readHash };
})();
