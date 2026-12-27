/**
 * Giddy's Shop app: the Points tab (native/points.html). Mounts the points engine's panel (liquidity/points/liquidity-panel.js)
 * as the app "giddys-shop", with this app's points account kept in the phone's secure storage (native/secure-kv.js).
 * "Link Giddy's Blinko" opens Blinko with a link token (the Blinko app takes https://blinko.giddys.ca/#link=TOKEN).
 */
(async function (root) {
  'use strict';

  const APP = 'giddys-shop';
  const cap = root.Capacitor;
  const platform = (root.GiddysShopApp && root.GiddysShopApp.platform) || 'web';
  const storage = await root.GiddysShopSecure.open([`lq:${APP}:account`]);
  const browser = cap && cap.Plugins && cap.Plugins.Browser;

  // Behind the shared loading frame (liquidity/points/panel-wait.js), the same as the website's Leaderboard, so the tab neither
  // pops in nor jumps when the engine answers
  const mount = root.LiquidityPanelWait ? root.LiquidityPanelWait.mount : root.LiquidityPanel.mount;
  // The header's account button (liquidity/core.js) shows the signed-in name; a guest shows Sign in
  const showAccount = (me) => {
    const p = me && me.profile;
    if (root.LiquidityAccount) root.LiquidityAccount.set(p && !p.guest && p.name ? { name: p.name, picture: p.picture || '' } : null);
  };

  mount(root.document.getElementById('points'), {
    engine: root.GIDDYS_SERVERS.points,
    app: APP,
    client: platform,
    device: platform === 'ios' ? 'iPhone app' : platform === 'android' ? 'Android app' : undefined,
    storage,
    sections: ['account', 'apps', 'boards', 'share'],
    onChange: showAccount,
    onAccountDeleted: () => showAccount(null),
    linkApps: [{
      app: 'blinko',
      name: 'Giddy\u2019s Blinko',
      open: (token) => {
        const url = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token);
        if (browser) browser.open({ url }).catch(() => {}); else root.location.href = url;
      },
    }],
  });
})(window);
