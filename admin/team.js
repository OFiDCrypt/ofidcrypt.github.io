// admin.giddys.ca/team (staff roles step 3, Jan 2, 2027): the staff list, adding and removing staff, changing a role, and what each
// role can do. Kept in the account service; the server function is functions/admin/api/team. Only an owner can change the team,
// and the account service refuses new staff until the owner list (PANEL_OWNER_EMAILS) is set on Railway.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const { ROLES, SCOPES, PERMS, permWords } = window.AdminStaff;
  const call = api('/admin/api/team', 'X-Team-Panel');
  let roles = null, staff = [];

  const options = (list, words, value) => list.map((x) => `<option value="${esc(x)}"${x === value ? ' selected' : ''}>${esc(words(x))}</option>`).join('');
  const roleName = (r) => (ROLES[r] ? ROLES[r].name : r);
  const scopeName = (s) => SCOPES[s] || s;
  const scopeWords = (s) => ({ giddys: 'the Giddy\u2019s admin', ofidcrypt: 'the OFiDCrypt admin', all: 'both admins' }[s] || s);
  const scopes = () => ['giddys', 'ofidcrypt', 'all'].filter((s) => s === 'all' || roles.sites.includes(s));

  // ---------- the staff list ----------
  function drawStaff() {
    const live = staff.filter((x) => !x.removedAt), gone = staff.filter((x) => x.removedAt);
    const row = (x) => x.removedAt
      ? `<tr class="admin-muted"><td data-label="Name">${esc(x.name)}</td><td data-label="Email">${esc(x.emailHint)}</td><td data-label="Role">${esc(roleName(x.role))}</td>
          <td data-label="Admin">${esc(scopeName(x.scope))}</td><td data-label="Last signed in">${esc(ago(x.lastSeenAt))}</td><td>Removed ${esc(ago(x.removedAt))}</td></tr>`
      : `<tr data-id="${esc(x.id)}"><td data-label="Name" class="admin-wide">${esc(x.name)}</td><td data-label="Email">${esc(x.emailHint)}</td>
          <td data-label="Role"><select class="admin-input" data-role aria-label="Role for ${esc(x.name)}">${options(roles.staffRoles, roleName, x.role)}</select></td>
          <td data-label="Admin"><select class="admin-input" data-scope aria-label="Admin for ${esc(x.name)}">${options(scopes(), scopeName, x.scope)}</select></td>
          <td data-label="Last signed in">${esc(ago(x.lastSeenAt))}</td>
          <td class="admin-wide"><button class="btn" type="button" data-remove>Remove</button></td></tr>`;
    $('rows').innerHTML = live.length || gone.length ? live.map(row).join('') + gone.map(row).join('') : '<tr><td class="admin-empty" colspan="6">Nobody yet. Only you can use these pages.</td></tr>';
  }

  // ---------- what each role can do ----------
  function drawRoles() {
    $('roleList').innerHTML = roles.roles.map((r) => `<p class="admin-sub"><strong>${esc(roleName(r))}:</strong> ${esc(ROLES[r] ? ROLES[r].who : '')}</p>`).join('');
    $('permHead').innerHTML = `<tr><th>Area</th><th>Lets them</th>${roles.roles.map((r) => `<th>${esc(roleName(r))}</th>`).join('')}</tr>`;
    const order = Object.keys(PERMS).filter((p) => roles.perms[p]).concat(Object.keys(roles.perms).filter((p) => !PERMS[p]));
    $('permRows').innerHTML = order.map((p) => `<tr><td data-label="Area">${esc(PERMS[p] ? PERMS[p][0] : '')}</td><td data-label="Lets them" class="admin-wide">${esc(permWords(p))}</td>
      ${roles.roles.map((r) => `<td data-label="${esc(roleName(r))}">${roles.perms[p].includes(r) ? 'Yes' : ''}</td>`).join('')}</tr>`).join('');
  }

  // ---------- the owner list ----------
  function drawOwners(ownersSet) {
    $('ownersCard').hidden = ownersSet;
    $('ownersNote').textContent = 'The owner list isn\u2019t set yet, so every sign-in that Cloudflare Access lets through counts as the owner. That is only you today. '
      + 'Staff can be added once PANEL_OWNER_EMAILS (your email) is set on the account service in Railway.';
    $('addBtn').disabled = !ownersSet;
  }

  async function load() {
    try {
      const [r, s] = await Promise.all([call('GET', '/roles'), call('GET')]);
      roles = r; staff = s.staff;
      $('addRole').innerHTML = options(roles.staffRoles, roleName, 'viewer');
      $('addScope').innerHTML = options(scopes(), scopeName, 'giddys');
      drawOwners(s.ownersSet); drawStaff(); drawRoles();
      status(`${staff.filter((x) => !x.removedAt).length} on the team besides you.`, 'good');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
  }

  // ---------- changes (each one asked first) ----------
  const person = (el) => staff.find((x) => x.id === el.closest('tr').dataset.id);
  async function change(title, body, run, okLabel) {
    if (!(await confirmChange(title, body, okLabel))) { drawStaff(); return; }
    try { await run(); await load(); status('Saved. It shows in the activity log.', 'good'); } catch (e) { drawStaff(); status(`Not saved: ${e.message}`, 'bad'); }
  }

  $('rows').addEventListener('change', (e) => {
    const x = person(e.target); if (!x) return;
    if (e.target.matches('[data-role]')) {
      const role = e.target.value;
      change(`Make ${x.name} ${roleName(role)}?`, ROLES[role].who, () => call('PUT', `/${x.id}`, { role }));
    } else if (e.target.matches('[data-scope]')) {
      const scope = e.target.value;
      change(`Give ${x.name} ${scopeWords(scope)}?`, `Their role then covers ${scopeWords(scope)} and nothing else.`, () => call('PUT', `/${x.id}`, { scope }));
    }
  });
  $('rows').addEventListener('click', (e) => {
    if (!e.target.matches('[data-remove]')) return;
    const x = person(e.target);
    change(`Remove ${x.name} from the team?`, 'They can no longer use the admin pages. The activity log keeps their past changes.', () => call('DELETE', `/${x.id}`), 'Remove');
  });
  $('add').addEventListener('submit', (e) => {
    e.preventDefault();
    const next = { name: $('addName').value.trim(), email: $('addEmail').value.trim(), role: $('addRole').value, scope: $('addScope').value };
    change(`Add ${next.name} as ${roleName(next.role)}?`, `${ROLES[next.role].who} The role covers ${scopeWords(next.scope)}. They can sign in once ${next.email} is also allowed in Cloudflare Access.`,
      async () => { await call('POST', '', next); $('add').reset(); }, 'Add');
  });

  load();
})();
