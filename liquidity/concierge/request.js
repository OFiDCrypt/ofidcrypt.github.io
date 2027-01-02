/* ================================================================
   liquidity/concierge/request.js
   The Concierge request page (pages/concierge-request.html): a customer signs in with the same account as Giddy's and
   Commerce (liquidity/account/sign-in.js), writes a request for one item or a set, adds up to 8 photos (shrunk here to
   about 1600 px before sending), sends it for review, and follows it: status, the reviewer's questions, withdraw.
   The server is OFiDCrypt Commerce (GIDDYS_SERVERS.commerce, routes /v1/concierge/...). It checks everything again;
   this page only makes the steps easy.
   Sign-in: the account session stays in this tab only (sessionStorage), so closing the tab signs out.
   ================================================================ */
(function (root) {
  'use strict';
  var mount = document.getElementById('concierge-request');
  if (!mount || !root.LiquiditySignIn) return;
  var signIn = root.LiquiditySignIn;
  var base = String((root.GIDDYS_SERVERS && root.GIDDYS_SERVERS.commerce) || '').replace(/\/+$/, '');
  var KEY = 'ofid.concierge.session';
  var PHOTO_EDGE = 1600, PHOTO_QUALITY = 0.85;

  var STATUS = {   // what each status means to the customer, and whose move it is
    draft: ['Not sent yet', 'you'], submitted: ['Waiting for review', 'wait'], needs_info: ['We have a question', 'you'],
    declined: ['Not taken', 'done'], offered: ['Offer ready', 'you'], accepted: ['Offer accepted', 'wait'],
    booked: ['Hand-over booked', 'wait'], received: ['With us', 'wait'], listed: ['Listed for sale', 'wait'],
    sold_pending: ['Being bought', 'wait'], sold: ['Sold', 'wait'], paid_out: ['Paid to you', 'done'],
    returned: ['Returned to you', 'done'], withdrawn: ['Withdrawn', 'done'],
  };
  var state = { view: 'loading', email: '', access: null, options: null, list: [], current: null, say: null, busy: false };
  var thumbs = {};   // photo id -> a blob: address of the picture already fetched, so redrawing the page doesn't fetch it again

  // ====================== SMALL HELPERS ======================
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'on') Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    [].concat(kids || []).forEach(function (kid) { if (kid != null && kid !== false) el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid); });
    return el;
  }
  var tab = {
    get: function () { try { return JSON.parse(root.sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set: function (v) { try { if (v) root.sessionStorage.setItem(KEY, JSON.stringify(v)); else root.sessionStorage.removeItem(KEY); } catch (e) { /* private mode: memory only */ } },
  };
  var money = function (n) { return n == null ? 'Not given' : '$' + Number(n).toLocaleString('en-CA', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
  var when = function (iso) { return new Date(iso).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
  function say(text, tone) { state.say = text ? { text: text, tone: tone || '' } : null; }

  // ====================== THE SERVER ======================
  function keepSession(s) { state.access = s.accessToken; tab.set({ refreshToken: s.refreshToken }); }
  function freshAccess() {
    var kept = tab.get();
    if (!kept || !kept.refreshToken) return Promise.resolve(null);
    return signIn.refresh(kept.refreshToken).then(function (s) { keepSession(s); return s.accessToken; }, function () { tab.set(null); return null; });
  }
  function call(method, path, body, retried) {
    if (!base) return Promise.reject({ message: 'Concierge requests are not set up on this site yet.' });
    var go = state.access ? Promise.resolve(state.access) : freshAccess();
    return go.then(function (token) {
      var headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      return root.fetch(base + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
        .catch(function () { throw { status: 0, message: 'No connection. Try again when you are online.' }; })
        .then(function (res) {
          if (res.status === 401 && !retried && tab.get()) { state.access = null; return call(method, path, body, true); }
          if ((res.headers.get('content-type') || '').indexOf('image/') === 0) return res.blob();
          return res.json().catch(function () { return {}; }).then(function (json) {
            if (res.ok) return json;
            var e = json.error || {};
            throw { status: res.status, code: e.code, message: e.message || 'Try again in a moment.' };
          });
        });
    });
  }
  function fail(e) {
    if (e && e.status === 401) { state.access = null; tab.set(null); state.view = 'email'; say('Sign in again to carry on.'); }
    else say((e && e.message) || 'Something went wrong. Try again.', 'bad');
    state.busy = false; draw();
  }

  // ====================== STEPS ======================
  function start() {
    call('GET', '/v1/concierge/options').then(function (o) {
      state.options = o;
      return tab.get() ? showList() : (state.view = 'email', draw());
    }).catch(fail);
  }
  function showList() {
    state.busy = true; draw();
    return call('GET', '/v1/concierge/me/requests').then(function (r) {
      state.list = r.requests || []; state.view = state.list.length ? 'list' : 'form'; state.current = null; state.busy = false; draw();
    }).catch(fail);
  }
  function open(id) {
    state.busy = true; draw();
    return call('GET', '/v1/concierge/requests/' + id).then(function (r) {
      state.current = r; state.view = r.status === 'draft' || r.status === 'needs_info' ? 'photos' : 'detail'; state.busy = false; draw();
      loadPhotos(r);
    }).catch(fail);
  }
  function sendCode(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('That does not look like an email address.', 'bad'); return draw(); }
    state.email = email; state.busy = true; draw();
    signIn.emailStart(email).then(function () { state.view = 'code'; state.busy = false; say('We sent a 6-digit code to ' + email + '.'); draw(); }).catch(fail);
  }
  function verify(code) {
    state.busy = true; draw();
    signIn.emailVerify(state.email, code).then(function (s) { keepSession(s); say(null); return showList(); }).catch(fail);
  }
  function signOut() {
    var token = state.access; state.access = null; tab.set(null); state.list = []; state.current = null; state.view = 'email';
    Object.keys(thumbs).forEach(function (k) { URL.revokeObjectURL(thumbs[k]); delete thumbs[k]; });
    if (token) signIn.signOut(token).catch(function () {});
    say('Signed out.'); draw();
  }
  function fields(form) {
    var g = function (n) { var el = form.elements[n]; return el ? el.value : undefined; };   // radios come as one list whose value is the checked one
    return { title: g('title'), kind: g('kind'), setCount: g('setCount'), category: g('category'), condition: g('condition'),
      description: g('description'), hopedCad: g('hopedCad'), town: g('town'), handover: g('handover') };
  }
  function save(form) {
    var editing = state.current && state.current.id;
    state.busy = true; draw();
    call(editing ? 'PUT' : 'POST', '/v1/concierge/requests' + (editing ? '/' + state.current.id : ''), fields(form))
      .then(function (r) { say(editing ? 'Saved.' : 'Saved. Now add photos.'); return open(r.id); }).catch(fail);
  }

  // ---------- photos: shrunk here, then sent one at a time ----------
  function shrink(file) {
    return new Promise(function (ok, no) {
      if (!/^image\//.test(file.type)) return no({ message: file.name + ' is not a picture.' });
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, PHOTO_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', PHOTO_QUALITY).split(',')[1]);   // a fresh JPEG: nothing from the original file but the picture
      };
      img.onerror = function () { URL.revokeObjectURL(url); no({ message: 'One picture could not be opened. Try a JPEG or PNG.' }); };
      img.src = url;
    });
  }
  function addPhotos(files) {
    var r = state.current, room = state.options.limits.photos - r.photos.length;
    var list = [].slice.call(files, 0, Math.max(0, room));
    if (!list.length) { say('A request can have ' + state.options.limits.photos + ' photos.', 'bad'); return draw(); }
    state.busy = true; draw();
    list.reduce(function (p, file, i) {
      return p.then(function () {
        say('Adding photo ' + (i + 1) + ' of ' + list.length + '…'); draw();
        return shrink(file).then(function (data) { return call('POST', '/v1/concierge/requests/' + r.id + '/photos', { type: 'image/jpeg', data: data }); });
      });
    }, Promise.resolve()).then(function () { say(list.length === 1 ? 'Photo added.' : list.length + ' photos added.'); return open(r.id); }).catch(fail);
  }
  function removePhoto(pid) {
    state.busy = true; draw();
    call('DELETE', '/v1/concierge/requests/' + state.current.id + '/photos/' + pid).then(function () { say('Photo removed.'); return open(state.current.id); }).catch(fail);
  }
  function loadPhotos(r) {
    (r.photos || []).filter(function (p) { return !thumbs[p.id]; }).forEach(function (p) {
      call('GET', '/v1/concierge/requests/' + r.id + '/photos/' + p.id).then(function (blob) {
        if (!(blob instanceof Blob)) return;
        thumbs[p.id] = URL.createObjectURL(blob);
        var img = mount.querySelector('[data-photo="' + p.id + '"]');
        if (img) img.src = thumbs[p.id];
      }).catch(function () {});
    });
  }
  function act(path, body, done) {
    state.busy = true; draw();
    call('POST', '/v1/concierge/requests/' + state.current.id + path, body).then(function () { say(done); return open(state.current.id); }).catch(fail);
  }

  // ====================== DRAWING ======================
  function sayBox() { return state.say ? h('p', { class: 'cq-say', 'data-tone': state.say.tone, role: 'status', text: state.say.text }) : null; }
  function statusTag(s) { var m = STATUS[s] || [s, 'wait']; return h('span', { class: 'cq-status', 'data-tone': m[1], text: m[0] }); }
  function field(label, input, hint) { return h('label', { class: 'cq-field' }, [h('span', { text: label }), input, hint ? h('small', { text: hint }) : null]); }
  function choice(legend, name, pairs, value) {
    return h('fieldset', { class: 'cq-choice' }, [h('legend', { text: legend })].concat(pairs.map(function (p) {
      return h('label', {}, [h('input', { type: 'radio', name: name, value: p[0], checked: value === p[0], required: true }), p[1]]);
    })));
  }
  function select(name, list, value, placeholder) {
    return h('select', { name: name, required: true }, [h('option', { value: '', text: placeholder, disabled: true, selected: !value })].concat(list.map(function (o) {
      return h('option', { value: o, text: o, selected: o === value });
    })));
  }

  function viewEmail() {
    return h('form', { class: 'card', on: { submit: function (e) { e.preventDefault(); sendCode(e.target.email.value.trim()); } } }, [
      h('h2', { text: 'Sign in to send a request' }),
      h('p', { class: 'muted', text: 'Use the same account as Giddy\'s and OFiDCrypt Commerce. We email you a code; no password.' }),
      field('Email', h('input', { type: 'email', name: 'email', autocomplete: 'email', required: true, value: state.email })),
      h('div', { class: 'row' }, [h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: 'Email me a code' })]),
    ]);
  }
  function viewCode() {
    return h('form', { class: 'card', on: { submit: function (e) { e.preventDefault(); verify(e.target.code.value); } } }, [
      h('h2', { text: 'Enter your code' }),
      field('6-digit code', h('input', { type: 'text', name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', required: true })),
      h('div', { class: 'row' }, [
        h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: 'Sign in' }),
        h('button', { class: 'btn', type: 'button', text: 'Use another email', on: { click: function () { state.view = 'email'; say(null); draw(); } } }),
      ]),
    ]);
  }
  function viewList() {
    return h('div', { class: 'card' }, [
      h('div', { class: 'row', style: 'justify-content: space-between' }, [h('h2', { text: 'Your requests' }),
        h('button', { class: 'btn btn-primary', type: 'button', text: 'New request', on: { click: function () { state.current = null; state.view = 'form'; say(null); draw(); } } })]),
      h('div', { class: 'cq-list' }, state.list.map(function (r) {
        return h('button', { class: 'cq-item', type: 'button', on: { click: function () { say(null); open(r.id); } } }, [
          h('span', {}, [h('strong', { text: r.title }), h('span', { class: 'muted', text: (r.kind === 'set' ? 'A set of ' + r.setCount : 'One item') + ' · ' + r.photoCount + ' photo' + (r.photoCount === 1 ? '' : 's') })]),
          statusTag(r.status),
        ]);
      })),
      h('div', { class: 'row' }, [h('button', { class: 'btn', type: 'button', text: 'Sign out', on: { click: signOut } })]),
    ]);
  }
  function viewForm() {
    var r = state.current || {}, o = state.options;
    var setBox = field('How many pieces?', h('input', { type: 'number', name: 'setCount', min: '2', max: '500', value: r.setCount || '' }));
    setBox.hidden = r.kind !== 'set';
    var form = h('form', { class: 'card', on: {
      submit: function (e) { e.preventDefault(); save(e.target); },
      change: function (e) { if (e.target.name === 'kind') setBox.hidden = e.target.value !== 'set'; },
    } }, [
      h('h2', { text: r.id ? 'Change your request' : 'What would you like us to sell?' }),
      field('What is it?', h('input', { type: 'text', name: 'title', maxlength: String(o.limits.title), required: true, value: r.title || '', placeholder: 'Kids winter boots and snow pants' })),
      choice('One item or a set?', 'kind', [['item', 'One item'], ['set', 'A set that goes together']], r.kind),
      setBox,
      h('div', { class: 'cq-two' }, [field('Category', select('category', o.categories, r.category, 'Choose one')), field('Condition', select('condition', o.conditions, r.condition, 'Choose one'))]),
      field('Tell us about it', h('textarea', { name: 'description', maxlength: String(o.limits.description), text: r.description || '', placeholder: 'Sizes, brand, anything missing or marked' }), 'Optional, but it helps the review.'),
      h('div', { class: 'cq-two' }, [
        field('Price you hope for (CAD)', h('input', { type: 'number', name: 'hopedCad', min: '10', step: '1', value: r.hopedCad == null ? '' : r.hopedCad }), 'Optional. We set the listing price with you.'),
        field('Town or postal code', h('input', { type: 'text', name: 'town', maxlength: String(o.limits.town), required: true, value: r.town || '', autocomplete: 'address-level2' }), 'No street address yet. We only ask for it once a pick-up time is booked.'),
      ]),
      choice('How would you hand it over?', 'handover', [['pickup', 'We pick it up'], ['dropoff', 'You drop it off']], r.handover),
      h('details', {}, [h('summary', { text: 'What Concierge won\'t take' }), h('ul', { class: 'cq-wont' }, o.wontTake.map(function (w) { return h('li', { text: w }); }))]),
      h('div', { class: 'row' }, [
        h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: r.id ? 'Save changes' : 'Save and add photos' }),
        state.list.length || r.id ? h('button', { class: 'btn', type: 'button', text: 'Back', on: { click: function () { say(null); r.id ? open(r.id) : (state.view = 'list', draw()); } } }) : null,
      ]),
    ]);
    return form;
  }
  function photoGrid(r, editable) {
    return h('div', { class: 'cq-photos' }, r.photos.map(function (p) {
      return h('div', { class: 'cq-photo' }, [h('img', { 'data-photo': p.id, src: thumbs[p.id], alt: 'Photo ' + p.position }),
        editable ? h('button', { type: 'button', text: 'Remove', 'aria-label': 'Remove photo ' + p.position, on: { click: function () { removePhoto(p.id); } } }) : null]);
    }).concat(editable && r.photos.length < state.options.limits.photos ? [
      h('label', { class: 'cq-add' }, ['Add photos', h('input', { type: 'file', accept: 'image/*', multiple: true, on: { change: function (e) { addPhotos(e.target.files); } } })]),
    ] : []));
  }
  function facts(r) {
    var rows = [['What', r.title], ['Kind', r.kind === 'set' ? 'A set of ' + r.setCount : 'One item'], ['Category', r.category], ['Condition', r.condition],
      ['Hoped for', money(r.hopedCad)], ['Town', r.town], ['Hand-over', r.handover === 'pickup' ? 'We pick it up' : 'You drop it off']];
    return h('dl', { class: 'cq-facts' }, rows.map(function (x) { return h('div', {}, [h('dt', { text: x[0] }), h('dd', { text: x[1] })]); }));
  }
  function messages(r) {
    if (!r.messages.length) return null;
    return h('div', { class: 'cq-msgs' }, r.messages.map(function (m) {
      return h('div', { class: 'cq-msg', 'data-from': m.author }, [h('small', { text: (m.author === 'staff' ? 'OFiDCrypt Concierge' : 'You') + ' · ' + when(m.at) }), m.body]);
    }));
  }
  function viewPhotos() {   // a draft, or a request the reviewer asked about: photos can change
    var r = state.current, draft = r.status === 'draft';
    return h('div', { class: 'card' }, [
      h('div', { class: 'row', style: 'justify-content: space-between' }, [h('h2', { text: r.title }), statusTag(r.status)]),
      draft ? h('p', { class: 'muted', text: 'Add clear photos of every side, and of any marks. Up to ' + state.options.limits.photos + '.' }) : null,
      photoGrid(r, true),
      messages(r),
      r.status === 'needs_info' ? replyBox(r, 'Answer the question') : null,
      facts(r),
      h('div', { class: 'row' }, [
        draft ? h('button', { class: 'btn btn-primary', type: 'button', disabled: state.busy || !r.photos.length, text: 'Send for review',
          on: { click: function () { act('/submit', undefined, 'Sent. We\'ll reply here and by email.'); } } }) : null,
        h('button', { class: 'btn', type: 'button', text: 'Change details', on: { click: function () { say(null); state.view = 'form'; draw(); } } }),
        withdrawButton(r),
        h('button', { class: 'btn', type: 'button', text: 'All requests', on: { click: function () { say(null); showList(); } } }),
      ]),
    ]);
  }
  function replyBox(r, label) {
    return h('form', { class: 'cq-field', on: { submit: function (e) { e.preventDefault(); act('/messages', { body: e.target.body.value }, 'Sent.'); } } }, [
      h('span', { text: label }), h('textarea', { name: 'body', maxlength: String(state.options.limits.message), required: true }),
      h('div', { class: 'row' }, [h('button', { class: 'btn btn-primary', type: 'submit', disabled: state.busy, text: 'Send' })]),
    ]);
  }
  function withdrawButton(r) {
    if (['draft', 'submitted', 'needs_info', 'offered', 'accepted', 'booked'].indexOf(r.status) < 0) return null;
    return h('button', { class: 'btn', type: 'button', text: 'Withdraw', on: { click: function () {
      if (root.confirm('Withdraw "' + r.title + '"? We won\'t review or sell it.')) act('/withdraw', undefined, 'Withdrawn.');
    } } });
  }
  function decision(r) {   // what the reviewer decided, in plain words
    if (r.status === 'offered') return h('div', { class: 'cq-say' }, [h('strong', { text: 'Our offer: we\'d list it at ' + money(r.offerCad) + '.' }),
      r.offerNote ? h('p', { text: r.offerNote }) : null,
      h('p', { class: 'muted', text: 'Accepting the offer and booking a hand-over time open here soon. Message us below with any questions.' })]);
    if (r.status === 'declined') return h('div', { class: 'cq-say' }, [h('strong', { text: 'We can\'t take this one.' }), h('p', { text: r.declineReason || '' })]);
    return null;
  }
  function viewDetail() {
    var r = state.current, open_ = ['declined', 'paid_out', 'returned', 'withdrawn'].indexOf(r.status) < 0;
    return h('div', { class: 'card' }, [
      h('div', { class: 'row', style: 'justify-content: space-between' }, [h('h2', { text: r.title }), statusTag(r.status)]),
      decision(r),
      photoGrid(r, false),
      facts(r),
      messages(r),
      open_ ? replyBox(r, 'Message us about this request') : null,
      h('div', { class: 'row' }, [withdrawButton(r), h('button', { class: 'btn', type: 'button', text: 'All requests', on: { click: function () { say(null); showList(); } } })]),
    ]);
  }

  function draw() {
    var views = { email: viewEmail, code: viewCode, list: viewList, form: viewForm, photos: viewPhotos, detail: viewDetail };
    var body = state.view === 'loading' ? h('p', { class: 'muted', text: 'Loading…' }) : views[state.view]();
    mount.replaceChildren(h('div', { class: 'cq', 'aria-busy': state.busy ? 'true' : 'false' }, [sayBox(), body]));
  }

  draw();
  start();
})(window);

/* ================================================================
   End of liquidity/concierge/request.js
   ================================================================ */
