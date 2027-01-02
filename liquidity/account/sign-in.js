/* Liquidity sign-in: the site's one door to the account service (GIDDYS_SERVERS.accounts, team 2's main sign-in).
   To change how people sign in (his own server later, or the points engine's fallback under /accounts), swap this file or the
   address in assets/js/site/servers.js; pages only call these:

     LiquiditySignIn.emailStart(email)                 emails a 6-digit code
     LiquiditySignIn.emailVerify(email, code)          -> { accessToken, refreshToken, ... } (an account session, kept only in memory)
     LiquiditySignIn.refresh(refreshToken)             -> a new { accessToken, refreshToken } (the old refresh token stops working)
     LiquiditySignIn.engineToken(accessToken)          -> the 60-second token the points engine takes (POST /v1/auth/account)
     LiquiditySignIn.signOut(accessToken)              ends the account session (the points engine keeps its own)
     LiquiditySignIn.signOutAll(accessToken)           ends every session of the account, on every app and phone
     LiquiditySignIn.handoffNew(accessToken, app)      -> { code } good once for 2 minutes, for another of our sites
     LiquiditySignIn.handoff(code)                     -> an account session for that code (Google sign-in and #acct= use it)
     LiquiditySignIn.request(method, path, body, token) any other account-service call (the profile: liquidity/account/session.js)

   Failures reject with { status, code, message } (status 0: no connection). Same calls as Giddy's Blinko (engineHost.js). */
(function (root) {
  'use strict';
  if (root.LiquiditySignIn) return;
  var APP = 'giddys';   // this site's name on the account service
  var base = function () { return String((root.GIDDYS_SERVERS && root.GIDDYS_SERVERS.accounts) || '').replace(/\/+$/, ''); };

  function call(method, path, body, token) {
    if (!base()) return Promise.reject({ status: 0, code: 'no_service', message: 'Sign-in is not set up here.' });
    var headers = { 'Content-Type': 'application/json', 'X-App': APP, 'X-Client': 'web' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return root.fetch(base() + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .catch(function () { throw { status: 0, code: 'network', message: 'No connection. Try again when you are online.' }; })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (json) {
          if (res.ok) return json || {};
          var e = (json && json.error) || {};
          throw { status: res.status, code: e.code || 'http_' + res.status, message: e.message || 'Try again in a moment.' };
        });
      });
  }

  root.LiquiditySignIn = {
    emailStart: function (email) { return call('POST', '/v1/auth/email/start', { email: email }); },
    emailVerify: function (email, code) { return call('POST', '/v1/auth/email/verify', { email: email, code: String(code).replace(/\D/g, '') }); },
    refresh: function (refreshToken) { return call('POST', '/v1/auth/refresh', { refreshToken: refreshToken }); },
    engineToken: function (accessToken) { return call('POST', '/v1/engine/token', {}, accessToken).then(function (r) { return r.token; }); },
    signOut: function (accessToken) { return call('POST', '/v1/auth/signout', {}, accessToken); },
    signOutAll: function (accessToken) { return call('POST', '/v1/auth/signout-all', {}, accessToken); },
    handoffNew: function (accessToken, app) { return call('POST', '/v1/auth/handoff/new', { app: app || APP }, accessToken); },
    handoff: function (code) { return call('POST', '/v1/auth/handoff', { code: code }); },
    request: call,
  };
})(window);
