/* ============================================================================================================================
   Liquidity points session: the one connection to the points engine for a page that shows the account outside the engine's own
   panel (the Giddy's Shop app's side panel and Settings, Madden Dec 27: "more similar to Blinko than Trip Sheet").
   ----------------------------------------------------------------------------------------------------------------------------
   It keeps the same account, under the same storage keys, as the engine's panel (liquidity-panel.js, lq:<app>:account and
   lq:<app>:me), so the Points tab and the side panel are one account, whichever signs in. The panel stays the engine's copy,
   untouched; a page that has both passes the panel this session's store (session.storage) and its onChange (session.setMe).

     const s = LiquidityPointsSession.open({ engine, app, client, device, storage, checkAtStart });   // one per app on a page; storage may be a Promise
     await s.ready;  s.me();  s.subscribe(fn);  s.refresh();  s.isLinked('blinko');  s.myApps();  s.unlinkApp(id);
     s.startPlayer();  s.signInWithAccount(token, confirm);  s.redeemCode(code);  s.forget();
     s.setBoards(on, name);  s.setName(name);  s.linkCode();  s.linkToken(app);
     s.unlinkWallet(address);  s.setAwardWallet(address | '');  s.shareCard(board, period);  s.deleteAccount();
     s.wheel();  s.spinWheel();  s.wheelRemind(on);

   checkAtStart: true asks the engine for the player once per app start even when one is kept (Madden, Dec 27), so what
   changed in another app (Blinko linked, a new name, points) is ready before the Points tab or side panel opens.

   The calls are Giddy's Blinko's (apps/giddys-blinko/src/engineHost.js), so the shop and the game ask the engine the same things.
   Every call resolves the engine's answer body, or rejects { status, code, message } (status 0: no connection).
   It also sets the header's account picture (LiquidityAccount, liquidity/core.js): a named player shows, a guest doesn't.
   No libraries.
   ============================================================================================================================ */
