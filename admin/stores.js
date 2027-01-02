// admin.ofidcrypt.com/stores (Madden, Jan 2, 2027, "Selling first"): every business that opened a store on OFiDCrypt Commerce, and
// the owner's free Plus or Pro grant for a friend's store. Data from Commerce through functions/admin/api/stores (staffStores.js
// and grants.js in the points-engine repo). Commerce checks the role again (stores.view: owner and admins; stores.grant: owner)
// and logs every give, change and end. The page shows the grant buttons only when Commerce says this sign-in may use them.
// Nothing here charges anyone: a free plan ends by itself and the store is on its own plan again.
// See products (selling step 2): a store's products as its seller saved them in the product editor, read only.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange } = window.Admin;
  const call = api('/admin/api/stores', 'X-Stores-Panel');
  let data = { businesses: [], plans: [], grantDefaults: { months: 3, remindDays: 7, zone: 'America/Vancouver', maxDays: 366 } };
  let show = 'open';

  // ---- 1. Days ----
  // A last free day is a calendar day ('YYYY-MM-DD') in Pacific time, like Commerce's.
  const DAY_MS = 86400000;
  const asDate = (ymd) => new Date(`${ymd}T12:00:00Z`);
  const ymdOf = (d) => d.toISOString().slice(0, 10);
  /** "Fri, Apr 2, 2027" */
  const dayText = (ymd) =>
    asDate(ymd).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  /** When something happened, as a day: "Jan 2, 2027" */
  const whenText = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  /** Today in Pacific time */
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: data.grantDefaults.zone }).format(new Date());
  const addDays = (ymd, n) => ymdOf(new Date(asDate(ymd).getTime() + n * DAY_MS));
  /** The same day n months on, or the month's last day when it has fewer days (Jan 31 + 1 month = Feb 28) */
  function addMonths(ymd, n) {
    const d = asDate(ymd);
    const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1, 12));
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
    target.setUTCDate(Math.min(d.getUTCDate(), last));
    return ymdOf(target);
  }
  const planName = (id) => (data.plans.find((p) => p.id === id) || { name: id }).name;

  // ---- 2. One business ----
  /** The free plan's line: which plan, its last day, and the reminder */
  function grantFact(g) {
    const reminder = g.remindedAt
      ? `reminder sent ${esc(whenText(g.remindedAt))}`
      : `reminder goes ${esc(dayText(addDays(g.endsOn, -data.grantDefaults.remindDays)))}`;
    const note = g.note ? `<br>Note: ${esc(g.note)}` : '';
    const by = `given by ${esc(g.grantedBy)}${g.changedBy ? `, changed by ${esc(g.changedBy)}` : ''}`;
    return `<b>${esc(planName(g.plan))}</b> free through ${esc(dayText(g.endsOn))}; ${reminder}; ${by}${note}`;
  }
  const storesFact = (b) =>
    b.stores.map((s) => `${esc(s.name)} · commerce.ofidcrypt.com/${esc(s.address || '')}`).join('<br>') || 'None';
  const termsFact = (t) => (t ? `Version ${esc(t.version)}, agreed ${esc(whenText(t.acceptedAt))}` : 'Not recorded');
  const emailFact = (e) =>
    `${esc(e.hint || 'None')} · ${e.setUpMailAt ? `set-up email sent ${esc(whenText(e.setUpMailAt))}` : 'set-up email not sent'}`;

  function facts(b) {
    const rows = [
      ['Stores', storesFact(b)],
      ['Own plan', esc(planName(b.plan))],
      ['Free plan', b.grant ? grantFact(b.grant) : b.pastGrants ? `None now (${b.pastGrants} before)` : 'None'],
      ['Seller terms', termsFact(b.terms)],
      ['Store email', emailFact(b.storeEmail)],
      ['Opened', esc(whenText(b.createdAt)) + (b.closedAt ? `, closed ${esc(whenText(b.closedAt))}` : '')],
    ];
    return `<dl class="admin-facts is-words">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }
  function tags(b) {
    const out = [];
    if (b.grant) out.push(`<span class="admin-tag admin-tag-live">${esc(planName(b.grant.plan))} free</span>`);
    if (b.isTest) out.push('<span class="admin-tag admin-tag-demo">Demo</span>');
    if (b.closedAt) out.push('<span class="admin-tag admin-tag-warn">Closed</span>');
    return out.join(' ');
  }
  function buttons(b) {
    const see = b.stores.map((st) => {
      const words = b.stores.length > 1 ? `See ${esc(st.name)} products` : 'See products';
      return `<button class="btn btn-ghost" type="button" data-act="products" data-store="${esc(st.id)}">${words}</button>`;
    });
    if (!data.mayGrant || b.closedAt) return see.length ? `<div class="admin-row">${see.join('')}</div>` : '';
    const give = `<button class="btn" type="button" data-act="grant" data-id="${esc(b.id)}">${b.grant ? 'Change free plan' : 'Give a free plan'}</button>`;
    const end = b.grant ? `<button class="btn btn-ghost" type="button" data-act="end" data-id="${esc(b.id)}">End free plan</button>` : '';
    return `<div class="admin-row">${give}${end}${see.join('')}</div>`;
  }
  const productsBoxes = (b) => b.stores.map((st) => `<div class="admin-products" data-products="${esc(st.id)}" hidden></div>`).join('');
  const card = (b) => `<section class="admin-card">
      <div class="admin-card-head"><h2>${esc(b.name)}</h2><span>${tags(b)}</span></div>
      ${facts(b)}
      ${buttons(b)}
      ${productsBoxes(b)}
    </section>`;

  // ---- 3. The list ----
  function summary() {
    const list = data.businesses;
    const pill = (n, words) => `<span class="admin-pill">${n} ${esc(words)}</span>`;
    $('summary').innerHTML = [
      pill(list.length, list.length === 1 ? 'business' : 'businesses'),
      pill(list.filter((b) => b.grant).length, 'on a free plan'),
      pill(list.filter((b) => b.isTest).length, 'Demo'),
    ].join('');
  }
  function draw() {
    const empty = `<section class="admin-card"><p class="admin-empty">No ${show === 'all' ? '' : show + ' '}businesses yet.</p></section>`;
    $('list').innerHTML = data.businesses.length ? data.businesses.map(card).join('') : empty;
    summary();
  }
  async function load() {
    status('Loading…');
    try {
      data = await call('GET', `?show=${show}`);
      draw();
      const more = data.more ? ' Showing the newest 500.' : '';
      status((data.mayGrant ? 'Ready.' : 'Ready. Only the owner can give free plans.') + more, 'good');
    } catch (e) {
      status(`Could not load: ${e.message}`, 'bad');
    }
  }

  // ---- 4. A store's products, read only ----
  const STATUS = { active: 'In store', draft: 'Hidden', sold_pending: 'Being bought', sold: 'Sold', archived: 'Removed' };
  const cad = (n) => `$${Number(n || 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CAD`;
  const firstPic = (p) => {
    const pic = (p.pics || [])[0];
    return pic ? pic.thumb || pic.src : '';
  };
  function productRow(p) {
    const src = firstPic(p);
    const img = /^https:\/\//.test(src)
      ? `<img class="admin-thumb fade-in" src="${esc(src)}" alt="" width="48" height="48" loading="lazy">` : '';
    const stock = p.stock == null ? '' : ` · ${p.stock} in stock`;
    // The admin's own row (the tester list's .admin-tester), with the product's first photo
    const top = `${img}<span class="admin-tester-name">${esc(p.title)}</span><span class="admin-tag">${esc(STATUS[p.status] || p.status)}</span>`;
    return `<div class="admin-tester"><div class="admin-tester-top">${top}</div>` +
      `<div class="admin-row"><span class="admin-from">${esc(cad(p.price))}${stock}</span></div></div>`;
  }
  /** Pictures fade in once loaded, never pop in (core.css img.fade-in) */
  function fadeIn(box) {
    box.querySelectorAll('img.fade-in').forEach((img) => {
      const show = () => img.classList.add('is-loaded');
      if (img.complete && img.naturalWidth) show();
      else img.addEventListener('load', show, { once: true });
    });
  }
  async function products(storeId, btn) {
    const box = document.querySelector(`[data-products="${CSS.escape(storeId)}"]`);
    if (!box) return;
    const open = box.hidden;
    box.hidden = !open;
    btn.textContent = open ? btn.textContent.replace(/^See/, 'Hide') : btn.textContent.replace(/^Hide/, 'See');
    if (!open) return;
    box.innerHTML = '<p class="admin-empty">Loading products…</p>';
    try {
      const r = await call('GET', `/${encodeURIComponent(storeId)}/products`);
      const list = r.products.filter((p) => !p.testOnly);
      const live = r.liveVersion ? `published version ${esc(String(r.liveVersion))}` : 'not published yet';
      const count = `${list.length} product${list.length === 1 ? '' : 's'}, ${live}. Only the seller changes them.`;
      box.innerHTML = list.length
        ? `<p class="admin-empty">${count}</p><div class="admin-testers">${list.map(productRow).join('')}</div>`
        : `<p class="admin-empty">No products yet (${live}).</p>`;
      fadeIn(box);
    } catch (e) {
      box.innerHTML = `<p class="admin-empty">Could not load products: ${esc(e.message)}</p>`;
    }
  }

  // ---- 5. Giving, changing and ending a free plan ----
  const grantPlans = () => data.plans.filter((p) => p.id !== 'starter');
  function checkedPlan() {
    const el = document.querySelector('#grantPlans input:checked');
    return el ? el.value : '';
  }
  /** The line under the form: what the store gets, until when, the reminder, and that nothing is charged */
  function grantLine() {
    const ends = $('grantEnds').value;
    if (!ends) return 'Pick the last free day.';
    const remind = dayText(addDays(ends, -data.grantDefaults.remindDays));
    return `${planName(checkedPlan())} free through ${dayText(ends)}. The store email gets a reminder on ${remind}. ` +
      'Then the store is back on its own plan. Nothing is charged.';
  }
  function fillGrant(b) {
    const g = b.grant;
    const chip = (p) => `<label class="admin-chip"><input type="radio" name="gplan" value="${esc(p.id)}"` +
      `${(g ? g.plan : 'pro') === p.id ? ' checked' : ''}><span>${esc(p.name)}</span></label>`;
    $('grantPlans').innerHTML = grantPlans().map(chip).join('');
    $('grantTitle').textContent = `${g ? 'Change the free plan for' : 'Give a free plan to'} ${b.name}`;
    $('grantOk').textContent = g ? 'Save' : 'Give';
    $('grantEnds').min = addDays(today(), 1);
    $('grantEnds').max = addDays(today(), data.grantDefaults.maxDays);
    $('grantLength').value = g ? '' : String(data.grantDefaults.months);
    $('grantEnds').value = g ? g.endsOn : addMonths(today(), data.grantDefaults.months);
    $('grantNote').value = g ? g.note : '';
    $('grantLine').textContent = grantLine();
  }
  /** Opens the form for one business; resolves with the grant to send, or null on Cancel */
  function askGrant(b) {
    fillGrant(b);
    const d = $('grant');
    d.showModal();
    return new Promise((done) =>
      d.addEventListener('close', () => {
        const ok = d.returnValue === 'yes' && $('grantEnds').value;
        done(ok ? { plan: checkedPlan(), endsOn: $('grantEnds').value, note: $('grantNote').value.trim() } : null);
      }, { once: true }));
  }
  $('grantLength').addEventListener('change', () => {
    const months = Number($('grantLength').value);
    if (months) $('grantEnds').value = addMonths(today(), months);
    $('grantLine').textContent = grantLine();
  });
  $('grantEnds').addEventListener('input', () => {
    $('grantLength').value = '';
    $('grantLine').textContent = grantLine();
  });
  $('grantPlans').addEventListener('change', () => {
    $('grantLine').textContent = grantLine();
  });

  async function give(b) {
    const body = await askGrant(b);
    if (!body) return;
    try {
      await call('POST', `/${b.id}/grant`, body);
      status(`${b.name} has ${planName(body.plan)} free through ${dayText(body.endsOn)}.`, 'good');
      await load();
    } catch (e) {
      status(`Not saved: ${e.message}`, 'bad');
    }
  }
  async function end(b) {
    const words = `${b.name} goes back to its own plan (${planName(b.plan)}) now. Nothing is charged.`;
    if (!(await confirmChange('End the free plan now?', words, 'End it'))) return;
    try {
      await call('POST', `/${b.id}/grant/end`, {});
      status(`${b.name}'s free plan has ended.`, 'good');
      await load();
    } catch (e) {
      status(`Not ended: ${e.message}`, 'bad');
    }
  }

  $('list').addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'products') return products(btn.dataset.store, btn);
    const b = data.businesses.find((x) => x.id === btn.dataset.id);
    if (b && btn.dataset.act === 'grant') give(b);
    if (b && btn.dataset.act === 'end') end(b);
  });
  $('views').addEventListener('change', (ev) => {
    show = ev.target.value;
    load();
  });

  load();
})();
