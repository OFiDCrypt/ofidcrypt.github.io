/* The website's points-engine session for pages other than the Leaderboard: the same sign-in and the same saved key as
   leaderboard.html (site-board.js and the points panel keep them under lq:giddys-shop:account), so signing in on one page
   signs in on the other. Sign-in goes only through liquidity/account/sign-in.js (the account service, team 2's main sign-in):
   email code, then the 60-second token for the engine's POST /v1/auth/account.
   THE ONE ACCOUNT (Madden, Jan 2, 2027: the Shop's sign-in moves onto the shared account; the points engine stays a plug-in).
   Where the page has the shared account session (liquidity/account/session.js, loaded by liquidity/core.js), the sign-in is
   kept there, so the Shop, Concierge and Commerce share it, and the engine's key is got from it when the engine answers.
   With the engine off or unreachable, the person is still signed in; points join the next time the engine answers. Without
   session.js (an older page), this file works as before: the account session ends and only the engine's key is kept.
   Later, site-board.js can use this file too, so there is one copy.

     LiquiditySiteSession.call(method, path, body)   -> { status, body }  (signed in when this browser has a key)
     LiquiditySiteSession.signedIn()                 true when this browser is signed in to an email account (see below)
     LiquiditySiteSession.onChange(fn)               fn({ signedIn }) after every sign-in or sign-out, here or in another tab
     LiquiditySiteSession.notify()                   for a page that signs in or out by itself (site-board.js): tells the rest
     LiquiditySiteSession.card(box, { lead, onDone })  the email-code sign-in card (the points panel's own classes, no new look)
     LiquiditySiteSession.signOut()

   THE ONE SIGNED-IN CHECK (Madden, Dec 30: "All app pages should detect signed in account regardless for station side menu and
   page operations if added later"). Every website page answers "is this browser signed in?" here and nowhere else: the
   Leaderboard (site-board.js), the wallet, the wheel, the bell and the daily offer (core.js loaders), the blog suggestions.
   Signed in = this browser keeps the engine's key AND either signed in with an email here (FLAG) or the account the key opens
   has an email account on it (the panel's cached /v1/me, e.g. after a sign-in carried over from another of our sites).
   The window also hears a "liquidity:account" event ({ detail: { signedIn } }) on every change, for pages that aren't scripts
   of this file's world. liquidity/core.js loads this file on every page of our page domains.

   ACROSS OUR SITES. A browser keeps a separate sign-in for each site address (giddys.ca, www.ofidcrypt.com, shop.giddys.ca,
   wallet.giddys.ca ...), so signing in on one never reached the others (Madden, Dec 30: signed in on the Leaderboard, the
   ofidcrypt.com wallet still said Sign in). Now a tap on a link to another of our sites, while signed in, asks the points
   engine for a one-time sign-in code (POST /v1/link/code; it signs in, never merges, used once, expires in minutes) and opens
   the link with #signin=CODE, the same address form Giddy's Blinko already takes. The page there takes the code out of the
   address at once and signs in with it (POST /v1/link/redeem). A browser already signed in there ignores it. Typing the
   address or opening a bookmark carries nothing: that site then needs its own sign-in once. */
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
  var one = function () { return root.LiquidityAccountSession || null; };   // the shared account session, when the page has it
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
    if (!acc) return joinFromAccount();
    var p = acc.refreshToken ? raw('POST', '/v1/auth/refresh', { refreshToken: acc.refreshToken }) : Promise.resolve({ status: 401 });
    return p.then(function (r) { return r.status === 200 || !acc.playerKey ? r : raw('POST', '/v1/auth/player-key', { playerKey: acc.playerKey }); })
      .then(function (r) {
        if (r.status === 200) { keep({ accessToken: r.body.accessToken, refreshToken: r.body.refreshToken }); return access; }
        var code = r.body && r.body.error && r.body.error.code;
        if (code === 'bad_player_key' || code === 'account_deleted') { store.remove(KEY); store.remove(FLAG); }
        return null;
      });
  }
  /** Signed in to the shared account but no engine key here yet: join the engine quietly. A browser with points of its own
   *  is left for the sign-in card to ask about (the engine answers with a preview), and no engine means no key, nothing more. */
  function joinFromAccount() {
    var A = one();
    if (!A || !A.signedIn()) return Promise.resolve(null);
    return A.engineToken().then(function (t) { return raw('POST', '/v1/auth/account', { token: t }); }, function () { return { status: 0 }; })
      .then(function (r) {
        if (r.status !== 200 || !r.body || !r.body.accessToken) return null;
        keep(r.body); store.set(FLAG, '1'); return access;
      });
  }
  function call(method, path, body, retried) {
    return token().then(function (t) { return raw(method, path, body, t); }).then(function (r) {
      if (r.status === 401 && !retried && access) { access = null; return call(method, path, body, true); }
      return r;
    });
  }
  // ---- the one signed-in check, and its change event ----
  var ME = 'lq:' + APP + ':me';            // the points panel's cached GET /v1/me (liquidity-panel.js CACHE), kept here too
  var hasAccount = function (m) { return !!(m && Array.isArray(m.apps) && m.apps.some(function (a) { return a && a.provider === 'account'; })); };
  var cachedMe = function () { try { return JSON.parse(store.get(ME) || 'null'); } catch (e) { return null; } };
  function signedIn() { return !!(one() && one().signedIn()) || (!!saved() && (store.get(FLAG) === '1' || hasAccount(cachedMe()))); }
  var listeners = [];
  var lastSent = null;
  function notify() {
    var now = signedIn();
    if (now === lastSent) return;
    lastSent = now;
    listeners.slice().forEach(function (fn) { try { fn({ signedIn: now }); } catch (e) { /* one page's handler never stops the rest */ } });
    try { root.dispatchEvent(new root.CustomEvent('liquidity:account', { detail: { signedIn: now } })); } catch (e) { /* old browser */ }
  }
  // Signed in or out in another tab of this site
  if (root.addEventListener) root.addEventListener('storage', function (e) { if (e.key === KEY || e.key === FLAG || e.key === ME || e.key === null) { access = null; notify(); } });

  function showChip(me) {
    var p = me && me.profile;
    if (me) { try { store.set(ME, JSON.stringify(me)); } catch (e) { /* storage full: fine */ } }
    if (root.LiquidityAccount) root.LiquidityAccount.set(p && signedIn() ? { name: p.guest ? 'Giddy\u2019s player' : p.name, picture: p.avatarUrl || '' } : null);
    notify();
  }
  function refreshChip() {
    return call('GET', '/v1/me').then(function (r) {
      if (r.status === 200) { showChip(r.body); return r.body; }
      // No points yet (engine off, or this account hasn't joined it): the chip shows the account itself
      var A = one();
      if (A && A.signedIn() && root.LiquidityAccount) {
        A.accounts('GET', '/v1/me/profile').then(function (x) { return x.profile && x.profile.name; }, function () { return null; })
          .then(function (name) { root.LiquidityAccount.set({ name: name || 'My account' }); notify(); });
      }
      return r.body;
    });
  }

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
      return (step.kept ? one().engineToken() : signIn.engineToken(step.session))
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
      var A = one();
      (A ? A.verify(step.email, code).then(function () { step.kept = true; return join(false); })
        : signIn.emailVerify(step.email, code).then(function (acct) { step.session = acct.accessToken; return join(false); }))
        .catch(function (e) { busy(false, e.code === 'wrong_code' || e.code === 'bad_code' ? (e.message || 'Code not accepted. Check the email and try again.') : (e.message || 'Not signed in. Try again in a moment.')); });
    }
    function done(r) {
      if (step.session) { signIn.signOut(step.session).catch(function () {}); step.session = null; }   // only the engine's session stays
      // Signed in to the shared account: that stands even if the engine said no or didn't answer; points join later
      if (!r.ok && step.kept && r.code !== 'kept_apart' && r.code !== 'account_has_player') r = { ok: true };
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

  // ---- across our sites: carry the sign-in on our own links, take it on arrival ----
  // Our page domains (functions/_middleware.js SITES with a page or the main site). Not Blinko (its own app and its own
  // linking), docs, blog or admin.
  var OURS = ['giddys.ca', 'shop.giddys.ca', 'wallet.giddys.ca', 'www.ofidcrypt.com', 'ofidcrypt.com', 'commerce.ofidcrypt.com',
    'cadgold.ca', 'expb.ca', 'expb.fun', 'giddydollar.com', 'giddydollar.ca'];
  var SIGNIN = /(^#|&)signin=([A-Za-z0-9]{6})(?=&|$)/;

  /** A link's address with #signin=CODE added (keeping any #part it had, e.g. #points) */
  function withCode(href, code) {
    var u = new root.URL(href);
    u.hash = (u.hash && u.hash.length > 1 ? u.hash.slice(1) + '&' : '') + 'signin=' + code;
    return u.href;
  }
  /** A tap on a link to another of our sites, while signed in: a one-time code goes along (at most 2.5 s to get it, else none) */
  function onLinkTap(e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var u;
    try { u = new root.URL(a.href, root.location.href); } catch (err) { return; }
    if (u.protocol !== 'https:' || u.host === root.location.host || OURS.indexOf(u.hostname) < 0 || !signedIn()) return;
    e.preventDefault();
    if (one() && one().signedIn()) { one().goTo(u.href); return; }   // the shared account carries itself (#acct=); points join there
    var go = function (href) { root.location.href = href; };
    var gone = false;
    var timer = root.setTimeout(function () { gone = true; go(u.href); }, 2500);
    call('POST', '/v1/link/code', {}).then(function (r) {
      if (gone) return;
      root.clearTimeout(timer);
      var code = r.status === 201 && r.body && String(r.body.code || '').replace(/[^A-Za-z0-9]/g, '');
      go(code && code.length === 6 ? withCode(u.href, code) : u.href);
    });
  }
  if (doc && doc.addEventListener) doc.addEventListener('click', onLinkTap);

  /** On arrival: take #signin=CODE out of the address at once, then sign in with it unless this browser already is */
  function takeCode() {
    var m = root.location && SIGNIN.exec(root.location.hash || '');
    if (!m) return;
    var rest = root.location.hash.replace(SIGNIN, function (all, lead) { return lead === '#' ? '#' : ''; }).replace(/^#&/, '#');
    try { root.history.replaceState(root.history.state, '', root.location.pathname + root.location.search + (rest === '#' ? '' : rest)); } catch (e) { /* old browser */ }
    if (signedIn()) return;   // already signed in here: the code expires unused
    call('POST', '/v1/link/redeem', { code: m[2] }).then(function (r) {
      if (r.status !== 200 || !r.body || !r.body.accessToken) return;   // used, expired, or this browser's own points kept it apart
      keep({ accessToken: r.body.accessToken, refreshToken: r.body.refreshToken, playerKey: r.body.playerKey });
      if (hasAccount(r.body.me)) store.set(FLAG, '1');
      showChip(r.body.me || null);
    });
  }

  root.LiquiditySiteSession = {
    call: call,
    signedIn: signedIn,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    notify: notify,
    card: card,
    refreshChip: refreshChip,
    signOut: function () { [KEY, FLAG, ME].forEach(store.remove); access = null; if (one()) one().signOut(); showChip(null); },
  };
  lastSent = signedIn();
  takeCode();
  // The shared account: signed out there (here, another tab, or Sign out everywhere) signs out here too; signed in there
  // (a sign-in carried in with #acct=, or from the sign-up) joins the engine once, if the engine answers
  var A = one();
  if (A) {
    A.onChange(function (on) { if (!on) { [KEY, FLAG, ME].forEach(store.remove); access = null; showChip(null); } else notify(); });
    A.ready.then(function (on) { if (on && (!saved() || !root.LiquidityAccount || !root.LiquidityAccount.get())) refreshChip(); else notify(); });
  }
})(window);
