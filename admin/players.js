// admin.giddys.ca/players: the live player table (Madden, Dec 25), read only. Search as you type (part of a name, an account ending or a
// whole ID), 50 a page, newest first. Each full player ID has a Copy button; Gift opens the Gifts page with that player picked.
(function () {
  'use strict';
  const { $, esc, status, api, ago } = window.Admin;
  const call = api('/admin/api/players', 'X-Players-Panel');
  const state = { find: '', page: 1, total: 0, pageSize: 50, players: [] };
  let timer = 0, asked = 0;

  const day = iso => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  function notes(p) {
    return [p.emailSaved ? 'email saved' : '', p.onLeaderboards ? 'on leaderboards' : '', p.tester ? (p.awardWallet ? 'tester, award wallet set' : 'tester, no award wallet') : '',
      p.waitingGifts ? `${p.waitingGifts} gift${p.waitingGifts > 1 ? 's' : ''} waiting` : ''].filter(Boolean).join(', ');
  }
  function draw() {
    $('rows').innerHTML = state.players.length ? state.players.map((p, i) => `<tr>
      <td class="admin-cell-name"><strong>${esc(p.name || 'No name')}</strong></td>
      <td class="admin-cell-id"><span class="admin-id"><code class="admin-mono">${esc(p.id)}</code><button class="btn admin-copy" type="button" data-i="${i}" aria-label="Copy the player ID of ${esc(p.name || 'this player')}">Copy</button></span></td>
      <td data-label="Apps">${esc((p.apps || []).join(', '))}</td>
      <td data-label="Joined" title="${esc(p.joined || '')}">${esc(day(p.joined))}</td>
      <td data-label="Last seen" title="${esc(p.lastSeen || '')}">${esc(p.lastSeen ? ago(p.lastSeen) : 'never')}</td>
      <td class="num" data-label="Points">${esc(Number(p.points || 0).toLocaleString())}</td>
      <td class="admin-notes" data-label="Notes">${esc(notes(p))}</td>
      <td class="admin-cell-gift"><a class="btn" href="/gifts#player=${encodeURIComponent(p.id)}">Gift</a></td></tr>`).join('')
      : `<tr><td colspan="8" class="admin-empty">${state.find ? 'Nobody matches.' : 'No players yet.'}</td></tr>`;
    const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
    $('count').textContent = `${state.total.toLocaleString()} player${state.total === 1 ? '' : 's'}${state.find ? ' match' : ''}`;
    $('pageNo').textContent = `Page ${state.page} of ${pages}`;
    $('prev').disabled = state.page <= 1; $('next').disabled = state.page >= pages;
  }
  async function load() {
    const mine = ++asked;
    const qs = new URLSearchParams({ ...(state.find ? { find: state.find } : {}), ...(state.page > 1 ? { page: String(state.page) } : {}) }).toString();
    try {
      const v = await call('GET', qs ? `?${qs}` : '');
      if (mine !== asked) return;   // a newer search is on its way
      Object.assign(state, { total: v.total, pageSize: v.pageSize, players: v.players });
      draw(); status('');
    } catch (e) { if (mine === asked) status(`Could not load: ${e.message}`, 'bad'); }
  }

  $('find').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { const t = $('find').value.trim(); state.find = t.length >= 2 ? t : ''; state.page = 1; load(); }, 200);
  });
  $('prev').addEventListener('click', () => { state.page--; load(); });
  $('next').addEventListener('click', () => { state.page++; load(); });
  $('rows').addEventListener('click', async e => {
    const b = e.target.closest('.admin-copy'); if (!b) return;
    const p = state.players[+b.dataset.i]; if (!p) return;
    try { await navigator.clipboard.writeText(p.id); b.textContent = 'Copied'; status(`Copied ${p.name}'s player ID.`, 'good'); }
    catch (err) {   // no clipboard here: the ID is selected, ready to copy from the menu
      const r = document.createRange(); r.selectNodeContents(b.previousElementSibling); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      status('Selected: copy it from the menu.', 'good');
    }
    setTimeout(() => { b.textContent = 'Copy'; }, 1500);
  });

  load();
  window.__playersPage = { show(v) { Object.assign(state, { total: v.total, pageSize: v.pageSize, players: v.players }); draw(); status(''); } };   // used only to draw the page with sample data in a screenshot
})();
