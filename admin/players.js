// admin.giddys.ca/players: the master player list (Madden, Dec 25 and Dec 27), read only. Counts, views (everyone, active in 30
// days, testers, email saved, flagged), search as you type (part of a name, an account ending or a whole ID), 50 a page, newest
// first. Testers are the points engine's award testers plus the tester list (admin.giddys.ca/testers), matched by player ID.
// Each full player ID has a Copy button; Gift opens the Gifts page with that player picked; Export saves the view as a CSV file.
(function () {
  'use strict';
  const { $, esc, status, api, ago, download } = window.Admin;
  const call = api('/admin/api/players', 'X-Players-Panel');
  const settings = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  const MONTH = 30 * 86400000;
  const VIEWS = ['', 'active', 'testers', 'email', 'flagged'];
  const state = { find: '', show: '', page: 1, total: 0, pageSize: 50, players: [], counts: null };
  let timer = 0, asked = 0, testers = new Map(), onList = 0, testerNote = '';

  const day = iso => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
  const active = p => !!p.lastSeen && Date.now() - Date.parse(p.lastSeen) < MONTH;
  function testerText(p) {
    const t = testers.get(p.id);
    const demo = t ? `Demo tester${[t.app, t.track].filter(Boolean).length ? ` (${[t.app, t.track].filter(Boolean).join(', ')})` : ''}` : '';
    const award = p.tester ? (p.awardWallet ? 'award tester' : 'award tester, no award wallet') : '';
    return [demo, award].filter(Boolean).join(', ');
  }
  function notes(p) {
    return [p.flagged ? 'flagged' : '', testerText(p), p.emailSaved ? 'email saved' : '', p.onLeaderboards ? 'on leaderboards' : '',
      p.waitingGifts ? `${p.waitingGifts} gift${p.waitingGifts > 1 ? 's' : ''} waiting` : ''].filter(Boolean).join(', ');
  }
  const wallet = p => (p.wallet ? `${p.wallet}${p.wallets > 1 ? ` +${p.wallets - 1}` : ''}` : '');

  function drawCounts() {
    const c = state.counts; if (!c) return;
    $('counts').innerHTML = [[`${c.players.toLocaleString()} players`, ''], [`${c.activeWeek} active this week`, 'up'], [`${c.activeMonth} in 30 days`, ''],
      [`${onList} on the tester list`, ''], [c.awardTesters ? `${c.awardTesters} award tester${c.awardTesters === 1 ? '' : 's'}` : '', ''], [`${c.emailSaved} with email`, ''], [c.flagged ? `${c.flagged} flagged` : '', 'down']]
      .filter(([t]) => t).map(([t, k]) => `<span class="admin-pill ${k}">${esc(t)}</span>`).join('');
  }
  function draw() {
    $('rows').innerHTML = state.players.length ? state.players.map((p, i) => `<tr>
      <td class="admin-cell-name"><strong>${esc(p.name || 'No name')}</strong>${p.flagged ? ' <span class="admin-tag">Flagged</span>' : ''}</td>
      <td class="admin-cell-id"><span class="admin-id"><code class="admin-mono">${esc(p.id)}</code><button class="btn admin-copy" type="button" data-i="${i}" aria-label="Copy the player ID of ${esc(p.name || 'this player')}">Copy</button></span></td>
      <td data-label="Active" title="${esc(p.lastSeen || '')}">${esc(p.lastSeen ? ago(p.lastSeen) : 'never')} ${active(p) ? '' : '<span class="admin-tag">Quiet</span>'}</td>
      <td data-label="Apps and devices">${esc((p.apps || []).join(', '))}</td>
      <td data-label="Signs in with">${esc((p.signIns || []).join(', '))}</td>
      <td data-label="Wallet"><code class="admin-mono">${esc(wallet(p))}</code></td>
      <td data-label="Joined" title="${esc(p.joined || '')}">${esc(day(p.joined))}</td>
      <td class="num" data-label="Points">${esc(Number(p.points || 0).toLocaleString())}</td>
      <td class="admin-notes" data-label="Notes">${esc(notes(p))}</td>
      <td class="admin-cell-gift"><a class="btn" href="/gifts#player=${encodeURIComponent(p.id)}">Gift</a></td></tr>`).join('')
      : `<tr><td colspan="10" class="admin-empty">${state.find || state.show ? 'Nobody matches.' : 'No players yet.'}</td></tr>`;
    const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
    $('count').textContent = `${state.total.toLocaleString()} player${state.total === 1 ? '' : 's'}${state.find || state.show ? ' match' : ''}`;
    $('pageNo').textContent = `Page ${state.page} of ${pages}`;
    $('prev').disabled = state.page <= 1; $('next').disabled = state.page >= pages;
    drawCounts();
  }
  const query = (page = state.page) => {
    const ids = state.show === 'testers' ? [...testers.keys()].join(',') : '';
    const qs = new URLSearchParams({
      ...(state.find ? { find: state.find } : {}),
      ...(state.show ? { show: state.show } : {}),
      ...(ids ? { ids } : {}),
      ...(page > 1 ? { page: String(page) } : {}),
    }).toString();
    return qs ? `?${qs}` : '';
  };
  async function load() {
    const mine = ++asked;
    try {
      const v = await call('GET', query());
      if (mine !== asked) return;   // a newer search is on its way
      Object.assign(state, { total: v.total, pageSize: v.pageSize, players: v.players, counts: v.counts || null });
      draw(); status(testerNote);
    } catch (e) { if (mine === asked) status(`Could not load: ${e.message}`, 'bad'); }
  }
  // The tester list (Demo mode), by player ID. Rows past their last day, or with no player linked, aren't marked here.
  async function loadTesters() {
    try {
      const v = await settings('GET', '/testers');
      testers = new Map((v.testers || []).filter(t => t.active && t.playerId).map(t => [t.playerId, t]));
      onList = (v.testers || []).filter(t => t.active).length;
      const unlinked = (v.testers || []).filter(t => t.active && !t.playerId).length;
      testerNote = unlinked ? `${unlinked} tester${unlinked === 1 ? ' has' : 's have'} no player linked on the Testers page, so ${unlinked === 1 ? 'isn\'t' : 'aren\'t'} marked here.` : '';
    } catch (e) { testerNote = `The tester list couldn't be read (${e.message}), so only award testers are marked.`; }
  }

  // Export: every page of the current view as a CSV file (no wallet beyond its short form, no email)
  const cell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  async function exportView() {
    $('export').disabled = true; status('Exporting…');
    try {
      const all = [];
      for (let page = 1; page <= Math.max(1, Math.ceil(state.total / state.pageSize)); page++) all.push(...(await call('GET', query(page))).players);
      const head = ['Name', 'Player ID', 'Last active', 'Apps and devices', 'Signs in with', 'Wallet', 'Joined', 'Points', 'Lifetime points', 'Notes'];
      const lines = all.map(p => [
        p.name,
        p.id,
        p.lastSeen || '',
        (p.apps || []).join('; '),
        (p.signIns || []).join('; '),
        wallet(p),
        p.joined || '',
        p.points || 0,
        p.lifetimePoints || 0,
        notes(p),
      ].map(cell).join(','));
      download(`players-${state.show || 'everyone'}-${new Date().toISOString().slice(0, 10)}.csv`, [head.map(cell).join(','), ...lines].join('\n'), 'text/csv');
      status(`Exported ${all.length} player${all.length === 1 ? '' : 's'}.`, 'good');
    } catch (e) { status(`Could not export: ${e.message}`, 'bad'); }
    $('export').disabled = false;
  }

  $('find').addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { const t = $('find').value.trim(); state.find = t.length >= 2 ? t : ''; state.page = 1; load(); }, 200);
  });
  $('views').addEventListener('change', e => {
    state.show = e.target.value;
    state.page = 1;
    history.replaceState(null, '', state.show ? `#show=${state.show}` : location.pathname);
    load();
  });
  $('prev').addEventListener('click', () => { state.page--; load(); });
  $('next').addEventListener('click', () => { state.page++; load(); });
  $('export').addEventListener('click', exportView);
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

  // #show=testers (the Testers page links here) opens that view
  const fromHash = (location.hash.match(/show=([a-z]*)/) || [])[1] || '';
  if (VIEWS.includes(fromHash)) { state.show = fromHash; const r = document.querySelector(`#views input[value="${fromHash}"]`); if (r) r.checked = true; }
  loadTesters().then(load);
  // used only to draw the page with sample data in a screenshot
  window.__playersPage = { show(v, list = []) {
    testers = new Map(list.map(t => [t.playerId, t]));
    onList = list.length;
    Object.assign(state, { total: v.total, pageSize: v.pageSize, players: v.players, counts: v.counts || null });
    draw();
    status('');
  } };
})();
