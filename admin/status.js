// The System status page (admin.giddys.ca/status). Draws what functions/admin/api/status.js found; it changes nothing.
// Each row: a coloured dot (green up, yellow slow or partly working, red down, dashed needs a key), the name, how long the check
// took, and a short detail. A row with a link opens that service's own dashboard.
(function () {
  'use strict';
  const { $, esc, status, api } = window.Admin;
  const call = api('/admin/api/status', 'X-Status-Page');
  const WORD = { up: 'Up', slow: 'Check', down: 'Down', key: 'Needs a key', info: '' };

  function render(r) {
    const all = r.groups.flatMap(g => g.items), n = s => all.filter(x => x.state === s).length;
    $('summary').innerHTML = [['up', `${n('up')} up`], ['slow', n('slow') ? `${n('slow')} to check` : ''], ['down', n('down') ? `${n('down')} down` : ''], ['key', n('key') ? `${n('key')} need a key` : '']]
      .filter(([, t]) => t).map(([s, t]) => `<span class="admin-pill ${s}">${t}</span>`).join('');
    $('groups').innerHTML = r.groups.map(g => `
      <section class="admin-card">
        <h2>${esc(g.name)}</h2><p class="admin-sub">${esc(g.about)}</p>
        <div class="admin-checks">${g.items.map(x => `
          <${x.link ? `a href="${esc(x.link)}" target="_blank" rel="noopener"` : 'div'} class="admin-check">
            <span class="admin-dot ${x.state === 'key' ? 'key' : x.state}" aria-label="${esc(WORD[x.state] || x.state)}"></span>
            <strong>${esc(x.name)}</strong>
            <span class="admin-check-ms">${x.state === 'key' ? 'needs a key' : x.ms != null ? `${x.ms} ms` : ''}</span>
            <span class="admin-check-detail">${esc(x.detail)}</span>
          </${x.link ? 'a' : 'div'}>`).join('')}</div>
      </section>`).join('');
    $('keys').innerHTML = r.keys.map(k => `<div class="admin-key${k.set ? ' is-set' : ''}"><strong>${k.set ? '✓ ' : ''}${esc(k.name)} <span class="admin-mono">${esc(k.env)}</span></strong>
      <p><b>Allows:</b> ${esc(k.allows)}</p>${k.set ? '' : `<p><b>Where to make it:</b> ${esc(k.how)}</p>`}</div>`).join('');
    status(`Checked ${new Date(r.checkedAt).toLocaleTimeString()}.`, n('down') ? 'bad' : 'good');
  }
  async function check() {
    $('again').disabled = true; status('Checking…');
    try { render(await call('GET')); } catch (e) { status(`Could not check: ${e.message}`, 'bad'); }
    $('again').disabled = false;
  }
  $('again').addEventListener('click', check);
  check();
  window.__statusPage = { render };   // used only to draw the page with sample data in a screenshot
})();
