/* Giddy's Leaderboard page (leaderboard.html): mounts the points engine's panel (liquidity-panel.js, a copy kept unchanged)
   for the website, the same way the Giddy's Shop app's Points tab does, with this browser's storage.
   The header's account chip (liquidity/account-chip.js) follows the player: a named player shows as signed in.
   Draft: sign-in here is the panel's own (Guest until named, codes from another app). When the site's sign-in is plugged in,
   it goes in auth: { getToken } below and calls LiquidityAccount.set itself; nothing else on the page changes. */
(function (root) {
  'use strict';
  root.LiquidityPanel.mount(root.document.getElementById('points'), {
    engine: root.GIDDYS_SERVERS.points,
    app: 'giddys-shop',
    client: 'web',
    device: 'Website',
    title: 'Your points',
    sections: ['account', 'boards', 'apps', 'share'],
    linkApps: [{ app: 'blinko', name: 'Giddy\u2019s Blinko', open: function (token) { root.location.href = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token); } }],
    onChange: function (me) {
      var p = me && me.profile;
      if (root.LiquidityAccount) root.LiquidityAccount.set(p && !p.guest ? { name: p.name, picture: p.picture } : null);
    },
  });
})(window);
