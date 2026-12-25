// The System status page (admin.giddys.ca/status). Draws what functions/admin/api/status.js found; it changes nothing.
// Each row: a coloured dot (green up, yellow slow or partly working, red down, dashed needs a key), the name, how long the check
// took, and a short detail. A row with a link opens that service's own dashboard.
(function () {
  'use strict';
  const { $, esc, status, api } = window.Admin;
  const call = api('/admin/api/status', 'X-Status-Page');
  const WORD = { up: 'Up', slow: 'Check', down: 'Down', key: 'Needs a key', info: '' };
  const FOLDS = 'admin.status.folded';
  let folds = {};   // group id -> true when folded by hand
  try { folds = JSON.parse(localStorage.getItem(FOLDS) || '{}') || {}; } catch (e) { folds = {}; }
  // a fold opened or closed by hand is remembered (the toggle event does not bubble, so it is caught on the way down)
  document.addEventListener('toggle', e => {
    const d = e.target; if (!d.matches || !d.matches('details[data-group]')) return;
    folds[d.dataset.group] = !d.open;
    try { localStorage.setItem(FOLDS, JSON.stringify(folds)); } catch (x) { /* private mode: not remembered */ }
  }, true);

  function render(r) {
    const all = r.groups.flatMap(g => g.items), n = s => all.filter(x => x.state === s).length;
    $('summary').innerHTML = [['up', `${n('up')} up`], ['slow', n('slow') ? `${n('slow')} to check` : ''], ['down', n('down') ? `${n('down')} down` : ''], ['key', n('key') ? `${n('key')} need a key` : '']]
      .filter(([, t]) => t).map(([s, t]) => `<span class="admin-pill ${s}">${t}</span>`).join('');
    // Each group folds (Madden, Dec 25: Websites "collapsible with a right expand arrow"): the header keeps the group's own count, so a
    // folded group still says whether all is well. Websites starts folded; a group with something down always opens. The choice is
    // remembered on this computer (localStorage), per group.
    $('groups').innerHTML = r.groups.map(g => {
      const bad = g.items.filter(x => x.state === 'down').length, up = g.items.filter(x => x.state === 'up').length;
      const open = bad > 0 || (folds[g.id] !== undefined ? !folds[g.id] : g.id !== 'sites');
      return `
      <details class="admin-card admin-fold" data-group="${esc(g.id)}"${open ? ' open' : ''}>
        <summary><span class="admin-fold-title"><h2>${esc(g.name)}</h2><span class="admin-fold-count${bad ? ' bad' : ''}">${bad ? `${bad} down, ` : ''}${up} of ${g.items.length} up</span></span><span class="admin-fold-arrow" aria-hidden="true"></span></summary>
        <p class="admin-sub">${esc(g.about)}</p>
        <div class="admin-checks">${g.items.map(x => `
          <${x.link ? `a href="${esc(x.link)}" target="_blank" rel="noopener"` : 'div'} class="admin-check">
            <span class="admin-dot ${x.state === 'key' ? 'key' : x.state}" aria-label="${esc(WORD[x.state] || x.state)}"></span>
            <strong>${esc(x.name)}</strong>
            <span class="admin-check-ms">${x.state === 'key' ? 'needs a key' : x.ms != null ? `${x.ms} ms` : ''}</span>
            <span class="admin-check-detail">${esc(x.detail)}</span>
          </${x.link ? 'a' : 'div'}>`).join('')}</div>
      </details>`;
    }).join('');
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
