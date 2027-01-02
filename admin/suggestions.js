// admin.giddys.ca/suggestions: reads and decides blog post ideas (admin/suggestions.html says what the page is for).
// Server side: functions/admin/api/suggestions (reviewer list, draft saving) and the points engine's /v1/panel/suggestions.
// A reader's words are always written as text (textContent), never as HTML.
(function () {
  'use strict';
  const { $, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/suggestions', 'X-Suggestions-Panel');
  const LABELS = { pending: 'Waiting', approved: 'Made into a draft', rejected: 'Said no', withdrawn: 'Taken back by the reader' };
  let show = 'pending';

  const el = (tag, attrs = {}, kids = []) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(
        k,
        v === true ? '' : v,
      );
    }
    for (const c of kids) if (c) n.append(c);
    return n;
  };
  const slugOf = (t) => String(t || '').toLowerCase().normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/, '');

  function card(s) {
    const top = el('div', { class: 'sg-top' }, [
      el('h2', { class: 'sg-title', text: s.title }),
      el('span', { class: 'admin-tag', text: LABELS[s.status] || s.status }),
    ]);
    const who = el('p', { class: 'admin-sub', text: `From ${s.author || 'a player'} (account ending ${s.ending}) · sent ${ago(s.createdAt)}${s.brand ? ` · for ${s.brand === 'giddys' ? "Giddy's" : 'OFiDCrypt'}` : ''}${s.reviewedBy ? ` · decided by ${s.reviewedBy}` : ''}` });
    const kids = [top, who, el('p', { class: 'sg-text', text: s.text })];
    if (s.link) kids.push(el('p', { class: 'sg-link', text: `Link they sent (not checked): ${s.link}` }));
    if (s.status === 'approved' && s.draftSlug) kids.push(el('p', { class: 'admin-sub' }, ['Draft: ', el('a', { href: '/blog', text: s.draftSlug }), ' (open it in the blog editor)']));
    if (s.status === 'rejected' && s.note) kids.push(el('p', { class: 'admin-sub', text: `Note the reader sees: ${s.note}` }));
    if (s.status === 'pending') kids.push(decideForm(s));
    return el('article', { class: 'admin-card sg-item' }, kids);
  }

  function decideForm(s) {
    const title = el('input', { class: 'admin-input', value: s.title, maxlength: '120', 'aria-label': 'Draft title' });
    const slug = el('input', { class: 'admin-input', value: slugOf(s.title), maxlength: '80', 'aria-label': 'Draft address', spellcheck: 'false' });
    title.addEventListener('input', () => { if (!slug.dataset.touched) slug.value = slugOf(title.value); });
    slug.addEventListener('input', () => { slug.dataset.touched = '1'; });
    const text = el('textarea', { class: 'admin-input admin-textarea', 'aria-label': 'Draft text' }); text.value = s.text;
    const brand = el('select', { class: 'admin-input', 'aria-label': 'Which side of the blog' }, [
      el('option', { value: '', text: 'OFiDCrypt (default)' }), el('option', { value: 'giddys', text: "Giddy's" }), el('option', { value: 'ofidcrypt', text: 'OFiDCrypt' }),
    ]);
    brand.value = s.brand || '';
    const note = el('input', { class: 'admin-input', maxlength: '500', placeholder: 'Optional: a short note the reader sees if you say no', 'aria-label': 'Note for the reader' });
    const approve = el('button', { class: 'btn btn-primary', type: 'button', text: 'Make a draft' });
    const reject = el('button', { class: 'btn', type: 'button', text: 'Say no' });
    const both = [approve, reject];
    approve.onclick = async () => {
      if (!(await confirmChange('Make a draft from this idea?', `It is saved as a draft for blog.ofidcrypt.com/${slug.value} that waits in the blog editor's Waiting list for your approval, and the reader sees that it was picked.`, 'Make a draft'))) return;
      both.forEach((b) => { b.disabled = true; });
      try {
        const r = await call('POST', `/${encodeURIComponent(s.id)}/approve`, { title: title.value, text: text.value, slug: slug.value, brand: brand.value });
        status(`Draft saved: ${r.draft.slug}. It waits in the blog editor for your approval.`, 'good');
        load();
      } catch (err) { status(err.message, 'bad'); both.forEach((b) => { b.disabled = false; }); }
    };
    reject.onclick = async () => {
      if (!(await confirmChange('Say no to this idea?', note.value.trim() ? `The reader sees your note: "${note.value.trim()}"` : 'The reader sees "Not this time", with no note.', 'Say no'))) return;
      both.forEach((b) => { b.disabled = true; });
      try {
        await call('POST', `/${encodeURIComponent(s.id)}/reject`, { note: note.value });
        status('Marked as no.', 'good');
        load();
      } catch (err) {
        status(err.message, 'bad');
        both.forEach((b) => { b.disabled = false; });
      }
    };
    return el('div', { class: 'sg-form' }, [
      el('label', { class: 'admin-field' }, ['Draft title', title]),
      el('label', { class: 'admin-field' }, ['Draft address (blog.ofidcrypt.com/…)', slug]),
      el('label', { class: 'admin-field' }, ['Draft text (the reader\u2019s words; edit freely, or finish it in the blog editor)', text]),
      el('label', { class: 'admin-field' }, ['Side of the blog', brand]),
      el('label', { class: 'admin-field' }, ['Note if you say no', note]),
      el('div', { class: 'sg-btns' }, both),
    ]);
  }

  async function load() {
    const list = $('list');
    try {
      const r = await call('GET', `?status=${encodeURIComponent(show)}`);
      const c = r.counts || {};
      if (!$('status').classList.contains('good')) status(`${c.pending || 0} waiting · ${c.approved || 0} made into drafts · ${c.rejected || 0} said no`);
      list.replaceChildren(...(r.suggestions.length ? r.suggestions.map(card) : [el('p', { class: 'admin-empty', text: show === 'pending' ? 'No ideas waiting.' : 'Nothing here yet.' })]));
    } catch (err) { status(err.message, 'bad'); list.replaceChildren(); }
  }

  for (const r of document.querySelectorAll('input[name="show"]')) r.addEventListener('change', () => { show = r.value; status(''); load(); });
  load();
})();
