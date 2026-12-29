/* The blog's Suggest a post page (blog/suggest.html, built by blog/src/render.mjs suggestPage). Madden, Dec 27: "Users signed in
   can suggest content and it will be queued for review by appointed admins".

   1. Who is this? A browser that signed in on the Leaderboard page on this same site keeps the points engine's key
      (lq:giddys-shop:account, written by liquidity/points/liquidity-panel.js) and the signed-in mark (site-board.js). That key is
      used as it is. Otherwise the visitor signs in here with an email code (liquidity/account/sign-in.js, the account service,
      the same steps as the Leaderboard page), and the points engine signs them in (POST /v1/auth/account).
   2. The idea goes to the points engine, POST /v1/suggestions (src/blogSuggestions.js there): plain text, sent as JSON, never
      shown back as HTML. The engine refuses guests, too-short or too-long text, non-https links and more than 3 a day.
   3. The visitor's own ideas are listed under the form with where each stands (GET /v1/me/suggestions).
   Reviewers see the queue at admin.giddys.ca/suggestions (admin/suggestions.js).

   Nothing here changes the Leaderboard's own sign-in: a browser holding a guest's points keeps its key, and this page's email
   sign-in then lasts only for this tab (sessionStorage), so no points move without the Leaderboard's own question. */
(function (root) {
  'use strict';
  var doc = root.document;
  var box = doc.getElementById('suggest');
  if (!box) return;
  var APP = 'giddys-shop';                          // the website's name on the points engine (same as site-board.js)
  var KEY = 'lq:' + APP + ':account';               // { playerKey, refreshToken }, the panel's own format
  var FLAG = 'lq:' + APP + ':signed-in';            // this browser signed in with an email (site-board.js)
  var TAB = 'giddys-blog-suggest:session';          // this tab's own engine session when the browser keeps a guest's key
  var engine = String((root.GIDDYS_SERVERS && root.GIDDYS_SERVERS.points) || '').replace(/\/+$/, '');
  var signIn = root.LiquiditySignIn;

  var local = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  var tab = {
    get: function () { try { return JSON.parse(root.sessionStorage.getItem(TAB) || 'null'); } catch (e) { return null; } },
    set: function (v) { try { root.sessionStorage.setItem(TAB, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
  var readJson = function (s) { try { return JSON.parse(s || 'null'); } catch (e) { return null; } };

  var state = { view: 'loading', email: '', busy: false, message: '', sent: '', mine: [], limits: null };
  var access = null;

  // ---------- the points engine ----------
  function call(method, path, body, token) {
    var headers = { 'X-App': APP, 'X-Client': 'web', 'X-Device': 'Website' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return root.fetch(engine + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (data) { return { status: res.status, body: data || {} }; }); })
      .catch(function () { return { status: 0, body: { error: { code: 'network', message: 'No connection. Try again when you are online.' } } }; });
  }
  // A saved session (this browser's, else this tab's): refresh token first, then the player key, as the panel does.
  function sessionToken() {
    if (access) return Promise.resolve(access);
    var own = local.get(FLAG) === '1' ? readJson(local.get(KEY)) : null;
    var acc = own || tab.get();
    if (!acc) return Promise.resolve(null);
    var r = acc.refreshToken ? call('POST', '/v1/auth/refresh', { refreshToken: acc.refreshToken }) : Promise.resolve({ status: 401 });
    return r.then(function (x) { return x.status === 200 || !acc.playerKey ? x : call('POST', '/v1/auth/player-key', { playerKey: acc.playerKey }); })
      .then(function (x) {
        if (x.status !== 200) return null;
        access = x.body.accessToken;
        var kept = { playerKey: acc.playerKey, refreshToken: x.body.refreshToken || acc.refreshToken };
        if (own) local.set(KEY, JSON.stringify(kept)); else tab.set(kept);
        return access;
      });
  }
  function loadMine() {
    return sessionToken().then(function (t) {
      if (!t) { state.view = 'email'; return; }
      return call('GET', '/v1/me/suggestions', undefined, t).then(function (r) {
        if (r.status !== 200) { access = null; state.view = 'email'; return; }
        state.mine = r.body.suggestions || []; state.limits = r.body.limits || null;
        state.view = r.body.canSuggest ? 'form' : 'email';
      });
    });
  }

  // ---------- sign-in (email code, then the engine) ----------
  function sendCode(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return busy(false, 'That does not look like an email address.');
    state.email = email; busy(true);
    signIn.emailStart(email)
      .then(function () { state.view = 'code'; busy(false); })
      .catch(function (e) { busy(false, e.message || 'Could not send the code. Try again in a moment.'); });
  }
  function verify(code) {
    busy(true);
    var session = null;
    signIn.emailVerify(state.email, code)
      .then(function (acct) { session = acct.accessToken; return signIn.engineToken(session); })
      .then(function (token) { return call('POST', '/v1/auth/account', { token: token }); })
      .then(function (r) {
        if (r.status !== 200) throw r.body.error || {};
        access = r.body.accessToken;
        var acc = { playerKey: r.body.playerKey, refreshToken: r.body.refreshToken };
        // This browser has no key yet: keep this one, as the Leaderboard page would. One holding a guest's points keeps its own.
        if (!local.get(KEY)) { local.set(KEY, JSON.stringify(acc)); local.set(FLAG, '1'); } else tab.set(acc);
        return loadMine();
      })
      .then(function () { state.message = ''; state.busy = false; draw(); })
      .catch(function (e) { busy(false, e && e.message ? plain(e) : 'Not signed in. Try again in a moment.'); })
      .then(function () { if (session) signIn.signOut(session).catch(function () {}); });   // only the engine's session stays
  }

  // ---------- sending an idea ----------
  function send(form) {
    var idea = { title: form.title.value, text: form.text.value, brand: form.brand.value, link: form.link.value };
    busy(true);
    sessionToken().then(function (t) { return call('POST', '/v1/suggestions', idea, t); }).then(function (r) {
      if (r.status === 201) {
        state.sent = idea.title.trim(); form.reset();
        return loadMine().then(function () { busy(false); });
      }
      if (r.status === 401 || (r.body.error && r.body.error.code === 'sign_in_needed')) { access = null; state.view = 'email'; }
      busy(false, plain(r.body.error));
    });
  }
  // The engine's messages are short lower-case phrases ("give your idea a short title"): shown as a sentence.
  function plain(err) {
    var m = String((err && err.message) || 'That did not go through. Try again in a moment.');
    return m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.');
  }
  function withdraw(id) {
    busy(true);
    sessionToken().then(function (t) { return call('DELETE', '/v1/me/suggestions/' + encodeURIComponent(id), undefined, t); })
      .then(function (r) { return r.status === 200 ? loadMine().then(function () { busy(false); }) : busy(false, plain(r.body.error)); });
  }

  // ---------- drawing ----------
  function el(tag, attrs, kids) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return n;
  }
  function busy(on, message) { state.busy = on; state.message = message || ''; draw(); }
  var STATUS = { pending: 'Waiting for review', approved: 'Picked: we are writing it', rejected: 'Not this time', withdrawn: 'Taken back' };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var day = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); };

  // The form is made once and kept, so what someone typed survives a redraw (sending, an error, the list updating).
  var kept = {};
  function formView() {
    if (kept.form) {
      var btn = kept.form.querySelector('button[type="submit"]');
      btn.disabled = state.busy; btn.textContent = state.busy ? 'Sending\u2026' : 'Send my idea';
      return kept.form;
    }
    var L = state.limits || { titleMax: 120, textMax: 6000 };
    var f = kept.form = el('form', { class: 'suggest-card', onsubmit: function (e) { e.preventDefault(); send(e.target); } }, [
      el('h2', { text: 'Your idea' }),
      el('label', null, ['Title', el('input', { name: 'title', required: true, maxlength: String(L.titleMax), placeholder: 'What should the post be called?', autocomplete: 'off' })]),
      el('label', null, ['What it should cover', el('textarea', { name: 'text', required: true, rows: '7', maxlength: String(L.textMax), placeholder: 'A few lines on what you would like to read about, and why.' })]),
      el('label', null, ['Which side of the blog', el('select', { name: 'brand' }, [
        el('option', { value: '', text: 'Either is fine' }), el('option', { value: 'giddys', text: 'Giddy\u2019s' }), el('option', { value: 'ofidcrypt', text: 'OFiDCrypt' }),
      ])]),
      el('label', null, ['A link, if it helps (optional)', el('input', { name: 'link', type: 'url', inputmode: 'url', placeholder: 'https://', maxlength: '300' })]),
      el('button', { class: 'suggest-btn', type: 'submit', disabled: state.busy, text: state.busy ? 'Sending\u2026' : 'Send my idea' }),
    ]);
    return f;
  }
  function mineView() {
    if (!state.mine.length) return null;
    return el('section', { class: 'suggest-card' }, [
      el('h2', { text: 'Your ideas' }),
      el('ul', { class: 'suggest-list' }, state.mine.map(function (s) {
        return el('li', null, [
          el('strong', { text: s.title }),
          el('span', { class: 'suggest-muted', text: ' ' + (STATUS[s.status] || s.status) + ' \u00b7 sent ' + day(s.createdAt) }),
          s.note ? el('p', { class: 'suggest-note', text: s.note }) : null,
          s.status === 'pending' ? el('button', { class: 'suggest-link', type: 'button', disabled: state.busy, onclick: function () { withdraw(s.id); }, text: 'Take it back' }) : null,
        ]);
      })),
    ]);
  }
  function draw() {
    var kids = [];
    if (!engine || !signIn) kids.push(el('p', { class: 'suggest-muted', text: 'Suggestions are not open here yet.' }));
    else if (state.view === 'loading') kids.push(el('p', { class: 'suggest-muted', text: 'Loading\u2026' }));
    else if (state.view === 'email') {
      var email = el('input', { type: 'email', autocomplete: 'email', placeholder: 'you@example.com', 'aria-label': 'Email address', value: state.email });
      kids.push(el('form', { class: 'suggest-card', onsubmit: function (e) { e.preventDefault(); sendCode(email.value.trim()); } }, [
        el('h2', { text: 'Sign in to send an idea' }),
        el('p', { class: 'suggest-muted', text: 'We email you a 6-digit code. It\u2019s the same sign-in as your Giddy\u2019s points. Kids: ask a parent to use their email.' }),
        email,
        el('button', { class: 'suggest-btn', type: 'submit', disabled: state.busy, text: 'Send code' }),
      ]));
    } else if (state.view === 'code') {
      var code = kept.code || (kept.code = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '123456', 'aria-label': 'Code from the email' }));
      kids.push(el('form', { class: 'suggest-card', onsubmit: function (e) { e.preventDefault(); verify(code.value); } }, [
        el('h2', { text: 'Check your email' }),
        el('p', { class: 'suggest-muted', text: 'Type the 6-digit code we sent to ' + state.email + '.' }),
        code,
        el('button', { class: 'suggest-btn', type: 'submit', disabled: state.busy, text: 'Sign in' }),
        el('button', { class: 'suggest-link', type: 'button', onclick: function () { state.view = 'email'; kept.code = null; busy(false); }, text: 'Use another email' }),
      ]));
    } else {
      if (state.sent) kids.push(el('p', { class: 'suggest-done', role: 'status', text: 'Thanks! \u201c' + state.sent + '\u201d is in the queue. You can see where it stands below.' }));
      kids.push(formView());
      kids.push(mineView());
    }
    if (state.message) kids.push(el('p', { class: 'suggest-error', role: 'alert', text: state.message }));
    box.replaceChildren.apply(box, kids.filter(Boolean));
  }

  draw();
  if (engine && signIn) loadMine().then(draw);
})(window);
