// admin.giddys.ca/activity (staff roles step 3, Jan 2, 2027): the shared activity log, newest first, 50 at a time. Read only: the
// log lives in the account service and can't be changed. An owner or admin sees everyone's lines; other roles see their own.
(function () {
  'use strict';
  const { $, esc, status, api, ago, download } = window.Admin;
  const { ROLES, PERMS, permWords } = window.AdminStaff;
  const call = api('/admin/api/activity', 'X-Activity-Panel');
  const SERVICES = { pages: 'Admin site', engine: 'Points engine', gks: 'Checkout server', accounts: 'Account service' };
  const when = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  let entries = [], everyone = false, mayExport = false;   // the download is for roles with activity.export (owners)

  function result(e) {
    if (!e.allowed) return '<span class="admin-pill down">Refused: role</span>';
    if (e.status < 400) return '<span class="admin-pill up">Done</span>';
    return `<span class="admin-pill">Not done (${esc(e.status)})</span>`;
  }
  function draw() {
    $('rows').innerHTML = entries.length ? entries.map((e) => `<tr>
      <td data-label="When" title="${esc(e.at)}">${esc(when(e.at))}<br><span class="admin-sub">${esc(ago(e.at))}</span></td>
      <td data-label="Who">${esc(e.who)}<br><span class="admin-sub">${esc(ROLES[e.role] ? ROLES[e.role].name : e.role)}</span></td>
      <td data-label="What" class="admin-wide">${esc(permWords(e.perm))}<br><span class="admin-sub">${esc(PERMS[e.perm] ? PERMS[e.perm][0] : '')}</span></td>
      <td data-label="Where" class="admin-wide">${esc(SERVICES[e.service] || e.service)}<br><span class="admin-sub admin-mono">${esc(e.method)} ${esc(e.path)}</span></td>
      <td data-label="Result">${result(e)}</td></tr>`).join('') : '<tr><td class="admin-empty" colspan="5">Nothing yet. Changes show here as they are made.</td></tr>';
    $('export').hidden = !entries.length || !mayExport;
  }

  async function page(before) {
    const r = await call('GET', before ? `?before=${encodeURIComponent(before)}` : '');
    everyone = r.everyone;
    entries = before ? entries.concat(r.entries) : r.entries;
    $('more').hidden = r.entries.length < 50;
    draw();
    status(`${everyone ? 'Everyone\u2019s changes' : 'Your own changes'}: ${entries.length} shown.`, 'good');
  }

  $('more').addEventListener('click', () => page(entries[entries.length - 1].id).catch((e) => status(`Could not load more: ${e.message}`, 'bad')));
  $('export').addEventListener('click', () => download(`activity-log-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(entries, null, 2)));
  api('/admin/api/me', 'X-Admin-Me')('GET').then((me) => { mayExport = me.owner || me.can.includes('activity.export'); $('export').hidden = !entries.length || !mayExport; }, () => {});
  page().catch((e) => status(`Could not load: ${e.message}`, 'bad'));
})();
