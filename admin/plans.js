// admin.ofidcrypt.com/plans (Madden, Jan 2, 2027: "lay that out and keep it for testers only for now so I can see and amend as
// needed"): the three Commerce store plans, kept in OFiDCrypt Commerce (account-service/src/commerce/plans.js) and read by the
// sign-up and the testers' plans page. Commerce checks the role (plans.view to see, plans.edit to save: owner only) and logs each
// save. Nothing here charges anyone.
// Prices and fees go to Commerce as typed: Commerce refuses an empty box or "19,99" and names the field, so a blank price is
// never saved as free (team 1, Jan 2).
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/plans', 'X-Plans-Panel');
  const SOON_TEXT = 'Coming soon: can\u2019t be picked, price for testers only';
  const OPEN_TEXT = 'Open: anyone can pick it and see its price';
  let saved = [];
  let limits = { name: 30, monthlyCad: 10000, cardFeePercent: 20, note: 160 };

  // ---- 1. The form ----
  const money = (n) => (Number(n) ? `$${Number(n).toFixed(Number(n) % 1 ? 2 : 0)} a month` : 'Free');
  /** A typed price or fee is a number only when the box holds one ("19", "19.99"). */
  const isNumber = (text) => text !== '' && Number.isFinite(Number(text));
  /** The saved plans in the same shape read() gives, so the two compare */
  const strip = (list) =>
    list.map((p) => ({
      id: p.id,
      name: p.name,
      monthlyCad: String(p.monthlyCad),
      cardFeePercent: String(p.cardFeePercent),
      note: p.note,
      soon: !!p.soon,
    }));

  /** The line under a plan's name: its price, its card fee, and when it was last saved and by whom */
  function summary(p) {
    const by = p.updatedBy ? ` by ${esc(p.updatedBy)}` : '';
    const when = p.updatedAt ? ` · saved ${esc(ago(p.updatedAt))}${by}` : '';
    return `${esc(money(p.monthlyCad))}, ${esc(String(p.cardFeePercent))}% on card sales${when}`;
  }
  /** Starter's fixed note, or the Coming soon switch for Plus and Pro */
  function soonControl(p) {
    if (p.id === 'starter') {
      return '<p class="admin-mode is-demo is-note">Starter stays open, so a new store always has a plan to pick.</p>';
    }
    return `<label class="admin-toggle">
        <input type="checkbox" data-k="soon"${p.soon ? ' checked' : ''}><span class="admin-switch"></span>
        <span data-soon-label>${p.soon ? SOON_TEXT : OPEN_TEXT}</span>
      </label>`;
  }
  /** A labelled one-line box */
  function field(label, key, value, extra = '') {
    return `<label class="admin-field"><span class="admin-label">${label}</span>
        <input class="admin-input" data-k="${key}" value="${esc(String(value))}"${extra}></label>`;
  }
  /** One plan's card */
  function card(p) {
    const noteLabel = `What it gives, as the sign-up shows it (up to ${limits.note} characters)`;
    return `<section class="admin-card" data-id="${esc(p.id)}">
      <h2>${esc(p.name)} <span class="admin-tag" data-tag>${p.soon ? 'Coming soon' : 'Open'}</span></h2>
      <p class="admin-sub" data-sum>${summary(p)}</p>
      <div class="admin-grid2">
        ${field('Name', 'name', p.name, ` maxlength="${limits.name}"`)}
        ${field('Price a month (CAD)', 'monthlyCad', p.monthlyCad, ' inputmode="decimal"')}
        ${field('Card fee on sales (%)', 'cardFeePercent', p.cardFeePercent, ' inputmode="decimal"')}
      </div>
      <label class="admin-field">
        <span class="admin-label">${noteLabel}</span>
        <textarea class="admin-input admin-input-grow" data-k="note" rows="2" maxlength="${limits.note}">${esc(p.note)}</textarea>
      </label>
      ${soonControl(p)}
    </section>`;
  }
  const draw = (list) => {
    $('plans').innerHTML = list.map(card).join('');
  };

  /** The form as plans, in order, with prices and fees as typed */
  function read() {
    return [...document.querySelectorAll('#plans [data-id]')].map((el) => {
      const v = (k) => el.querySelector(`[data-k="${k}"]`);
      return {
        id: el.dataset.id,
        name: v('name').value.trim(),
        monthlyCad: v('monthlyCad').value.trim(),
        cardFeePercent: v('cardFeePercent').value.trim(),
        note: v('note').value.trim(),
        soon: el.dataset.id === 'starter' ? false : v('soon').checked,
      };
    });
  }
  const changed = () => {
    $('savebar').hidden = JSON.stringify(read()) === JSON.stringify(strip(saved));
  };

  function labels() {
    read().forEach((p) => {
      const el = document.querySelector(`#plans [data-id="${p.id}"]`);
      el.querySelector('[data-tag]').textContent = p.soon ? 'Coming soon' : 'Open';
      const l = el.querySelector('[data-soon-label]');
      if (l) l.textContent = p.soon ? SOON_TEXT : OPEN_TEXT;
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
    } catch (e) {
      status(`Could not load: ${e.message}`, 'bad');
    }
  }

  $('plans').addEventListener('input', () => {
    labels();
    changed();
  });
  $('undo').addEventListener('click', () => {
    draw(saved);
    changed();
  });
  $('save').addEventListener('click', async () => {
    const next = read();
    // A box that doesn't hold a number is named here, before the confirm, rather than shown there as Free
    const wrong = next.find((p) => !isNumber(p.monthlyCad) || !isNumber(p.cardFeePercent));
    if (wrong) {
      status(`${wrong.name || wrong.id}: type the price and the card fee as numbers, like 19 or 19.99.`, 'bad');
      return;
    }
    const soon = (p) => (p.soon ? ' (Coming soon)' : '');
    const line = (p) => `${p.name}: ${money(p.monthlyCad)}, ${p.cardFeePercent}% on card sales${soon(p)}`;
    const body = `${next.map(line).join('. ')}. The sign-up shows these within a minute. Nothing is charged.`;
    if (!(await confirmChange('Save the store plans?', body))) return;
    $('save').disabled = true;
    try {
      show(await call('PUT', '', { plans: next }));
      status('Saved. The sign-up shows the new plans within a minute.', 'good');
    } catch (err) {
      status(`Not saved: ${err.message}`, 'bad');
    }
    $('save').disabled = false;
  });

  load();
})();
