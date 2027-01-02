// admin.ofidcrypt.com/concierge: reads and decides Concierge requests (admin/concierge.html says what the page is for).
// Server side: functions/admin/api/concierge, then OFiDCrypt Commerce's /v1/concierge/staff routes, which check the role.
// A customer's words are always written as text (textContent), never as HTML. Photos come as pictures and are shown from
// blob: addresses, so nothing of the customer's is put into the page as markup.
(function () {
  'use strict';
  const { $, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/concierge', 'X-Concierge-Panel');
  const LABELS = { submitted: 'Waiting for review', needs_info: 'Question asked', declined: 'Declined', offered: 'Offer sent', accepted: 'Offer accepted',
    booked: 'Hand-over booked', received: 'With us', listed: 'Listed', sold_pending: 'Being bought', sold: 'Sold', paid_out: 'Paid out', returned: 'Returned', withdrawn: 'Withdrawn by the customer' };
  const DECIDABLE = ['submitted', 'needs_info'];
  const money = n => (n == null ? 'not given' : `$${Number(n).toLocaleString('en-CA', { maximumFractionDigits: 2 })}`);
  let show = 'waiting', reasons = [];
  const pictures = new Map();   // photo id -> blob: address, kept while the page is open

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

  // ---------- photos ----------
  async function picture(rid, pid) {
    if (pictures.has(pid)) return pictures.get(pid);
    const res = await fetch(`/admin/api/concierge/${rid}/photos/${pid}`, { credentials: 'same-origin' });
    if (!res.ok || !/^image\//.test(res.headers.get('Content-Type') || '')) return '';
    const url = URL.createObjectURL(await res.blob());
    pictures.set(pid, url);
    return url;
  }
  function photos(r) {
    if (!r.photos.length) return el('p', { class: 'admin-sub', text: 'No photos.' });
    return el('div', { class: 'cq-photos' }, r.photos.map((p) => {
      const img = el('img', { alt: `Photo ${p.position} of ${r.title}` });
      picture(r.id, p.id).then((u) => { if (u) img.src = u; });
      const open = () => {
        const d = $('photo');
        d.querySelector('img').src = img.src;
        d.querySelector('img').alt = img.alt;
        d.showModal();
      };
      return el('button', { type: 'button', 'aria-label': `Open photo ${p.position}`, onclick: open }, [img]);
    }));
  }

  // ---------- one request ----------
  async function card(summary) {
    const r = await call('GET', `/${summary.id}`);
    const top = el('div', { class: 'cq-top' }, [
      el('h2', { class: 'cq-title', text: r.title }),
      el('span', {}, [r.isTest ? el('span', { class: 'admin-tag', text: 'Test' }) : null, ' ', el('span', { class: 'admin-tag', text: LABELS[r.status] || r.status })]),
    ]);
    const who = el('p', { class: 'admin-sub', text: `From ${r.customer} · sent ${ago(r.submittedAt)}${r.reviewedBy ? ` · last decided by ${r.reviewedBy}` : ''}` });
    const facts = el('p', { class: 'cq-facts' }, [
      el('span', { text: r.kind === 'set' ? `A set of ${r.setCount}` : 'One item' }), el('span', { text: r.category }), el('span', { text: r.condition }),
      el('span', { text: `Hopes for ${money(r.hopedCad)}` }), el('span', { text: r.town }), el('span', { text: r.handover === 'pickup' ? 'Wants a pick-up' : 'Will drop it off' }),
      r.offerCad != null ? el('span', { text: `Offer: list at ${money(r.offerCad)}` }) : null, r.declineReason ? el('span', { text: `Declined: ${r.declineReason}` }) : null,
    ]);
    const kids = [top, who, facts, photos(r)];
    if (r.description) kids.push(el('p', { class: 'cq-text', text: r.description }));
    for (const m of r.messages) kids.push(el('div', { class: 'cq-msg' }, [el('small', { text: `${m.author === 'staff' ? `Us (${m.staff_hint || 'team'})` : 'Customer'} · ${ago(m.at)}` }), m.body]));
    if (DECIDABLE.includes(r.status)) kids.push(decide(r));
    kids.push(testSwitch(r));
    return el('article', { class: 'admin-card cq-item' }, kids);
  }

  // ---------- decisions ----------
  async function act(r, what, body, title, words, okLabel) {
    if (!(await confirmChange(title, words, okLabel))) return;
    try { await call('POST', `/${r.id}/${what}`, body); status(`${okLabel}: ${r.title}.`, 'good'); load(); } catch (err) { status(err.message, 'bad'); }
  }
  function decide(r) {
    const question = el('textarea', { class: 'admin-input', maxlength: '1000', 'aria-label': 'Question for the customer', placeholder: 'Could you add a photo of the soles?' });
    const price = el('input', { class: 'admin-input', type: 'number', min: '10', step: '1', value: r.hopedCad == null ? '' : String(r.hopedCad), 'aria-label': 'Listing price in CAD' });
    const offerNote = el('input', { class: 'admin-input', maxlength: '1000', 'aria-label': 'Note with the offer', placeholder: 'Optional: how we would list it' });
    const reason = el('select', { class: 'admin-input', 'aria-label': 'Reason' }, [el('option', { value: '', text: 'Choose a reason' })].concat(reasons.map((x) => el('option', { value: x, text: x }))));
    const declineNote = el('input', { class: 'admin-input', maxlength: '1000', 'aria-label': 'Note with the decline', placeholder: 'Optional: a kind note the customer sees' });
    return el('div', { class: 'cq-decide' }, [
      el('fieldset', {}, [el('legend', { text: 'Ask a question' }), question, el('div', { class: 'cq-btns' }, [
        el('button', { class: 'btn', type: 'button', text: 'Ask', onclick: () => act(r, 'ask', { message: question.value }, 'Ask the customer this?', `"${question.value.trim()}" goes to the customer, and the request waits for their answer.`, 'Asked') }),
      ])]),
      el('fieldset', {}, [el('legend', { text: 'Send the offer' }), el('label', { class: 'admin-field' }, ['Listing price (CAD)', price]), offerNote, el('div', { class: 'cq-btns' }, [
        el('button', { class: 'btn btn-primary', type: 'button', text: 'Send the offer', onclick: () => act(r, 'offer', { listCad: price.value, note: offerNote.value }, 'Send this offer?', `The customer sees a listing price of ${money(price.value)} and decides whether to accept it. Nothing is booked or listed yet.`, 'Offer sent') }),
      ])]),
      el('fieldset', {}, [el('legend', { text: 'Decline' }), reason, declineNote, el('div', { class: 'cq-btns' }, [
        el('button', { class: 'btn', type: 'button', text: 'Decline', onclick: () => act(r, 'decline', { reason: reason.value, note: declineNote.value }, 'Decline this request?', `The customer sees: "${reason.value || 'no reason chosen'}"${declineNote.value.trim() ? ` and your note` : ''}. This closes the request.`, 'Declined') }),
      ])]),
    ]);
  }
  function testSwitch(r) {
    return el('div', { class: 'cq-btns' }, [el('button', { class: 'btn', type: 'button', text: r.isTest ? 'Not a test' : 'Mark as a test',
      onclick: () => act(r, 'test', { isTest: !r.isTest }, r.isTest ? 'Count this as a real request?' : 'Mark this as a practice run?',
        r.isTest ? 'It counts as a real request again, and its own customer can no longer decide it.' : 'A test never counts as a real sale, and it can be decided by anyone on the team, the customer included.', r.isTest ? 'No longer a test' : 'Marked as a test') })]);
  }

  // ---------- the list ----------
  async function load() {
    const list = $('list');
    try {
      if (!reasons.length) reasons = (await call('GET', '/options')).declineReasons || [];
      const r = await call('GET', `?show=${encodeURIComponent(show)}`);
      if (!$('status').classList.contains('good')) status(`${r.requests.length} ${show === 'waiting' ? 'waiting for review' : 'shown'}`);
      if (!r.requests.length) return list.replaceChildren(el('p', { class: 'admin-empty', text: show === 'waiting' ? 'No requests waiting.' : 'Nothing here yet.' }));
      list.replaceChildren(...(await Promise.all(r.requests.map(card))));
    } catch (err) { status(err.message, 'bad'); list.replaceChildren(); }
  }

  for (const r of document.querySelectorAll('input[name="show"]')) r.addEventListener('change', () => { show = r.value; status(''); load(); });
  load();
})();
