/**
 * Giddy's Shop app only: the app's one points engine session (liquidity/points/session.js), opened once on every page so the side
 * panel, Settings and the Points tab share one account. build-www.js loads it in each page's <head> after native/secure-kv.js,
 * assets/js/site/servers.js and liquidity/points/session.js. The account (player key and refresh token) lives in the phone's
 * secure storage (native/secure-kv.js), under the same key the Points tab's panel has always used.
 *
 *   window.GiddysShopPoints   the session: me(), subscribe(fn), refresh(), and the account calls (session.js)
 */
(function (root) {
  'use strict';
  const APP = 'giddys-shop';
  const S = root.LiquidityPointsSession, servers = root.GIDDYS_SERVERS, secure = root.GiddysShopSecure;
  if (!S || !servers || !secure) return;   // a page without the shared files: the Points tab and panel keep their own ways
  const platform = (root.GiddysShopApp && root.GiddysShopApp.platform) || 'web';
  root.GiddysShopPoints = S.open({
    engine: servers.points,
    app: APP,
    client: platform,
    device: platform === 'ios' ? 'iPhone app' : platform === 'android' ? 'Android app' : undefined,
    storage: secure.open([`lq:${APP}:account`]),
    checkAtStart: true,   // ask the engine once per app start, so Blinko linked (and the rest) is ready before Points opens
  });
})(window);
