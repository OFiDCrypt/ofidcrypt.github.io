/**
 * Giddy's Shop app: the Points tab (native/points.html), where the leaderboards, stats and the rest of the account live.
 * Mounts the points engine's panel (liquidity/points/liquidity-panel.js) as the app "giddys-shop" on the app's one points session
 * (native/points-session.js): the same account and the same secure store as the side panel, so a sign-in, a new name or a
 * deleted account in either shows in both. The session also sets the header's account picture.
 * Signing in lives in the side panel (Madden, Dec 27: "leaderboard is not the primary place to sign in, unless you are a new
 * player"): with no account on this phone, a Sign in with email button above the panel opens the side panel's sign-in.
 * "Link Giddy's Blinko" opens Blinko with a link token (the Blinko app takes https://blinko.giddys.ca/#link=TOKEN).
 */
(async function (root) {
  'use strict';

  const APP = 'giddys-shop';
  const doc = root.document;
  const session = root.GiddysShopPoints;
  const platform = (root.GiddysShopApp && root.GiddysShopApp.platform) || 'web';
  const browser = root.Capacitor && root.Capacitor.Plugins && root.Capacitor.Plugins.Browser;
  if (!session) return;
  await session.ready;

  // Behind the shared loading frame (liquidity/points/panel-wait.js), the same as the website's Leaderboard, so the tab neither
  // pops in nor jumps when the engine answers
  const mountPanel = root.LiquidityPanelWait ? root.LiquidityPanelWait.mount : root.LiquidityPanel.mount;
  const target = doc.getElementById('points');
  const who = () => (session.me() && session.me().profile && session.me().profile.id) || null;
  let panel = null, shown = null, echo = false;

  function mount() {
    shown = who();
    panel = mountPanel(target, {
      engine: root.GIDDYS_SERVERS.points,
      app: APP,
      client: platform,
      device: platform === 'ios' ? 'iPhone app' : platform === 'android' ? 'Android app' : undefined,
      storage: session.storage,
      fetch: session.authFetch,   // the panel's sign-in waits for the session's, so an app open refreshes the saved account once
      sections: ['account', 'apps', 'boards', 'share'],
      onChange: (me) => { echo = true; session.setMe(me); echo = false; shown = who(); },
      onAccountDeleted: () => session.forget(),
      linkApps: [{
        app: 'blinko',
        name: 'Giddy\u2019s Blinko',
        open: (token) => {
          const url = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token);
          if (browser) browser.open({ url }).catch(() => {}); else root.location.href = url;
        },
      }],
    });
  }

  // A new player's way in: the side panel's email sign-in, above the panel's own Play for points
  const signIn = doc.createElement('button');
  signIn.type = 'button';
  signIn.className = 'btn btn-primary points-sign-in';
  signIn.textContent = 'Sign in with email';
  signIn.addEventListener('click', () => { if (root.LiquiditySidePanel && root.LiquiditySidePanel.signIn) root.LiquiditySidePanel.signIn(); });
  target.before(signIn);
  // Signed in with email already: the button stays, greyed out, and says so (Madden, Dec 28); a player with no email keeps the side
  // panel's Save your progress with email, so the button stays hidden for them
  const hasEmail = () => ((session.me() && session.me().apps) || []).some((a) => a && a.provider === 'account');
  const showSignIn = () => {
    const linked = session.hasAccount() && hasEmail();
    signIn.textContent = linked ? 'Signed in' : 'Sign in with email';
    signIn.disabled = linked;
    signIn.hidden = !linked && (session.hasAccount() || !(root.LiquiditySidePanel && root.LiquiditySidePanel.signIn));
  };

  // The account changed outside the panel (the side panel signed in, renamed, signed out or deleted): another account is mounted
  // afresh, the same account is asked again
  session.subscribe(() => {
    showSignIn();
    if (echo) return;
    if (who() !== shown) { panel.destroy(); mount(); } else panel.refresh();
  });

  mount();
  showSignIn();
  root.addEventListener('load', showSignIn);   // the side panel's module loads after this script
})(window);
