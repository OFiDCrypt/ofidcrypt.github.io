// admin.giddys.ca/testers (Madden, Dec 27): the tester list, saved on the swap server (giddy-key-swaps testers/). It is the one list
// Demo mode reads, so saving it changes who sees the Demo checkout and devnet tokens. Nothing here moves money.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  const FIELDS = ['wallet', 'name', 'playerId', 'app', 'track', 'added', 'until', 'note'];
  let saved = [], draft = [], lists = { apps: [], tracks: [], max: 50, today: '' }, names = {};

  const pick = (rows) => rows.map((r) => Object.fromEntries(FIELDS.map((k) => [k, r[k] || ''])));
  const same = () => JSON.stringify(pick(draft)) === JSON.stringify(pick(saved));
  const changed = () => { $('savebar').hidden = same(); };
  const shortWallet = (w) => (w && w.length > 12 ? `${w.slice(0, 4)}…${w.slice(-4)}` : w);
  const isOn = (r) => !r.until || r.until >= lists.today;
  const options = (list, value, blank) => `<option value="">${esc(blank)}</option>` + list.map((x) => `<option${x === value ? ' selected' : ''}>${esc(x)}</option>`).join('');

  function drawSummary() {
    const on = draft.filter(isOn).length, off = draft.length - on;
    $('summary').innerHTML = [`${on} on the list`, off ? `${off} past their last day` : '', `${draft.length} of ${lists.max}`].filter(Boolean).map((t, i) => `<span class="admin-pill${i === 0 ? ' up' : ''}">${esc(t)}</span>`).join('');
  }
  function draw() {
    $('rows').innerHTML = draft.length ? draft.map((r, i) => `<tr data-i="${i}">
      <td data-label="Name" class="admin-wide"><input class="admin-input" data-k="name" maxlength="60" value="${esc(r.name)}" aria-label="Name"></td>
      <td data-label="Player" class="admin-wide"><input class="admin-input" data-player placeholder="Search players" value="${esc(names[r.playerId] || (r.playerId ? r.playerId.slice(-4).toUpperCase() : ''))}" aria-label="Player"></td>
      <td data-label="Wallet" class="admin-wide"><input class="admin-input admin-mono" data-k="wallet" maxlength="44" spellcheck="false" autocomplete="off" value="${esc(r.wallet)}" aria-label="Wallet address" title="${esc(r.wallet)}"></td>
      <td data-label="App"><select class="admin-input" data-k="app" aria-label="App">${options(lists.apps, r.app, 'Pick')}</select></td>
      <td data-label="Play track"><select class="admin-input" data-k="track" aria-label="Play track">${options(lists.tracks, r.track, 'Pick')}</select></td>
      <td data-label="Added"><input class="admin-input admin-input-sm" type="date" data-k="added" value="${esc(r.added)}" aria-label="Date added"></td>
      <td data-label="Last day"><input class="admin-input admin-input-sm" type="date" data-k="until" value="${esc(r.until)}" aria-label="Last day on the list"> ${isOn(r) ? '' : '<span class="admin-tag">Off</span>'}</td>
      <td data-label="Note" class="admin-wide"><input class="admin-input" data-k="note" maxlength="200" value="${esc(r.note)}" aria-label="Note"></td>
      <td class="admin-wide"><button class="btn" type="button" data-remove="${i}">Remove</button></td>
    </tr>`).join('') : '<tr><td class="admin-empty" colspan="9">Nobody on the list. Demo mode is off for every wallet.</td></tr>';
    // Each Player box searches the live player table; a pick ties the row to that player's id
    $('rows').querySelectorAll('[data-player]').forEach((box) => {
      const r = draft[Number(box.closest('tr').dataset.i)];
      window.Admin.playerPicker(box, {
        onPick(p) { r.playerId = p.id; names[p.id] = p.name; if (!r.name) { r.name = p.name; box.closest('tr').querySelector('[data-k="name"]').value = p.name; } changed(); },
        onClear() { r.playerId = ''; changed(); },
      });
    });
    drawSummary(); changed();
  }
  function show(v) {
    lists = { apps: v.apps || [], tracks: v.tracks || [], max: v.max || 50, today: v.today || '' };
    saved = pick(v.testers || []); draft = JSON.parse(JSON.stringify(saved));
    draw();
    status(v.updatedAt ? `Last saved ${ago(v.updatedAt)}.` : 'Ready.', 'good');
  }
  // Names for the rows tied to a player, from the live player table (an id ending finds its player)
  async function loadNames() {
    const ids = [...new Set(saved.map((r) => r.playerId).filter(Boolean))];
    await Promise.all(ids.map(async (id) => {
      try {
        const [p] = await window.Admin.searchPlayers(id);
        if (p && p.id === id) names[id] = p.name;
      } catch { /* the id stays */ }
    }));
    if (ids.length) draw();
  }
  async function load() {
    try { show(await call('GET', '/testers')); loadNames(); } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  $('rows').addEventListener('input', (e) => {
    const box = e.target.closest('[data-k]'); if (!box) return;
    draft[Number(box.closest('tr').dataset.i)][box.dataset.k] = box.value.trim();
    if (box.dataset.k === 'until') { drawSummary(); }
    changed();
  });
  $('rows').addEventListener('change', (e) => { if (e.target.dataset.k === 'until') draw(); });
  $('rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]'); if (!b) return;
    draft.splice(Number(b.dataset.remove), 1); draw();
  });
  $('add').addEventListener('click', () => {
    if (draft.length >= lists.max) { status(`The list holds up to ${lists.max} testers.`, 'bad'); return; }
    draft.push({ wallet: '', name: '', playerId: '', app: '', track: '', added: lists.today, until: '', note: '' }); draw();
    $('rows').querySelector('tr:last-child [data-k="name"]').focus();
  });
  $('undo').addEventListener('click', () => { draft = JSON.parse(JSON.stringify(saved)); draw(); });
  $('save').addEventListener('click', async () => {
    const keep = draft.filter((r) => r.wallet);
    const was = new Set(saved.filter(isOn).map((r) => r.wallet)), now = new Set(keep.filter(isOn).map((r) => r.wallet));
    const added = [...now].filter((w) => !was.has(w)), gone = [...was].filter((w) => !now.has(w));
    const what = [added.length ? `Demo mode starts for ${added.map(shortWallet).join(', ')}.` : '', gone.length ? `Demo mode stops for ${gone.map(shortWallet).join(', ')}.` : ''].filter(Boolean).join(' ');
    if (!(await confirmChange('Save the tester list?', `${keep.length} tester${keep.length === 1 ? '' : 's'}. ${what || 'Nobody starts or stops Demo mode.'} No real money moves.`))) return;
    $('save').disabled = true;
    try {
      const v = await call('PUT', '/testers', { testers: keep });
      const dropped = keep.length - (v.testers || []).length;
      show(v);
      if (dropped > 0) status(`Saved. ${dropped} row${dropped === 1 ? ' was' : 's were'} left out: each needs a Solana wallet address, once.`, 'bad');
      else status('Saved.', 'good');
    } catch (err) { status(`Not saved: ${err.message}`, 'bad'); }
    $('save').disabled = false;
  });

  load();
})();
