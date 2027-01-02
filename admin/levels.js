// admin.giddys.ca/levels: reads and decides levels sent from Blinko's world builder (admin/levels.html says what the page is for).
// Server side: functions/admin/api/levels and the points engine's /v1/panel/levels (src/levelSubmissions.js there).
// A player's words are always written as text (textContent), never as HTML.
(function () {
  'use strict';
  const { $, status, api, confirmChange, ago, download } = window.Admin;
  const call = api('/admin/api/levels', 'X-Levels-Panel');
  const BUILDER = 'https://blinko.giddys.ca/builder/';   // where Open in builder plays a level (builder/js/review.js reads #review=)
  const LABELS = { pending: 'Waiting', approved: 'Approved', rejected: 'Said no' };
  let show = 'pending';

  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(
        k,
        v === true ? '' : v,
      );
    }
    for (const c of kids) if (c) n.append(c);
    return n;
  };
  /** The builder's #review= part: the level as sent, as base64url JSON (stays in the browser; the part after # isn't sent to a server). */
  const reviewHash = (s) => {
    const bytes = new TextEncoder().encode(JSON.stringify({ name: s.name, difficulty: s.difficulty, palette: s.palette, swap: s.swap, level: s.level }));
    let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return '#review=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const many = (n, one, more) => `${n || 0} ${n === 1 ? one : more}`;
  const piecesLine = (p) => p ? [many(p.shelves, 'shelf', 'shelves'), many(p.spinners, 'spinner', 'spinners'), many(p.spikes, 'spike', 'spikes'), many(p.crates, 'crate', 'crates')].join(' · ') : '';

  function card(s) {
    const top = el('div', { class: 'lv-top' }, [el('h2', { class: 'lv-title', text: s.name }), el('span', { class: 'admin-tag', text: LABELS[s.status] || s.status })]);
    const facts = el('p', { class: 'lv-facts' }, [
      el('span', {}, ['Difficulty ', el('strong', { text: `${s.difficulty} / 10` })]),
      el('span', { text: piecesLine(s.pieces) }),
      s.build ? el('span', { text: `Blinko build ${s.build}` }) : null,
    ]);
    const who = el('p', { class: 'admin-sub lv-id', text: `From ${s.author || 'a player'} · player ID ${s.playerId} · sent ${ago(s.createdAt)}${s.reviewedBy ? ` · decided by ${s.reviewedBy}` : ''}` });
    const kids = [top, facts, el('p', { class: 'lv-text', text: s.description }), who];
    if (s.email) kids.push(el('p', { class: 'admin-sub' }, ['Wants a reply: ', el('a', { href: `mailto:${encodeURIComponent(s.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Your Blinko level "${s.name}"`)}`, text: s.email })]));
    if (s.status !== 'pending' && s.note) kids.push(el('p', { class: 'admin-sub', text: `Note the player sees: ${s.note}` }));
    kids.push(actions(s));
    if (s.status === 'pending') kids.push(decideForm(s));
    return el('article', { class: 'admin-card lv-item' }, kids);
  }

  /** Open in builder (a new tab with the level on the board) and Download file (the builder's export shape, for Import). */
  function actions(s) {
    const full = () => call('GET', `/${encodeURIComponent(s.id)}`).then((r) => r.submission);
    const open = el('button', { class: 'btn btn-primary', type: 'button', text: 'Open in builder' });
    const file = el('button', { class: 'btn', type: 'button', text: 'Download' });
    open.onclick = async () => {
      const tab = window.open('about:blank', '_blank');   // opened on the tap itself, so a phone doesn't block it
      try { const one = await full(); if (tab) { tab.opener = null; tab.location.href = BUILDER + reviewHash(one); } }
      catch (err) { if (tab) tab.close(); status(err.message, 'bad'); }
    };
    file.onclick = async () => {
      try {
        const one = await full();
        const slug = String(one.name || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level';
        const file = {
          format: 'blinko-level/1',
          name: one.name,
          palette: one.palette,
          swap: one.swap,
          level: Object.assign({ id: `built-${slug}`, version: 1 }, one.level),
        };
        download(`${slug}-${one.id}.json`, JSON.stringify(file, null, 2));
      } catch (err) { status(err.message, 'bad'); }
    };
    return el('div', { class: 'lv-btns' }, [open, file]);
  }

  function decideForm(s) {
    const note = el('input', { class: 'admin-input', maxlength: '500', placeholder: 'Optional: a short note the player sees', 'aria-label': 'Note for the player' });
    const approve = el('button', { class: 'btn btn-primary', type: 'button', text: 'Approve' });
    const reject = el('button', { class: 'btn', type: 'button', text: 'Say no' });
    const both = [approve, reject];
    const decide = async (decision, title, okLabel) => {
      const n = note.value.trim();
      if (!(await confirmChange(title, n ? `The player sees your note: "${n}"` : 'The player sees the decision, with no note.', okLabel))) return;
      both.forEach((b) => { b.disabled = true; });
      try { await call('POST', `/${encodeURIComponent(s.id)}/decide`, { decision, note: n }); status(decision === 'approved' ? `Approved "${s.name}".` : `Marked "${s.name}" as no.`, 'good'); load(); }
      catch (err) { status(err.message, 'bad'); both.forEach((b) => { b.disabled = false; }); }
    };
    approve.onclick = () => decide('approved', `Approve "${s.name}"?`, 'Approve');
    reject.onclick = () => decide('rejected', `Say no to "${s.name}"?`, 'Say no');
    return el('div', { class: 'lv-form' }, [el('label', { class: 'admin-field' }, ['Note for the player', note]), el('div', { class: 'lv-btns' }, both)]);
  }

  async function load() {
    const list = $('list');
    try {
      const r = await call('GET', `?status=${encodeURIComponent(show)}`);
      const c = r.counts || {};
      if (!$('status').classList.contains('good')) status(`${c.pending || 0} waiting · ${c.approved || 0} approved · ${c.rejected || 0} said no`);
      list.replaceChildren(...(r.submissions.length ? r.submissions.map(card) : [el('p', { class: 'admin-empty', text: show === 'pending' ? 'No levels waiting.' : 'Nothing here yet.' })]));
    } catch (err) { status(err.message, 'bad'); list.replaceChildren(); }
  }

  for (const r of document.querySelectorAll('input[name="show"]')) r.addEventListener('change', () => { show = r.value; status(''); load(); });
  load();
})();
