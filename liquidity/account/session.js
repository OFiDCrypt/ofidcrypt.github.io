/* ================================================================
   liquidity/account/session.js
   The one account on our sites (Madden, Jan 2, 2027: "one account", "minimum sign in requirements"). It keeps the account
   service's session between visits, so a person signs in once with an emailed code and stays signed in on Giddy's Shop,
   Concierge and Commerce, and carries it to our other sites without a second code. The points engine isn't needed: a page
   that wants points asks the engine separately (liquidity/points/site-session.js), and everything here works without it.

     LiquidityAccountSession.ready                  a promise: settles once a kept or handed-over sign-in has been checked
     LiquidityAccountSession.signedIn()             true while there is a session
     LiquidityAccountSession.start(email)           emails a 6-digit code
     LiquidityAccountSession.verify(email, code)    signs in with it
     LiquidityAccountSession.signOut()              this browser only
     LiquidityAccountSession.signOutAll()           every app and phone
     LiquidityAccountSession.accounts(m, path, b)   a signed-in call to the account service (the profile: /v1/me/profile)
     LiquidityAccountSession.commerce(m, path, b)   a signed-in call to Commerce (stores, Concierge); a photo comes as a Blob
     LiquidityAccountSession.commercePublic(m, path) a Commerce call anyone may make (setup options, Concierge options)
     LiquidityAccountSession.goTo(url)              opens another of our sites signed in (a one-time code after #acct=)
     LiquidityAccountSession.engineToken()          the 60-second token the points engine takes, when the engine is plugged in
     LiquidityAccountSession.me()                   the account: { id, emailHint, ... } (GET /v1/me)
     LiquidityAccountSession.onChange(fn)           fn(signedIn) when it changes, here or in another tab

   Kept: the refresh token only, in this site's storage. It turns over on every use, and the access token stays in memory.
   Needs /assets/js/site/servers.js and /liquidity/account/sign-in.js first. Failures reject with { status, code, message }.
   ================================================================ */
