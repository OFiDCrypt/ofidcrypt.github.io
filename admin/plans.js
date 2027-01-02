// admin.ofidcrypt.com/plans (Madden, Jan 2, 2027: "lay that out and keep it for testers only for now so I can see and amend as
// needed"): the three Commerce store plans, kept in OFiDCrypt Commerce (account-service/src/commerce/plans.js) and read by the
// sign-up and the testers' plans page. Commerce checks the role (plans.view to see, plans.edit to save: owner only) and logs each
// save. Nothing here charges anyone.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/plans', 'X-Plans-Panel');
  let saved = [], limits = { name: 30, monthlyCad: 10000, cardFeePercent: 20, note: 160 };

  // ---- 1. The form ----
  const money = (n) => (Number(n) ? `$${Number(n).toFixed(Number(n) % 1 ? 2 : 0)} a month` : 'Free');
  const strip = (list) => list.map((p) => ({ id: p.id, name: p.name, monthlyCad: Number(p.monthlyCad), cardFeePercent: Number(p.cardFeePercent), note: p.note, soon: !!p.soon }));

  function draw(list) {
    $('plans').innerHTML = list.map((p) => `<section class="admin-card" data-id="${esc(p.id)}">
      <h2>${esc(p.name)} <span class="admin-tag" data-tag>${p.soon ? 'Coming soon' : 'Open'}</span></h2>
      <p class="admin-sub" data-sum>${esc(money(p.monthlyCad))}, ${esc(String(p.cardFeePercent))}% on card sales${p.updatedAt ? ` · saved ${esc(ago(p.updatedAt))}${p.updatedBy ? ` by ${esc(p.updatedBy)}` : ''}` : ''}</p>
      <div class="admin-grid2">
        <label class="admin-field"><span class="admin-label">Name</span><input class="admin-input" data-k="name" maxlength="${limits.name}" value="${esc(p.name)}"></label>
        <label class="admin-field"><span class="admin-label">Price a month (CAD)</span><input class="admin-input" data-k="monthlyCad" inputmode="decimal" value="${esc(String(p.monthlyCad))}"></label>
        <label class="admin-field"><span class="admin-label">Card fee on sales (%)</span><input class="admin-input" data-k="cardFeePercent" inputmode="decimal" value="${esc(String(p.cardFeePercent))}"></label>
      </div>
      <label class="admin-field"><span class="admin-label">What it gives, as the sign-up shows it (up to ${limits.note} characters)</span><textarea class="admin-input admin-input-grow" data-k="note" rows="2" maxlength="${limits.note}">${esc(p.note)}</textarea></label>
      ${p.id === 'starter'
        ? '<p class="admin-mode is-demo is-note">Starter stays open, so a new store always has a plan to pick.</p>'
        : `<label class="admin-toggle"><input type="checkbox" data-k="soon"${p.soon ? ' checked' : ''}><span class="admin-switch"></span><span data-soon-label>${p.soon ? 'Coming soon: can\u2019t be picked, price for testers only' : 'Open: anyone can pick it and see its price'}</span></label>`}
    </section>`).join('');
  }

  /** The form as plans, in order */
  function read() {
    return [...document.querySelectorAll('#plans [data-id]')].map((card) => {
      const v = (k) => card.querySelector(`[data-k="${k}"]`);
      return {
        id: card.dataset.id, name: v('name').value.trim(), monthlyCad: Number(v('monthlyCad').value), cardFeePercent: Number(v('cardFeePercent').value),
        note: v('note').value.trim(), soon: card.dataset.id === 'starter' ? false : v('soon').checked,
      };
    });
  }
  const changed = () => { $('savebar').hidden = JSON.stringify(read()) === JSON.stringify(strip(saved)); };

  function labels() {
    read().forEach((p) => {
      const card = document.querySelector(`#plans [data-id="${p.id}"]`);
      card.querySelector('[data-tag]').textContent = p.soon ? 'Coming soon' : 'Open';
      const l = card.querySelector('[data-soon-label]');
      if (l) l.textContent = p.soon ? 'Coming soon: can\u2019t be picked, price for testers only' : 'Open: anyone can pick it and see its price';
    });
  }

  // ---- 2. Loading and saving ----
  function show(r) {
    saved = r.plans;
    if (r.limits) limits = r.limits;
    draw(saved);
    changed();
  }
  async function load() {
    try {
      show(await call('GET', ''));
      status('Ready.', 'good');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  $('plans').addEventListener('input', () => { labels(); changed(); });
  $('undo').addEventListener('click', () => { draw(saved); changed(); });
  $('save').addEventListener('click', async () => {
    const next = read();
    const lines = next.map((p) => `${p.name}: ${money(p.monthlyCad)}, ${p.cardFeePercent}% on card sales${p.soon ? ' (Coming soon)' : ''}`).join('. ');
    if (!(await confirmChange('Save the store plans?', `${lines}. The sign-up shows these within a minute. Nothing is charged.`))) return;
    $('save').disabled = true;
    try {
      show(await call('PUT', '', { plans: next }));
      status('Saved. The sign-up shows the new plans within a minute.', 'good');
    } catch (err) { status(`Not saved: ${err.message}`, 'bad'); }
    $('save').disabled = false;
  });

  load();
})();
