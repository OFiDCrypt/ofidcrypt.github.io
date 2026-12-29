/* The website's points-engine session for pages other than the Leaderboard: the same sign-in and the same saved key as
   leaderboard.html (site-board.js and the points panel keep them under lq:giddys-shop:account), so signing in on one page
   signs in on the other. Sign-in goes only through liquidity/account/sign-in.js (the account service, team 2's main sign-in):
   email code, then the 60-second token for the engine's POST /v1/auth/account. The account session ends right after; this
   browser keeps only the engine's own key, as the apps do. Later, site-board.js can use this file too, so there is one copy.

     LiquiditySiteSession.call(method, path, body)   -> { status, body }  (signed in when this browser has a key)
     LiquiditySiteSession.signedIn()                 true when this browser signed in with an email
     LiquiditySiteSession.card(box, { lead, onDone })  the email-code sign-in card (the points panel's own classes, no new look)
     LiquiditySiteSession.signOut() */
(function (root) {
  'use strict';
  if (root.LiquiditySiteSession) return;
  var doc = root.document;
  var APP = 'giddys-shop';                 // the site's name on the points engine (as site-board.js)
  var KEY = 'lq:' + APP + ':account';      // the points panel's saved key: { playerKey, refreshToken }
  var FLAG = 'lq:' + APP + ':signed-in';   // signed in with an email (a key alone could be a guest's)
  var store = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    remove: function (k) { try { root.localStorage.removeItem(k); } catch (e) { /* private mode */ } },
  };
  var base = function () { return String((root.GIDDYS_SERVERS && root.GIDDYS_SERVERS.points) || '').replace(/\/+$/, ''); };
  var headers = function (t, json) {
    var h = { 'X-App': APP, 'X-Client': 'web', 'X-Device': 'Website' };
    if (t) h.Authorization = 'Bearer ' + t;
    if (json) h['Content-Type'] = 'application/json';
    return h;
  };
  var access = null;
  var saved = function () { try { return JSON.parse(store.get(KEY) || 'null'); } catch (e) { return null; } };
  var keep = function (b) {
    if (b.accessToken) access = b.accessToken;
    var acc = saved() || {};
    store.set(KEY, JSON.stringify({ playerKey: b.playerKey || acc.playerKey, refreshToken: b.refreshToken || acc.refreshToken }));
  };
  function raw(method, path, body, t) {
    return root.fetch(base() + path, { method: method, headers: headers(t, body !== undefined), body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (res) { return res.text().then(function (x) { var j = null; try { j = x ? JSON.parse(x) : null; } catch (e) { j = null; } return { status: res.status, body: j }; }); })
      .catch(function () { return { status: 0, body: null }; });
  }
  // The engine's per-network sign-in limit (HTTP 429): said as that, not as a server that did not answer (Dec 28, a family on one Wi-Fi)
  var TOO_MANY = 'Too many sign-ins from this network. Try again in a few minutes.';
  // Refresh token first, then the player key, exactly as the points panel does. One sign-in at a time: calls made together wait
  // for the same answer, since each refresh token works only once (as the panel, session.js and Blinko's engine host do)
  var signing = null;
  function token() {
    if (access) return Promise.resolve(access);
    if (!signing) signing = signInNow().then(function (t) { signing = null; return t; }, function (e) { signing = null; throw e; });
    return signing;
  }
  function signInNow() {
    var acc = saved();
    if (!acc) return Promise.resolve(null);
    var p = acc.refreshToken ? raw('POST', '/v1/auth/refresh', { refreshToken: acc.refreshToken }) : Promise.resolve({ status: 401 });
    return p.then(function (r) { return r.status === 200 || !acc.playerKey ? r : raw('POST', '/v1/auth/player-key', { playerKey: acc.playerKey }); })
      .then(function (r) {
        if (r.status === 200) { keep({ accessToken: r.body.accessToken, refreshToken: r.body.refreshToken }); return access; }
        var code = r.body && r.body.error && r.body.error.code;
        if (code === 'bad_player_key' || code === 'account_deleted') { store.remove(KEY); store.remove(FLAG); }
        return null;
      });
  }
  function call(method, path, body, retried) {
    return token().then(function (t) { return raw(method, path, body, t); }).then(function (r) {
      if (r.status === 401 && !retried && access) { access = null; return call(method, path, body, true); }
      return r;
    });
  }
  function showChip(me) {
    var p = me && me.profile;
    if (root.LiquidityAccount) root.LiquidityAccount.set(p && store.get(FLAG) === '1' ? { name: p.guest ? 'Giddy\u2019s player' : p.name, picture: p.avatarUrl || '' } : null);
  }
  function refreshChip() { return call('GET', '/v1/me').then(function (r) { if (r.status === 200) showChip(r.body); return r.body; }); }

  // ---- the sign-in card: the same steps and words as the Leaderboard's ----
  function el(tag, attrs, kids) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return n;
  }
  function card(box, opts) {
    opts = opts || {};
    var signIn = root.LiquiditySignIn;
    var step = { name: 'email', email: '', busy: false, message: '', session: null };
    function draw() {
      var kids;
      if (step.name === 'email') {
        var email = el('input', { class: 'lq-input', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', 'aria-label': 'Email address', value: step.email });
        kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); send(email.value.trim()); } }, [
          el('h3', { text: opts.title || 'Create an account' }),
          el('p', { class: 'lq-muted', text: (opts.lead ? opts.lead + ' ' : '') + 'We send you a 6-digit code. Kids: ask a parent to use their email.' }),
          email,
          el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Send code' }),
        ])];
      } else if (step.name === 'code') {
        var code = el('input', { class: 'lq-input', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '123456', 'aria-label': 'Code from the email' });
        kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); verify(code.value); } }, [
          el('h3', { text: 'Check your email' }),
          el('p', { class: 'lq-muted', text: 'Type the 6-digit code we sent to ' + step.email + '.' }),
          code,
          el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Sign in' }),
          el('button', { class: 'lq-link', type: 'button', onclick: function () { step = { name: 'email', email: step.email, busy: false, message: '' }; draw(); }, text: 'Use another email' }),
        ])];
      } else {   // this browser has points of its own: bring them in only on a yes (in the card, not a browser pop-up)
        kids = [el('div', { class: 'lq-card' }, [
          el('h3', { text: 'Bring this browser\u2019s points?' }),
          el('p', { class: 'lq-muted', text: 'This browser has Giddy\u2019s points of its own. Bring them into your account?' }),
          el('button', { class: 'lq-btn lq-primary', type: 'button', disabled: step.busy, onclick: function () { join(true); }, text: 'Bring them in' }),
          el('button', { class: 'lq-link', type: 'button', onclick: function () { done({ ok: false, code: 'kept_apart' }); }, text: 'Keep them apart' }),
        ])];
      }
      if (step.message) kids.push(el('p', { class: 'lq-message', role: 'alert', text: step.message }));
      box.replaceChildren.apply(box, kids);
      var first = box.querySelector('input'); if (first && !step.busy && opts.focus !== false) first.focus({ preventScroll: true });
    }
    function busy(on, message) { step.busy = on; step.message = message || ''; draw(); }
    function send(email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return busy(false, 'That does not look like an email address.');
      step.email = email; busy(true);
      signIn.emailStart(email).then(function () { step.name = 'code'; busy(false); })
        .catch(function (e) { busy(false, e.message || 'Could not send the code. Try again in a moment.'); });
    }
    function join(confirm) {
      busy(true);
      return signIn.engineToken(step.session)
        .then(function (t) { return call('POST', '/v1/auth/account', confirm ? { token: t, confirm: true } : { token: t }); })
        .then(function (r) {
          if (r.status === 200) { keep(r.body); return done({ ok: true }); }
          var e = r.body && r.body.error;
          if (!confirm && e && e.preview) { step.name = 'bring'; return busy(false); }
          done({ ok: false, code: r.status === 429 ? 'rate_limited' : e && e.code || 'http_' + r.status });
        });
    }
    function verify(code) {
      busy(true);
      signIn.emailVerify(step.email, code)
        .then(function (acct) { step.session = acct.accessToken; return join(false); })
        .catch(function (e) { busy(false, e.code === 'wrong_code' || e.code === 'bad_code' ? (e.message || 'Code not accepted. Check the email and try again.') : (e.message || 'Not signed in. Try again in a moment.')); });
    }
    function done(r) {
      if (step.session) { signIn.signOut(step.session).catch(function () {}); step.session = null; }   // only the engine's session stays
      if (!r.ok) {
        step = { name: 'email', email: step.email, busy: false, message: '' };
        return busy(false, r.code === 'account_has_player'
          ? 'Your email account has its own points. Sign in on a new browser, or use Link another app on the Leaderboard to join the two.'
          : r.code === 'kept_apart' ? 'Not signed in. This browser kept its own points.'
          : r.code === 'rate_limited' ? TOO_MANY : 'The points server did not answer. Try again in a moment.');
      }
      store.set(FLAG, '1');
      refreshChip();
      if (opts.onDone) opts.onDone();
    }
    draw();
  }

  root.LiquiditySiteSession = {
    call: call,
    signedIn: function () { return store.get(FLAG) === '1' && !!saved(); },
    card: card,
    refreshChip: refreshChip,
    signOut: function () { [KEY, FLAG, 'lq:' + APP + ':me'].forEach(store.remove); access = null; showChip(null); },
  };
})(window);
