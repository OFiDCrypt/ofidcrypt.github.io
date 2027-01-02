// The Testing page (admin.giddys.ca/testing, Madden Dec 29). Reads and changes only what the points engine's Testing routes allow,
// through functions/admin/api/testing (testers, test drops, faucet amounts, card series), and reads the shop's Demo mode wallets
// through functions/admin/api/shop-settings. Every change is confirmed first and logged by the engine.
//
// Layout: a mode line (Demo or Live), then four sub-menus (tabs): Testers, Test drops, Tokens and shop, Cards and series.
// Each draw* function fills one tab from the engine's view; the event handlers at the bottom send the changes.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/testing', 'X-Testing-Panel');
  const shop = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  const short = a => (a && a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-6)}` : a || '');
  const NET = { devnet: 'Demo: test network', mainnet: 'Live: main network (real NFTs)', off: 'Off' };
  const STATES = [['preview', 'Preview'], ['live', 'Live'], ['hidden', 'Hidden']];
  const FEATURE_STATES = [['off', 'Off'], ['testers', 'Testers'], ['everyone', 'Everyone']];
  let view = null;

  // ---------- tabs: one panel at a time, kept in the address so a reload stays on it ----------
  function showTab(name) {
    const tabs = [...document.querySelectorAll('.admin-tabs [data-tab]')];
    if (!tabs.some(t => t.dataset.tab === name)) name = 'testers';
    tabs.forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    document.querySelectorAll('.admin-tabpanel').forEach(p => { p.hidden = p.dataset.panel !== name; });
    if (location.hash.slice(1) !== name) history.replaceState(null, '', `#${name}`);
  }
  document.querySelector('.admin-tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

  async function change(title, body, method, path, payload) {
    if (!(await confirmChange(title, body))) { draw(); return false; }
    status('Saving…');
    try { view = await call(method, path, payload); draw(); status('Saved.', 'good'); return true; }
    catch (e) { status(`Not saved: ${e.message}`, 'bad'); draw(); return false; }
  }

  // ---------- the mode line: what is Demo and what is Live right now ----------
  function drawMode() {
    const m = view.mode;
    $('mode').className = `admin-mode ${m.live ? 'is-live' : m.demo ? 'is-demo' : 'is-off'}`;
    $('mode').innerHTML = `<strong>${esc(NET[m.awards] || m.awards)}</strong><span>NFT cards show on ${esc(m.nftCards.join(', ') || 'nothing')}.</span>`;
  }

  // ---------- Testers ----------
  function drawTesters() {
    const list = view.testers;
    $('testers').innerHTML = list.length ? list.map((t, i) => `
      <div class="admin-tester" data-i="${i}">
        <div class="admin-tester-top">
          <span class="admin-tester-name">${esc(t.name || 'Unknown player')}</span>
          <span class="admin-mono">${esc(t.playerId)}</span>
          ${t.owner ? '<span class="admin-tag admin-tag-owner">Owner, built in</span>' : ''}
          ${t.railway ? '<span class="admin-tag">Railway list</span>' : ''}
          ${t.holding ? `<span class="admin-tag">Holds ${t.holding}</span>` : ''}
          ${t.known ? '' : '<span class="admin-tag admin-tag-warn">Id not found</span>'}
        </div>
        <div class="admin-row">
          <label class="admin-toggle"><input type="checkbox" class="t-on" ${t.enabled ? 'checked' : ''} ${t.owner || (t.railway && !t.panel) ? 'disabled' : ''}><span class="admin-switch"></span>Test card drops</label>
          <span class="admin-from">${t.awardWallet ? `Award wallet ${esc(short(t.awardWallet))}` : 'No award wallet yet'}</span>
        </div>
        <div class="admin-row">
          <button class="btn t-history" type="button">Devices and joins</button>
          ${t.owner || !t.known ? '' : '<button class="btn t-owner" type="button">Make owner</button>'}
          ${!t.owner ? '<button class="btn t-remove" type="button">Remove</button>' : ''}
        </div>
        <div class="admin-history" hidden></div>
      </div>`).join('') : '<p class="admin-empty">No testers yet. Pick yourself below and choose Make owner.</p>';
    const r = view.railwayList;
    $('railwayCard').hidden = !r.entries.length;
    // Only shown until the engine has copied the old Railway list in (it does so the first time this page opens).
    $('railwayText').textContent = r.entries.length ? `${r.entries.length} testers still come from a setting on the server. Copy them into this list so you can remove any of them here.` : '';
  }
  /** A player's ways in (device, app, last used) and the joins that moved their id, under their row. */
  async function drawHistory(box, t) {
    const el = box.querySelector('.admin-history');
    if (!el.hidden) { el.hidden = true; return; }
    el.hidden = false; el.innerHTML = '<p class="admin-from">Loading…</p>';
    try {
      const h = await call('GET', `/history/${encodeURIComponent(t.playerId)}`);
      const APPS = { blinko: 'Blinko', 'trip-sheet': 'Trip Sheet', shop: 'Shop', site: 'Website', kinnected: 'Kinnected' };
      const KINDS = { account: 'email sign-in', 'player-key': 'saved on this device', google: 'Google', apple: 'Apple', email: 'email', privy: 'wallet sign-in' };
      const VIA = { 'link-token': 'a link between apps', 'link-token-kept-yours': 'a link between apps (yours kept)', 'join-code': 'a join code', link: 'an older link' };
      const where = w => [w.device || (w.client === 'android' ? 'Android' : w.client === 'ios' ? 'iPhone' : 'Web'), APPS[w.app] || w.app, w.place].filter(Boolean).join(' · ');
      const joinRow = m => {
        const what = m.kept === t.playerId ? `${esc(m.removed)} joined this` : `This joined ${esc(m.kept)}`;
        const when = `${esc(new Date(m.at).toLocaleString())}, by ${esc(VIA[m.via] || m.via)}${m.undoneAt ? ', undone' : ''}`;
        return `<li><span>${what}</span><span class="admin-from">${when}</span></li>`;
      };
      el.innerHTML = `
        <h3>Signed in on</h3>
        <ul class="admin-ways">${h.ways.map(w => `<li><span>${esc(where(w))}</span><span class="admin-from">${esc(KINDS[w.kind] || w.kind)}, used ${esc(ago(w.lastUsedAt || w.linkedAt))}</span></li>`).join('') || '<li class="admin-from">No ways in.</li>'}</ul>
        <h3>Joins</h3>
        <ul class="admin-ways">${h.merges.map(joinRow).join('') || '<li class="admin-from">No joins.</li>'}</ul>`;
    } catch (e) { el.innerHTML = `<p class="admin-status bad">Could not load: ${esc(e.message)}</p>`; }
  }
  async function drawDemoWallets() {
    try {
      const v = await shop('GET', '/testers');
      const on = (v.testers || []).filter(r => r.active);
      $('demoWallets').textContent = on.length ? on.map(r => `${r.name || 'Tester'} (${short(r.wallet)})`).join(', ') : 'Nobody. Demo mode is off for every wallet.';
    } catch (e) { $('demoWallets').textContent = `Could not read the Demo mode list: ${e.message}`; }
  }

  // ---------- Test drops ----------
  function drawDrops() {
    const d = view.drops;
    $('dropsOn').checked = d.on;
    $('dropsLabel').textContent = d.on ? 'Test drops on' : 'Test drops paused';
    $('oneIn').value = d.oneIn; $('holdMax').value = d.holdMax;
    $('dropsFrom').textContent = d.live ? 'Awards run on the test network now.' : 'NFT awards are not on the test network now, so nothing drops until they are (set in Railway).';
  }

  // ---------- Game features: Plinko bonus round, world builder (off / testers / everyone, with their test links) ----------
  function drawFeatures() {
    $('features').innerHTML = (view.features || []).map(f => `
      <div class="admin-series-row" data-feature="${esc(f.id)}">
        <div><strong>${esc(f.name)}</strong><span class="admin-from">${(f.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join(' · ')}</span></div>
        <div class="admin-seg" role="radiogroup" aria-label="${esc(f.name)}">${FEATURE_STATES.map(([v, label]) => `<button type="button" role="radio" data-fstate="${v}" aria-checked="${f.state === v}" class="${f.state === v ? `on is-${v === 'everyone' ? 'live' : v === 'testers' ? 'preview' : 'off'}` : ''}">${label}</button>`).join('')}</div>
      </div>`).join('') || '<p class="admin-empty">No game features.</p>';
  }

  // ---------- Tokens: faucet amounts per pull ----------
  function drawFaucet() {
    $('faucet').innerHTML = view.faucet.drip.map(d => `
      <label class="admin-row"><span class="admin-faucet-name">${esc(d.symbol)}</span>
        <input class="admin-input admin-input-sm" type="number" min="1" max="${d.max}" inputmode="numeric" data-token="${esc(d.id)}" value="${d.amount}" aria-label="${esc(d.name)} per pull">
        <span class="admin-from">usual ${d.default}</span></label>`).join('') || '<p class="admin-empty">No faucet tokens.</p>';
  }

  // ---------- Cards and series ----------
  function drawCards() {
    $('series').innerHTML = view.series.map(s => `
      <div class="admin-series-row" data-series="${esc(s.id)}">
        <div><strong>${esc(s.name)}</strong><span class="admin-from">${s.cards ? `${s.cards} card${s.cards === 1 ? '' : 's'}` : 'Cards not added yet'}${s.found ? `, ${s.found} found` : ''}</span></div>
        <div class="admin-seg" role="radiogroup" aria-label="${esc(s.name)}">${STATES.map(([v, label]) => `<button type="button" role="radio" data-state="${v}" aria-checked="${s.state === v}" class="${s.state === v ? `on is-${v}` : ''}">${label}</button>`).join('')}</div>
      </div>`).join('') || '<p class="admin-empty">No card series.</p>';
    const kind = n => (n.real ? 'Real NFT' : 'Display only');
    // Numbered test copies out of the set (Jan 2: "out of 10, this many are out"), and how many are made while the vault is still minting
    const found = n => `${n.testFound} of ${n.testOf} found${n.testCopies < n.testOf ? `, ${n.testCopies} made` : ''}`;
    $('nft').innerHTML = view.nft.map(n => `
      <div class="admin-series-row">
        <div><strong>${esc(n.name)}</strong><span class="admin-from">${esc(n.collection || '')}${n.mint ? `, mint ${esc(short(n.mint))}` : ''}</span></div>
        <div class="admin-chips"><span class="admin-tag ${n.real ? 'admin-tag-live' : ''}">${kind(n)}</span>${n.testOf ? `<span class="admin-tag admin-tag-demo">${found(n)}</span>` : ''}${n.awardOneIn ? `<span class="admin-tag">Real find 1 in ${n.awardOneIn}</span>` : ''}</div>
      </div>`).join('') || '<p class="admin-empty">No NFT cards.</p>';
  }

  function drawAudit() {
    const names = Object.fromEntries(view.testers.map(t => [t.playerId, t.name || t.playerId]));
    const who = id => names[id] || id;
    const say = a => {
      const d = a.detail || {};
      if (a.action === 'testing-owner') return `owner set to ${who(d.after)}`;
      if (a.action === 'testing-drops') return Object.entries(d).map(([k, v]) => k === 'on' ? (v ? 'test drops on' : 'test drops paused') : k === 'oneIn' ? `once in ${v} rounds` : `hold up to ${v}`).join('; ');
      if (a.action === 'testing-faucet') return `faucet ${Object.entries(d.drip || {}).map(([k, v]) => `${k} ${v}`).join(', ')}`;
      if (a.action === 'testing-series') return `${d.series} set to ${d.state}`;
      if (a.action === 'card-series') return `${d.series} set to ${d.after}${d.after === 'live' ? ', drops on' : ', drops off'}`;
      if (a.action === 'card-drops') return `drops ${Object.entries(d.after || {}).map(([k, v]) => `${k} ${v ? 'on' : 'off'}`).join(', ')}`;
      if (a.action === 'testing-feature') return `${d.feature} set to ${d.state}`;
      if (a.action === 'testing-railway-import') return `moved ${(d.copied || []).map(who).join(', ') || 'nobody'} into this list${(d.skipped || []).length ? `, left out ${(d.skipped || []).join(', ')} (no longer exists)` : ''}`;
      if (a.action === 'tester') return `${who(d.playerId)}: ${d.after && d.after.enabled !== undefined ? (d.after.enabled ? 'test drops on' : 'test drops off') : 'award wallet changed'}`;
      if (a.action === 'tester-removed') return `${who(d.playerId)} removed`;
      return a.action;
    };
    $('audit').innerHTML = view.audit.length ? view.audit.map(a => `<li><time>${esc(new Date(a.at).toLocaleString())}</time>${esc(a.who)}: ${esc(say(a))}</li>`).join('') : '<li>No changes yet.</li>';
  }

  function draw() { if (!view) return; drawMode(); drawTesters(); drawDrops(); drawFeatures(); drawFaucet(); drawCards(); drawAudit(); }

  // ---------- changes ----------
  $('testers').addEventListener('click', e => {
    const box = e.target.closest('.admin-tester'); if (!box) return;
    const t = view.testers[+box.dataset.i];
    if (e.target.classList.contains('t-history')) drawHistory(box, t);
    else if (e.target.classList.contains('t-owner')) change('Make this the owner?', `${t.name || t.playerId} becomes the one built-in tester. It follows their account if the id changes, and can't be removed. The old owner stays an ordinary tester.`, 'POST', '/owner', { playerId: t.playerId });
    else if (e.target.classList.contains('t-remove')) change('Remove this tester?', `${t.name || t.playerId} will no longer find test cards. Their award wallet stays saved.`, 'DELETE', `/testers/${encodeURIComponent(t.playerId)}`);
  });
  $('testers').addEventListener('change', e => {
    if (!e.target.classList.contains('t-on')) return;
    const t = view.testers[+e.target.closest('.admin-tester').dataset.i], on = e.target.checked;
    change(on ? 'Switch test drops on?' : 'Switch test drops off?', `${t.name || t.playerId} ${on ? 'can' : 'can no longer'} find test cards in play.`, 'PATCH', `/testers/${encodeURIComponent(t.playerId)}`, { enabled: on });
  });
  let picked = null;
  const picker = window.Admin.playerPicker($('newId'), { onPick: p => { picked = p; }, onClear: () => { picked = null; } });
  $('addTester').addEventListener('submit', e => {
    e.preventDefault();
    const id = picked ? picked.id : $('newId').value.trim();
    if (!/^p_[A-Za-z0-9]{8,32}$/.test(id)) { status('Type part of the player\'s name and pick them, or paste a whole player ID.', 'bad'); return; }
    change('Add this tester?', `${picked ? `${picked.name} (${id})` : id} can find test cards once they have an award wallet.`, 'PATCH', `/testers/${encodeURIComponent(id)}`, { enabled: true })
      .then(ok => { if (ok) { picker.clear(); picked = null; } });
  });
  $('importRailway').addEventListener('click', () => change('Copy these testers into this list?', 'Each one that still has an account becomes an ordinary tester you can remove here. An id that no longer exists is left out.', 'POST', '/railway-import', {}));
  $('dropsOn').addEventListener('change', e => change(e.target.checked ? 'Switch test drops on?' : 'Pause test drops?', e.target.checked ? 'Testers can find test copies in play again.' : 'No tester finds a test copy in play until you switch this back on. Cards already found stay.', 'PATCH', '/drops', { on: e.target.checked }));
  $('saveDrops').addEventListener('click', () => {
    const oneIn = Number($('oneIn').value), holdMax = Number($('holdMax').value);
    if (!Number.isInteger(oneIn) || oneIn < 1 || oneIn > 1000) { status('Odds: a whole number from 1 to 1000.', 'bad'); return; }
    if (!Number.isInteger(holdMax) || holdMax < 1 || holdMax > 10) { status('Hold: a whole number from 1 to 10.', 'bad'); return; }
    change('Save test drops?', `Testers find a test copy about once in ${oneIn} counted rounds and hold up to ${holdMax}. Test network only.`, 'PATCH', '/drops', { oneIn, holdMax });
  });
  $('saveFaucet').addEventListener('click', () => {
    const drip = {}; let bad = null;
    document.querySelectorAll('#faucet [data-token]').forEach(i => {
      const n = Number(i.value);
      if (!Number.isInteger(n) || n < 1 || n > Number(i.max)) bad = i.dataset.token;
      drip[i.dataset.token] = n;
    });
    if (bad) { status(`${bad.toUpperCase()}: a whole number from 1 to its limit.`, 'bad'); return; }
    change('Save faucet amounts?', `One pull gives ${Object.entries(drip).map(([k, v]) => `${v} test ${k.toUpperCase()}`).join(', ')}. Devnet only.`, 'PATCH', '/faucet', { drip });
  });
  $('series').addEventListener('click', e => {
    const b = e.target.closest('[data-state]'); if (!b) return;
    const row = b.closest('[data-series]'), s = view.series.find(x => x.id === row.dataset.series);
    if (!s || s.state === b.dataset.state) return;
    // One control with the card drops (Dec 29): Live switches the series' drops on in the game; Preview and Hidden switch them off.
    const what = { preview: 'Drops stop. Players see the cards face up, marked Coming soon.', live: 'The cards start dropping in the game for every player. This reaches real players.', hidden: 'Drops stop and players see nothing of this series.' }[b.dataset.state];
    change(`Set ${s.name} to ${b.textContent}?`, what, 'PATCH', `/series/${encodeURIComponent(s.id)}`, { state: b.dataset.state });
  });

  $('features').addEventListener('click', e => {
    const b = e.target.closest('[data-fstate]'); if (!b) return;
    const f = view.features.find(x => x.id === b.closest('[data-feature]').dataset.feature);
    if (!f || f.state === b.dataset.fstate) return;
    const what = { off: 'Nobody gets it, testers included.', testers: 'Only the people on the Testers list get it.', everyone: 'Every player gets it. This reaches real players.' }[b.dataset.fstate];
    change(`Set ${f.name} to ${b.textContent}?`, what, 'PATCH', `/features/${encodeURIComponent(f.id)}`, { state: b.dataset.fstate });
  });

  showTab(location.hash.slice(1));
  call('GET', '').then(v => { view = v; draw(); status(''); }).catch(e => status(`Could not load: ${e.message}`, 'bad'));
  drawDemoWallets();
  window.__testingPanel = { setView(v) { view = v; draw(); status(''); } };   // used only to draw the page with sample data in a screenshot
})();
