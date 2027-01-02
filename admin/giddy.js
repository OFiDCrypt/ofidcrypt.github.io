// admin.giddys.ca/giddy (Madden, Dec 27): the GIDDY guards at checkout, saved on the swap server (giddy-key-swaps giddyGuard/).
// GIDDY stays 1 CAD; this page shows its market price and the gap now, and sets the pause point, the order cap and the test shop's
// test price.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  let saved = null;

  const read = () => ({ pauseBelowCad: Number($('pause').value), maxOrderCad: Number($('cap').value), testPriceCad: Number($('testPrice').value) });
  const strip = (s) => ({ pauseBelowCad: s.pauseBelowCad, maxOrderCad: s.maxOrderCad, testPriceCad: s.testPriceCad });
  const changed = () => { $('savebar').hidden = JSON.stringify(read()) === JSON.stringify(strip(saved)); };
  const price = (m) => (m && m.giddyCad != null ? `$${Number(m.giddyCad).toFixed(4)} CAD` : 'unknown');
  const gap = (m) => (m && m.gapPct != null ? `${m.gapPct >= 0 ? '+' : ''}${m.gapPct}% from 1 CAD` : 'unknown');
  const fill = (s) => { $('pause').value = s.pauseBelowCad; $('cap').value = s.maxOrderCad; $('testPrice').value = s.testPriceCad; };

  function show(r) {
    saved = r.settings;
    fill(saved);
    const m = r.live.market;
    const rows = [
      ['Market price', `${price(m)}${m.giddyUsd ? ` (US$${Number(m.giddyUsd).toFixed(4)} at ${m.usdCad} CAD a US dollar)` : ''}`],
      ['Gap', gap(m)],
      ['The shop', r.live.paused ? 'GIDDY is paused at checkout' : 'GIDDY is taken at 1 CAD'],
      ['The test shop', `${r.test.paused ? 'GIDDY paused' : 'GIDDY taken'}, at ${price(r.test.market)}${r.test.market.source === 'test' ? ' (test price)' : ''}`],
    ];
    $('now').innerHTML = rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
    changed();
  }

  async function load() {
    try {
      const r = await call('GET', '/giddy-guard');
      show(r);
      status(r.settings.updatedAt ? `Ready. Last saved ${ago(r.settings.updatedAt)}.` : 'Ready. Never saved: pause under 0.90 CAD, no order cap.', 'good');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  document.querySelector('main').addEventListener('input', changed);
  $('undo').addEventListener('click', () => { fill(saved); changed(); });
  $('save').addEventListener('click', async () => {
    const n = read();
    const pause = n.pauseBelowCad > 0
      ? `Checkout pauses GIDDY while it trades under $${n.pauseBelowCad.toFixed(2)} CAD`
      : 'Checkout never pauses GIDDY';
    const cap = n.maxOrderCad > 0 ? `and GIDDY pays orders up to $${n.maxOrderCad.toFixed(2)} CAD` : 'with no order cap';
    const what = `${pause}, ${cap}. GIDDY stays at 1 CAD.`;
    if (!(await confirmChange('Save the GIDDY guards?', what))) return;
    $('save').disabled = true;
    try {
      await call('PUT', '/giddy-guard', { settings: n });
      await load();
      status('Saved. The next GIDDY order uses these guards.', 'good');
    } catch (err) { status(`Not saved: ${err.message}`, 'bad'); }
    $('save').disabled = false;
  });

  load();
})();
