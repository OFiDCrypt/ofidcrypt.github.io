/**
 * The card distribution test panel: shows the game's two switches, lets you set each series' shares and sources and the boost cards' share,
 * pulls 1,000 cards as a preview, and shows the settings as data. Everything stays on this device (js/distribution.js); nothing is sent.
 */
(function () {
  'use strict';

  const GB = globalThis.GBlinko || {}, D = globalThis.CardsDistribution, $ = id => document.getElementById(id);
  const list = D.cards(GB), c = (GB.CONFIG && GB.CONFIG.card) || {}, colors = (c.emotes && c.emotes.colors) || {};
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const cap = s => s[0].toUpperCase() + s.slice(1);
  let settings = D.load(list);

  function renderSwitches() {
    const sw = (on, label, where) =>
      `<div class="ca-row"><span>${label}</span><span class="${on ? 'ca-on' : 'ca-off'}">${on ? 'On' : 'Off'}</span><span class="ca-muted ca-small" style="margin:0">${where}</span></div>`;
    $('switches').innerHTML = '<h2>In the game\u2019s card book</h2>'
      + sw(!!(c.emotes && c.emotes.enabled), `Bouncy emote cards (${list.emotes.length})`, 'CONFIG.card.emotes.enabled')
      + sw(!!(c.boosts && c.boosts.enabled), `Boost cards (${list.boosts.length})`, 'CONFIG.card.boosts.enabled')
      + '<p class="ca-muted ca-small">These switches show or hide the cards for everyone, looks only, and change with a new build. The settings below are a test.</p>';
  }

  function renderSeries() {
    $('series').innerHTML = '<h2>Series</h2>' + list.series.map(s => {
      const st = settings.series[s], sum = D.RARITIES.reduce((n, r) => n + Math.max(0, +st.shares[r] || 0), 0) || 1;
      return `<h3>Series ${esc(s.replace(/^S/, ''))}</h3>
        <label class="ca-check"><input type="checkbox" data-s="${s}" data-k="on" ${st.on ? 'checked' : ''}> In the mix</label>
        <div class="ca-row">${D.SOURCES.map(x => `<label class="ca-check"><input type="checkbox" data-s="${s}" data-src="${x.id}" ${st.sources[x.id] ? 'checked' : ''}> ${esc(x.label)}</label>`).join('')}</div>
        <div class="ca-grid">${D.RARITIES.map(r => {
          const n = list.emotes.filter(k => k.series === s && k.rarity === r).length;
          return `<span style="color:${colors[r] || '#fff'}">${cap(r)} <span class="ca-muted">(${n} cards)</span></span><input type="number" min="0" max="1000" step="0.1" value="${+st.shares[r]}" data-s="${s}" data-r="${r}" aria-label="Share for ${r}"><span class="ca-pct">${((Math.max(0, +st.shares[r] || 0) / sum) * 100).toFixed(1)}%</span>`;
        }).join('')}</div>`;
    }).join('');
  }

  function renderBoosts() {
    const b = settings.boosts;
    $('boosts').innerHTML = `<h2>Boost cards</h2>
      <label class="ca-check"><input type="checkbox" data-b="on" ${b.on ? 'checked' : ''}> In the mix</label>
      <div class="ca-row">${D.SOURCES.map(x => `<label class="ca-check"><input type="checkbox" data-bsrc="${x.id}" ${b.sources[x.id] ? 'checked' : ''}> ${esc(x.label)}</label>`).join('')}</div>
      <div class="ca-grid"><span>Share of all pulls</span><input type="number" min="0" max="100" step="1" value="${+b.share}" data-b="share" aria-label="Boost share"><span class="ca-pct">%</span></div>`;
  }

  function renderJson() { $('json').value = JSON.stringify(settings, null, 2); }
  function all() { renderSwitches(); renderSeries(); renderBoosts(); renderJson(); }
  const changed = () => { D.save(settings); renderSeries(); renderBoosts(); renderJson(); };

  $('series').addEventListener('change', e => {
    const el = e.target, st = settings.series[el.dataset.s]; if (!st) return;
    if (el.dataset.k === 'on') st.on = el.checked;
    else if (el.dataset.src) st.sources[el.dataset.src] = el.checked;
    else if (el.dataset.r) st.shares[el.dataset.r] = Math.max(0, Math.min(1000, Math.round((+el.value || 0) * 10) / 10));
    changed();
  });
  $('boosts').addEventListener('change', e => {
    const el = e.target, b = settings.boosts;
    if (el.dataset.b === 'on') b.on = el.checked;
    else if (el.dataset.b === 'share') b.share = Math.max(0, Math.min(100, Math.round(+el.value || 0)));
    else if (el.dataset.bsrc) b.sources[el.dataset.bsrc] = el.checked;
    changed();
  });
  $('reset').addEventListener('click', () => { D.clear(); settings = D.load(list); all(); $('out').innerHTML = ''; });

  $('source').innerHTML = D.SOURCES.map(x => `<option value="${x.id}">${esc(x.label)}</option>`).join('');
  $('pull').addEventListener('click', () => {
    const src = $('source').value, n = 1000, got = {}, byR = {};
    let seed = (Date.now() & 0x7fffffff) || 1;
    const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < n; i++) { const k = D.pick(settings, list, src, r()); if (!k) break; got[k.id] = (got[k.id] || 0) + 1; byR[k.rarity] = (byR[k.rarity] || 0) + 1; }
    if (!Object.keys(got).length) { $('out').innerHTML = '<p class="ca-muted">Nothing can come from this source with these settings.</p>'; return; }
    const max = Math.max(...Object.values(byR));
    const rows = D.RARITIES.concat('boost')
      .filter(x => byR[x])
      .map(
        x =>
          `<div class="ca-bar"><span>${cap(x)}</span><span class="ca-fill" style="width:${(byR[x] / max) * 100}%;background:${colors[x] || '#ff9a3c'}"></span><span>${((byR[x] / n) * 100).toFixed(1)}%</span></div>`
      )
      .join('');
    const all_ = list.emotes.concat(list.boosts), top = Object.entries(got).sort((a, b) => b[1] - a[1]).slice(0, 12);
    const distinct = Object.keys(got).filter(id => id.startsWith('emote-')).length;
    $('out').innerHTML =
      `<div class="ca-bars">${rows}</div><p class="ca-muted ca-small">${distinct} of ${list.emotes.length} emote cards came up at least once. Most pulled:</p>` +
      `<div class="ca-cards">${top
        .map(([id, k]) => {
          const card = all_.find(x => x.id === id);
          const src_ = (GB.sharedImages || {})[card.slot];
          return `<figure><img alt="${esc(card.name)}" data-src="${esc(src_ ? '../' + src_.replace(/^assets\/cards\//, 'assets/cards/small/') : '')}"><figcaption>${esc(card.num ? '#' + String(card.num).padStart(4, '0') : card.name)} \u00b7 ${k}</figcaption></figure>`;
        })
        .join('')}</div>`;
    $('out').querySelectorAll('img[data-src]').forEach(img => { img.onload = () => img.classList.add('ca-in'); img.src = img.dataset.src; });   // fade in, never pop in
  });

  all();
})();