(function (root) {
  'use strict';
  if (root.LiquidityPointsSession) return;
  var sessions = {};

  // ---------- one session per app on a page ----------
  function open(opts) {
    var app = String(opts.app || '').toLowerCase();
    if (!opts.engine || !app) throw new Error('LiquidityPointsSession: engine and app are needed');
    if (sessions[app]) return sessions[app];
    return (sessions[app] = create(opts, app));
  }

  // The engine's limits (HTTP 429), each said as what it is, not as a lost connection: the network's sign-in limit on a sign-in,
  // the player's per-minute limit on anything else (Jan 2: Share my rank said "sign-ins" when only taps had come too fast)
  var TOO_MANY = 'Too many sign-ins from this network. Try again in a few minutes.';
  var BUSY = 'Lots of taps just now. Try again in a few seconds.';
  var SIGN_IN_PATH = /^\/v1\/(auth\/|players$|link\/redeem$)/;
  // One answer for the same read asked again within this long (in flight or just answered): the side panel, Settings and the
  // Points tab each ask for the player, the wheel and the lists as they open, so a few taps no longer add up to the engine's
  // per-player limit (Jan 2: nine reads per open, twice over for /v1/me and /v1/wheel). Any change clears it.
  var SHARE_MS = 4000;

  function create(opts, app) {
    var base = String(opts.engine).replace(/\/+$/, '');
    var client = opts.client === 'ios' || opts.client === 'android' ? opts.client : 'web';
    var device = /^[A-Za-z0-9 .()'-]{1,32}$/.test(String(opts.device || '')) ? String(opts.device) : '';
    var KEY = 'lq:' + app + ':account', CACHE = 'lq:' + app + ':me';
    var store = null, access = null, me = null, listeners = [];
    var reads = {};   // method + path (+ token for the panel's reads) -> { at, answer: Promise }, see SHARE_MS

    var ready = Promise.resolve(opts.storage || webStore()).then(function (s) {
      store = s;
      try { me = JSON.parse(store.get(CACHE) || 'null'); } catch (e) { me = null; }
      if (!saved()) me = null;   // a cached player without its key is no account
      showChip();
      if (saved() && !me) api.refresh().catch(function () { /* offline: the next open asks again */ });   // an account with nothing kept yet
      else if (saved() && opts.checkAtStart && firstPageThisStart()) api.refresh().catch(function () { /* offline: the kept player stands */ });
      return api;
    });

    // ---------- storage ----------
    // The first page since the app started (sessionStorage lasts until the app is closed): the check at start runs once, not per tab.
    function firstPageThisStart() {
      var k = 'lq:' + app + ':checked';
      try { if (root.sessionStorage.getItem(k)) return false; root.sessionStorage.setItem(k, '1'); } catch (e) { /* no session storage: ask */ }
      return true;
    }
    function saved() { try { return JSON.parse(store.get(KEY) || 'null'); } catch (e) { return null; } }
    function save(acc) { if (acc) store.set(KEY, JSON.stringify(acc)); else store.remove(KEY); }
    function keep(body) {
      if (body.accessToken) access = body.accessToken;
      var acc = saved() || {};
      save({ playerKey: body.playerKey || acc.playerKey, refreshToken: body.refreshToken || acc.refreshToken });
    }

    // ---------- the player as everyone shows it ----------
    function setMe(next) {
      me = next && next.profile ? next : null;
      try { me ? store.set(CACHE, JSON.stringify(me)) : store.remove(CACHE); } catch (e) { /* storage full: fine */ }
      showChip();
      listeners.slice().forEach(function (fn) { try { fn(me); } catch (e) { /* a listener's own error */ } });
      return me;
    }
    // The header and panel picture: a named player only (a guest stays "Sign in"). The engine sends the picture as profile.avatarUrl.
    function showChip() {
      var p = me && me.profile;
      if (root.LiquidityAccount) root.LiquidityAccount.set(p && !p.guest && p.name ? { name: p.name, picture: p.avatarUrl || p.picture || '' } : null);
    }
    function forget() {
      access = null; save(null); changed();
      return setMe(null);
    }

    // ---------- talking to the engine ----------
    // Sign-in as the panel does it: refresh token first, then the player key. The engine rotates refresh tokens, and both read the
    // store fresh before each refresh, so the panel and this session can share one account on one page.
    // One sign-in at a time: calls made together wait for the same answer (a second refresh would spend the rotated token).
    var signing = null;
    function token() {
      if (access) return Promise.resolve(access);
      if (!signing) signing = signInNow().then(function (t) { signing = null; return t; }, function (e) { signing = null; throw e; });
      return signing;
    }
    function signInNow() {
      var acc = saved();
      if (!acc) return Promise.resolve(null);
      var post = function (path, b) { return send('POST', path, b, null); };
      var first = acc.refreshToken ? post('/v1/auth/refresh', { refreshToken: acc.refreshToken }) : Promise.resolve({ status: 401 });
      return first.then(function (r) { return r.status === 200 || !acc.playerKey ? r : post('/v1/auth/player-key', { playerKey: acc.playerKey }); })
        .then(function (r) {
          if (r.status === 200) { access = r.body.accessToken; save({ playerKey: acc.playerKey, refreshToken: r.body.refreshToken || acc.refreshToken }); return access; }
          if (r.status === 429) throw { status: 429, code: 'rate_limited', message: TOO_MANY };   // the engine's sign-in limit, not a lost connection
          var code = r.body && r.body.error && r.body.error.code;
          if (code === 'account_deleted' || code === 'bad_player_key') forget();
          return null;
        });
    }
    function send(method, path, body, auth) {
      var headers = { 'X-App': app, 'X-Client': client };
      if (device) headers['X-Device'] = device;
      if (auth) headers.Authorization = 'Bearer ' + auth;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      return root.fetch(base + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
        .catch(function () { throw { status: 0, code: 'network', message: 'No connection. Try again when you are online.' }; })
        .then(function (res) {
          return res.text().then(function (t) { var b = null; try { b = t ? JSON.parse(t) : null; } catch (e) { b = null; } return { status: res.status, body: b }; });
        });
    }
    // ---------- shared reads ----------
    // A GET asked again within SHARE_MS gets the same answer; a failed one is not kept. Any change (POST, PATCH, DELETE) clears all.
    function shared(key, ask) {
      var now = Date.now(), hit = reads[key];
      if (hit && now - hit.at < SHARE_MS) return hit.answer;
      var answer = ask();
      reads[key] = { at: now, answer: answer };
      answer.then(null, function () { if (reads[key] && reads[key].answer === answer) delete reads[key]; });
      return answer;
    }
    function changed() { reads = {}; }

    // An engine call as this player. Rejects with the engine's error; a 401 once gets a fresh token; 410 forgets the account here.
    function request(method, path, body, retried) {
      if (method === 'GET' && !retried) return shared('GET ' + path, function () { return ask(method, path, body, false); });
      changed();
      return ask(method, path, body, retried);
    }
    function ask(method, path, body, retried) {
      return ready.then(token).then(function (t) { return send(method, path, body, t); }).then(function (r) {
        var e = (r.body && r.body.error) || {};
        if (r.status >= 200 && r.status < 300) return r.body || {};
        if (r.status === 401 && !retried && e.code === 'not_signed_in') { access = null; return ask(method, path, body, true); }
        if (r.status === 410 && e.code === 'account_deleted') forget();
        if (r.status === 429) throw { status: 429, code: e.code || 'rate_limited', message: SIGN_IN_PATH.test(path) ? TOO_MANY : BUSY, body: r.body };
        throw { status: r.status, code: e.code || 'http_' + r.status, message: e.message || 'Try again in a moment.', body: r.body };
      });
    }
    // An answer that carries the player (PATCH /v1/me answers it whole; others under .me) updates everyone
    function took(ans) { var m = ans && (ans.me || (ans.profile ? ans : null)); if (m) setMe(m); return ans; }

    // ---------- the calls ----------
    var api = {
      ready: ready,
      get storage() { return store; },
      me: function () { return me; },
      hasAccount: function () { return !!(store && saved()); },
      // Is <appId> on this account? me.apps lists every way in (a link from either side, a code, the same email there). Dec 27.
      isLinked: function (appId) { return !!(me && Array.isArray(me.apps) && me.apps.some(function (a) { return a && a.app === appId; })); },
      // The engine panel's fetch on a page that has this session (its opts.fetch): the panel's own sign-in (POST /v1/auth/refresh
      // or /v1/auth/player-key) waits for this session's one sign-in instead of sending its own, so an app open refreshes the
      // saved account once, not two or three times at once (Dec 28: the extra refreshes spent the network's sign-in allowance).
      // An answer of 401 to a call made with this session's token drops that token, so the panel's retry signs in afresh.
      authFetch: function (url, init) {
        var m = init && init.method, u = String(url);
        if (m === 'POST' && /\/v1\/auth\/(refresh|player-key)$/.test(u)) {
          return token().then(function (t) {
            var acc = saved() || {};
            var b = t ? { accessToken: t, refreshToken: acc.refreshToken } : { error: { code: 'not_signed_in' } };
            return new root.Response(JSON.stringify(b), { status: t ? 200 : 401, headers: { 'Content-Type': 'application/json' } });
          }, function (e) {
            var b = { error: { code: e.code || 'network', message: e.message } };
            if (e.status === 0) throw e;
            return new root.Response(JSON.stringify(b), { status: e.status || 503, headers: { 'Content-Type': 'application/json' } });
          });
        }
        var sent = init && init.headers && init.headers.Authorization;
        var go = function () {
          return root.fetch(url, init).then(function (res) {
            if (res.status === 401 && access && sent === 'Bearer ' + access) access = null;
            return res;
          });
        };
        if (m && m !== 'GET') { changed(); return go(); }
        // The panel's reads share with this session's for SHARE_MS too: the kept answer is read once, and each caller gets its own copy
        var key = 'PANEL ' + u + ' ' + (sent || '');
        var kept = shared(key, function () {
          return go().then(function (res) {
            return res.text().then(function (t) { return { ok: res.ok, status: res.status, text: t, type: res.headers.get('Content-Type') || 'application/json' }; });
          });
        });
        return kept.then(function (c) {
          if (!c.ok && reads[key] && reads[key].answer === kept) delete reads[key];   // an error answers the callers already waiting, never a later one
          return new root.Response(c.text, { status: c.status, headers: { 'Content-Type': c.type } });
        });
      },
      subscribe: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
      setMe: setMe,
      forget: forget,
      refresh: function () { return ready.then(function () { return api.hasAccount() ? request('GET', '/v1/me').then(took) : null; }); },
      // A new player on this phone ("Play for points")
      startPlayer: function () { return request('POST', '/v1/players', {}).then(function (b) { keep(b); return took(b); }); },
      // The account service's 60-second token (liquidity/account/sign-in.js): this phone signs in to that account. confirm: bring
      // this phone's own points along (answered { ok: false, preview } first when it has some).
      signInWithAccount: function (accountToken, confirm) {
        var body = { token: accountToken }; if (confirm) body.confirm = true;
        return request('POST', '/v1/auth/account', body).then(function (b) { keep(b); took(b); return { ok: true }; }, function (e) {
          if (e.status === 0 || e.status === 429) throw e;
          return { ok: false, code: e.code, preview: e.body && e.body.error && e.body.error.preview || null };
        });
      },
      redeemCode: function (code) { return request('POST', '/v1/link/redeem', { code: String(code || '').trim() }).then(function (b) { keep(b); return took(b); }); },
      setBoards: function (on, name) { var b = { onLeaderboards: !!on }; if (name) b.name = name; return request('PATCH', '/v1/me', b).then(took); },
      setName: function (name) { return request('PATCH', '/v1/me', { name: name }).then(took); },
      linkCode: function () { return request('POST', '/v1/link/code', {}); },
      // Any other engine call a page feature needs, signed in as this account, answered as { status, body } and never thrown
      // (the points history drawer reads GET /v1/me/history through it, liquidity/points/points-history.js; Dec 30)
      call: function (method, path, body) {
        return request(method, path, body).then(function (b) { return { status: 200, body: b }; }, function (e) { return { status: e.status || 0, body: e.body || null }; });
      },
      linkToken: function (forApp) { return request('POST', '/v1/link/token', { for: forApp }); },
      // Every way into this account, for the side panel's Link another app list (engine GET /v1/me/apps): { id, app, provider,
      // signIn, canUnlink, current, device, place, lastUsedAt, linkedAt }. Unlinking one ends that app's key on this account.
      myApps: function () { return request('GET', '/v1/me/apps').then(function (b) { return (b && b.apps) || []; }); },
      unlinkApp: function (id) { return request('DELETE', '/v1/me/apps/' + encodeURIComponent(id)).then(function (b) { if (b && b.me) setMe(b.me); else api.refresh().catch(function () {}); return (b && b.apps) || null; }); },
      unlinkWallet: function (address) { return request('DELETE', '/v1/me/wallets/' + encodeURIComponent(address)).then(took); },
      setAwardWallet: function (address) {
        return (address ? request('PATCH', '/v1/me/award-wallet', { address: address }) : request('DELETE', '/v1/me/award-wallet'))
          .then(function () { return api.refresh(); });
      },
      shareCard: function (board, period) { return request('GET', '/v1/me/share-card?board=' + encodeURIComponent(board) + '&period=' + (period === 'all' ? 'all' : 'week')); },
      // The Daily Wheel (liquidity/wheel/, Dec 29): today's wheel for this player, and today's one real spin (the engine picks it)
      wheel: function () { return request('GET', '/v1/wheel'); },
      spinWheel: function () { return request('POST', '/v1/wheel/spin', {}); },
      // The daily spin reminder on or off for the account (liquidity/wheel/daily-remind.js, Dec 31: "Don't remind me")
      wheelRemind: function (on) { return request('POST', '/v1/wheel/remind', { on: !!on }); },
      deleteAccount: function () { return request('DELETE', '/v1/me').then(function (b) { forget(); return b; }); },
    };
    return api;
  }

  function webStore() {
    return {
      get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
      remove: function (k) { try { root.localStorage.removeItem(k); } catch (e) { /* nothing saved */ } },
    };
  }

  root.LiquidityPointsSession = Object.freeze({ open: open });
})(window);
