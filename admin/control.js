// The control panel (admin.giddys.ca/control). Reads and changes only what the points engine's panel routes allow, through
// functions/admin/api/control. Every change is confirmed first and logged by the engine with the signed-in email.
(function () {
  'use strict';
  const API = '/admin/api/control';
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = a => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-6)}` : a || '');
  const FROM = { panel: 'Set here.', railway: 'Set in Railway; saving here takes over.', settings: 'From the server settings; saving here takes over.', default: 'The server default; saving here takes over.' };
  const NAMES = { web: 'Web', android: 'Android app', ios: 'iPhone app' };
  let view = null;

  function status(text, kind) { const el = $('status'); el.textContent = text || ''; el.className = 'admin-status' + (kind ? ' ' + kind : ''); }
  async function call(method, path, body) {
    const res = await fetch(API + path, { method, credentials: 'same-origin', headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Control-Panel': '1' }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error && data.error.message ? data.error.message : data.error || `HTTP ${res.status}`);
    return data;
  }
  function confirmChange(title, body) {
    const d = $('confirm');
    if (!d.showModal) return Promise.resolve(window.confirm(`${title}\n\n${body}`));
    $('confirmTitle').textContent = title; $('confirmBody').textContent = body;
    d.showModal();
    return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'yes'), { once: true }));
  }
  async function change(title, body, method, path, payload) {
    if (!(await confirmChange(title, body))) { render(); return; }
    status('Saving…');
    try { view = await call(method, path, payload); render(); status('Saved.', 'good'); }
    catch (e) { status(`Not saved: ${e.message}`, 'bad'); render(); }
  }

  function render() {
    if (!view) return;
    const sw = view.switches;
    document.querySelectorAll('#platforms input').forEach(i => { i.checked = sw.nftCards.includes(i.value); });
    $('platformsFrom').textContent = FROM[sw.nftCardsFrom] || '';
    $('oneIn').value = sw.testOneIn;
    $('oddsFrom').textContent = FROM[sw.testOneInFrom] || '';
    const list = view.testers;
    $('testers').innerHTML = list.length ? list.map((t, i) => `
      <div class="admin-tester" data-i="${i}">
        <div class="admin-tester-top">
          <span class="admin-tester-name">${esc(t.name || 'Unknown player')}</span>
          <span class="admin-mono">${esc(t.playerId)}</span>
          ${t.source === 'railway' || t.source === 'both' ? '<span class="admin-tag">Railway list</span>' : ''}
          ${t.holding ? `<span class="admin-tag">Holds ${t.holding}</span>` : ''}
          <label class="admin-toggle"><input type="checkbox" class="t-on" ${t.enabled ? 'checked' : ''} ${t.source === 'railway' ? 'disabled title="On the Railway list: remove it there"' : ''}><span class="admin-switch"></span>Can find awards</label>
        </div>
        <div class="admin-row">
          <input class="admin-input mono t-wallet" value="${esc(t.awardWallet || '')}" placeholder="Award wallet address" spellcheck="false" autocomplete="off">
          <button class="btn t-save" type="button">Save wallet</button>
          ${t.source === 'panel' ? '<button class="btn t-remove" type="button">Remove</button>' : ''}
        </div>
      </div>`).join('') : '<p class="admin-empty">No testers yet.</p>';
    const r = view.railwayOnly;
    $('railway').innerHTML = `
      <dt>Awards</dt><dd>${r.awards === 'mainnet' ? 'Main network (real NFTs)' : r.awards === 'devnet' ? 'Test network' : 'Off'}</dd>
      ${r.vault ? `<dt>Vault</dt><dd class="admin-mono">${esc(r.vault)}</dd>` : ''}
      ${r.awards === 'devnet' ? `<dt>Test copies</dt><dd>${r.copies}</dd>` : ''}
      <dt>Keys</dt><dd>Kept in Railway, never shown here</dd>`;
    $('audit').innerHTML = view.audit.length ? view.audit.map(a => `<li><time>${esc(new Date(a.at).toLocaleString())}</time>${esc(a.who)}: ${esc(describe(a))}</li>`).join('') : '<li>No changes yet.</li>';
  }
  function describe(a) {
    const d = a.detail || {};
    if (a.action === 'switches') return Object.entries(d.after || {}).map(([k, v]) => k === 'nftCards' ? `NFT cards on ${v.map(x => NAMES[x] || x).join(', ') || 'nothing'}` : `test awards once in ${v} rounds`).join('; ');
    if (a.action === 'tester') return `${d.playerId}: ${d.after && d.after.enabled !== undefined ? (d.after.enabled ? 'can find awards' : 'switched off') : ''}${d.after && d.after.awardWallet !== undefined ? ` wallet ${short(d.after.awardWallet) || 'removed'}` : ''}`;
    if (a.action === 'tester-removed') return `${d.playerId} removed`;
    return a.action;
  }

  $('platforms').addEventListener('change', () => {
    const on = [...document.querySelectorAll('#platforms input:checked')].map(i => i.value);
    change('Change where NFT cards show?', `NFT cards and Link a wallet will show on: ${on.map(x => NAMES[x]).join(', ') || 'nowhere'}.`, 'PATCH', '/switches', { nftCards: on });
  });
  $('saveOdds').addEventListener('click', () => {
    const n = Number($('oneIn').value);
    if (!Number.isInteger(n) || n < 1 || n > 1000) { status('Use a whole number from 1 to 1000.', 'bad'); return; }
    change('Change the test award chance?', `Testers will find a test copy about once in ${n} counted rounds, on the test network only.`, 'PATCH', '/switches', { testOneIn: n });
  });
  $('testers').addEventListener('click', e => {
    const box = e.target.closest('.admin-tester'); if (!box) return;
    const t = view.testers[+box.dataset.i];
    if (e.target.classList.contains('t-save')) {
      const w = box.querySelector('.t-wallet').value.trim();
      change(w ? 'Save this award wallet?' : 'Remove the award wallet?', w ? `${t.name || t.playerId}'s awards will go to:\n${w}\n\nCheck it carefully: a send to a wrong address can't be undone.` : `${t.name || t.playerId} gets no awards until a wallet is added.`, 'PATCH', `/testers/${encodeURIComponent(t.playerId)}`, { awardWallet: w || null });
    } else if (e.target.classList.contains('t-remove')) {
      change('Remove this tester?', `${t.name || t.playerId} will no longer find test awards. Their award wallet stays saved.`, 'DELETE', `/testers/${encodeURIComponent(t.playerId)}`);
    }
  });
  $('testers').addEventListener('change', e => {
    if (!e.target.classList.contains('t-on')) return;
    const t = view.testers[+e.target.closest('.admin-tester').dataset.i], on = e.target.checked;
    change(on ? 'Switch this tester on?' : 'Switch this tester off?', `${t.name || t.playerId} ${on ? 'can' : 'can no longer'} find test awards.`, 'PATCH', `/testers/${encodeURIComponent(t.playerId)}`, { enabled: on });
  });
  $('addTester').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('newId').value.trim();
    if (!/^p_[A-Za-z0-9]{8,32}$/.test(id)) { status('A player ID looks like p_ and 16 letters and numbers. Blinko shows it in Account on the test page.', 'bad'); return; }
    change('Add this tester?', `${id} will be able to find test awards once they have an award wallet.`, 'PATCH', `/testers/${encodeURIComponent(id)}`, { enabled: true }).then(() => { $('newId').value = ''; });
  });

  call('GET', '').then(v => { view = v; render(); status(''); }).catch(e => status(`Could not load: ${e.message}`, 'bad'));
  window.__controlPanel = { setView(v) { view = v; render(); status(''); } };   // used only to draw the page with sample data in a screenshot
})();