(function (root) {
  'use strict';
  if (root.LiquidityAccountSession || !root.LiquiditySignIn) return;
  var signIn = root.LiquiditySignIn;
  var KEY = 'ofid.account';
  // Our own sites: only these get a hand-off code. Anything else opens as a plain link.
  var OURS = /^(?:[a-z0-9-]+\.)*(?:giddys\.ca|ofidcrypt\.com|trip-sheet\.com|giddys-ofidcrypt\.pages\.dev)$/;
  var access = null, refreshing = null, listeners = [];

  // ====================== KEPT SESSION ======================
  var store = {
    get: function () { try { return JSON.parse(root.localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set: function (v) { try { if (v) root.localStorage.setItem(KEY, JSON.stringify(v)); else root.localStorage.removeItem(KEY); } catch (e) { /* private mode: this visit only */ } },
  };
  function keep(s) { access = s.accessToken; store.set({ refreshToken: s.refreshToken }); tell(true); return s; }
  function drop() { var was = !!(access || store.get()); access = null; store.set(null); if (was) tell(false); }
  function tell(on) { listeners.forEach(function (fn) { try { fn(on); } catch (e) { /* a listener's own error stays its own */ } }); }

  /** A fresh access token from the kept refresh token. One at a time; if another tab turned it over first, use theirs. */
  function renew() {
    if (refreshing) return refreshing;
    var kept = store.get();
    if (!kept || !kept.refreshToken) return Promise.resolve(null);
    refreshing = signIn.refresh(kept.refreshToken).then(function (s) { keep(s); return s.accessToken; }, function (e) {
      var now = store.get();
      if (now && now.refreshToken && now.refreshToken !== kept.refreshToken) { refreshing = null; return renew(); }
      if (e && e.status === 401) drop();
      throw e;
    }).then(function (t) { refreshing = null; return t; }, function (e) { refreshing = null; throw e; });
    return refreshing;
  }

  // ====================== SIGNED-IN CALLS ======================
  function signedCall(send, method, path, body, anyone) {
    function go(token, again) {
      if (!token && anyone) return send(method, path, body, null);   // a public call: sent signed in when there is a session
      if (!token) return Promise.reject({ status: 401, code: 'not_signed_in', message: 'Please sign in.' });
      return send(method, path, body, token).catch(function (e) {
        if (e && e.status === 401 && !again) { access = null; return renew().then(function (t) { return go(t, true); }); }
        throw e;
      });
    }
    return (access ? Promise.resolve(access) : renew().catch(function (e) { if (anyone) return null; throw e; })).then(function (t) { return go(t, false); });
  }
  function commerceSend(method, path, body, token) {
    var base = String((root.GIDDYS_SERVERS && root.GIDDYS_SERVERS.commerce) || '').replace(/\/+$/, '');
    if (!base) return Promise.reject({ status: 0, code: 'no_service', message: 'This isn\u2019t set up here yet.' });
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (root.document && root.document.documentElement.dataset.edition === 'family') headers['X-Edition'] = 'family';
    return root.fetch(base + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { status: 0, code: 'network', message: 'No connection. Try again when you are online.' }; })
      .then(function (res) {
        if (res.ok && (res.headers.get('content-type') || '').indexOf('image/') === 0) return res.blob();   // a Concierge photo
        return res.json().catch(function () { return {}; }).then(function (json) {
          if (res.ok) return json;
          var e = json.error || {};
          throw { status: res.status, code: e.code || 'http_' + res.status, field: e.field, message: e.message || 'Try again in a moment.' };
        });
      });
  }

  // ====================== ARRIVING FROM ANOTHER OF OUR SITES ======================
  /** #acct=CODE: trade it for a session, then take it out of the address so it isn't kept or shared. */
  function arrive() {
    var m = /(?:^#|&)acct=(ho_[A-Za-z0-9_-]{20,})/.exec(root.location.hash || '');
    if (!m) return Promise.resolve();
    var rest = root.location.hash.replace(m[0], '').replace(/^#&/, '#');
    try { root.history.replaceState(null, '', root.location.pathname + root.location.search + (rest === '#' ? '' : rest)); } catch (e) { /* old browser */ }
    return signIn.handoff(m[1]).then(keep, function () { /* run out or used: they can sign in as usual */ });
  }

  var ready = arrive().then(function () { return store.get() && !access ? renew().catch(function () { return null; }) : null; })
    .then(function () { return !!access; });

  // Another tab signed in or out
  root.addEventListener('storage', function (e) { if (e.key === KEY) { access = null; tell(!!store.get()); } });

  root.LiquidityAccountSession = {
    ready: ready,
    signedIn: function () { return !!(access || store.get()); },
    start: function (email) { return signIn.emailStart(email); },
    verify: function (email, code) { return signIn.emailVerify(email, code).then(keep).then(function () { return true; }); },
    signOut: function () { var t = access; drop(); return t ? signIn.signOut(t).catch(function () { /* already ended */ }) : Promise.resolve(); },
    signOutAll: function () { return signedCall(function (m, p, b, t) { return signIn.signOutAll(t); }, 'POST', '', null).then(function (r) { drop(); return r; }, function (e) { drop(); throw e; }); },
    accounts: function (method, path, body) { return signedCall(signIn.request, method, path, body); },
    commerce: function (method, path, body) { return signedCall(commerceSend, method, path, body); },
    commercePublic: function (method, path) { return signedCall(commerceSend, method, path, undefined, true); },
    goTo: function (url) {
      var u; try { u = new root.URL(url, root.location.href); } catch (e) { return; }
      if (!access && !store.get() || u.host === root.location.host || !OURS.test(u.hostname)) { root.location.assign(u.href); return; }
      signedCall(function (m, p, b, t) { return signIn.handoffNew(t); }, 'POST', '', null)
        .then(function (r) { u.hash = (u.hash ? u.hash + '&' : '#') + 'acct=' + r.code; }, function () { /* open it signed out */ })
        .then(function () { root.location.assign(u.href); });
    },
    engineToken: function () { return signedCall(function (m, p, b, t) { return signIn.engineToken(t); }, 'POST', '', null); },
    me: function () { return signedCall(signIn.request, 'GET', '/v1/me'); },
    onChange: function (fn) { listeners.push(fn); },
  };
})(window);

/* ================================================================
   End of liquidity/account/session.js
   ================================================================ */
