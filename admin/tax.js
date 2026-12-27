// admin.giddys.ca/tax (Madden, Dec 27): the shop's sales tax settings, saved on the swap server (giddy-key-swaps tax/).
// Off until switched on. A change applies to the next order; orders already made keep the tax they were charged.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  const NAMES = { AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador', NS: 'Nova Scotia',
    NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon' };
  const HST = ['ON', 'NS', 'NB', 'NL', 'PE'];
  let saved = null, draft = null;

  const changed = () => { $('savebar').hidden = JSON.stringify(read()) === JSON.stringify(strip(saved)); };
  const strip = (s) => ({ on: s.on, gstNumber: s.gstNumber, rates: s.rates, pst: s.pst });

  /** The form as settings */
  function read() {
    const rates = {};
    document.querySelectorAll('#rates [data-code]').forEach((box) => { rates[box.dataset.code] = Number(box.value); });
    return {
      on: $('on').checked, gstNumber: $('gstNumber').value.trim(), rates,
      pst: { bc: { on: $('pstOn').checked, rate: Number($('pstRate').value), number: $('pstNumber').value.trim(),
        exempt: $('pstExempt').value.split(',').map((v) => Number(v.trim())).filter((n) => Number.isInteger(n) && n > 0) } },
    };
  }

  function draw(s) {
    $('on').checked = s.on;
    $('gstNumber').value = s.gstNumber || '';
    $('rates').innerHTML = Object.keys(NAMES).map((code) => `<tr><td data-label="Province" class="admin-wide">${esc(NAMES[code])}</td><td data-label="Tax">${HST.includes(code) ? 'HST' : 'GST'}</td>
      <td data-label="Rate %" class="num"><input class="admin-input admin-input-sm" data-code="${code}" inputmode="decimal" value="${esc(s.rates[code])}" aria-label="${esc(NAMES[code])} rate"></td></tr>`).join('');
    $('pstOn').checked = s.pst.bc.on;
    $('pstRate').value = s.pst.bc.rate;
    $('pstNumber').value = s.pst.bc.number || '';
    $('pstExempt').value = s.pst.bc.exempt.join(', ');
    labels();
  }
  function labels() {
    $('onLabel').textContent = $('on').checked ? 'On: checkout adds GST or HST' : 'Off: no tax is added';
    $('pstLabel').textContent = $('pstOn').checked ? 'On: BC orders also pay PST' : 'Off';
  }

  function show(s) {
    saved = s;
    draw(s);
    changed();
  }

  async function load() {
    try {
      const r = await call('GET', '/tax');
      show(r.settings);
      status(r.settings.updatedAt ? `Ready. Last saved ${ago(r.settings.updatedAt)}.` : 'Ready. Never saved: tax is off.', 'good');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  document.querySelector('main').addEventListener('input', () => { labels(); changed(); });
  $('undo').addEventListener('click', () => show(saved));
  $('save').addEventListener('click', async () => {
    const next = read();
    const what = `${next.on ? 'Checkout will add GST or HST by province' : 'Checkout will add no GST or HST'}${next.pst.bc.on ? `, and ${next.pst.bc.rate}% PST on BC orders` : ''}. This changes the totals buyers pay on the next order.`;
    if (!(await confirmChange('Save the sales tax?', what))) return;
    $('save').disabled = true;
    try {
      const r = await call('PUT', '/tax', { settings: next });
      show(r.settings);
      status('Saved. The next order uses these settings.', 'good');
    } catch (err) { status(`Not saved: ${err.message}`, 'bad'); }
    $('save').disabled = false;
  });

  load();
})();
