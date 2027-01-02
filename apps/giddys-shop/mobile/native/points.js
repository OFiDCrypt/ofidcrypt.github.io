/**
 * Giddy's Shop app: the Points tab (native/points.html), where the leaderboards, stats and the rest of the account live.
 * Mounts the points engine's panel (liquidity/points/liquidity-panel.js) as the app "giddys-shop" on the app's one points session
 * (native/points-session.js): the same account and the same secure store as the side panel, so a sign-in, a new name or a
 * deleted account in either shows in both. The session also sets the header's account picture.
 * Signing in lives in the side panel (Madden, Dec 27: "leaderboard is not the primary place to sign in, unless you are a new
 * player"). The line above the panel (drawWho) says where this phone stands:
 *   no account on this phone    Sign in with email, which opens the side panel's sign-in
 *   signed in with an email     "Signed in as <name>", the points history clock (Dec 30) and Account, which opens the side panel (Madden, Dec 29: "The sign in with
 *                               email button on leaderboard should instead show signed in as [account] if the user is already
 *                               signed in from the account slider")
 *   a player with no email yet  nothing: the panel's own account card and the side panel's Save your progress cover it
 * "Link Giddy's Blinko" opens Blinko with a link token (the Blinko app takes https://blinko.giddys.ca/#link=TOKEN), in the Blinko app
 * when it is on the phone (native/blinko-handoff.js, Dec 29). Once Blinko is on
 * this account, the panel greys it out as "Blinko linked" (Madden, Dec 27), from the player the session kept and checked at app start.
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
      fetch: session.authFetch,   // the panel's sign-in waits for the session's, so an app open refreshes the saved account once (team 2's 6233b19)
      sections: ['account', 'boards', 'share'],   // Linked apps live at the bottom of the side panel's Link another app (Madden, Jan 2), as in Blinko
      onChange: (me) => { echo = true; session.setMe(me); echo = false; shown = who(); },
      onAccountDeleted: () => session.forget(),
      linkApps: [{
        app: 'blinko',
        name: 'Giddy\u2019s Blinko',
        short: 'Blinko',   // the greyed button reads "Blinko linked"
        open: (token) => {
          const url = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token);
          if (root.GiddysBlinkoHandoff) { root.GiddysBlinkoHandoff.open(url); return; }   // the Blinko app when it's on the phone (Dec 29)
          if (browser) browser.open({ url }).catch(() => {}); else root.location.href = url;
        },
      }],
    });
  }

  // ---- points history (Madden, Dec 30: "move the points history to leaderboard/account and keep wallet on chain records") ----
  // A round clock button beside "Signed in as" opens liquidity/points/points-history.js (the shared history drawer), read through
  // this app's one session (session.call). The same button and drawer as the website's Leaderboard. Loaded on the first tap.
  let history = null;
  function historyButton() {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'hist-btn';
    b.title = 'Points history';
    b.setAttribute('aria-label', 'Points history');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
    b.addEventListener('click', () => {
      (history ? Promise.resolve(history) : import('/liquidity/points/points-history.js').then((m) => (history = m.createPointsHistory({ call: session.call }))))
        .then((h) => h.open());
    });
    return b;
  }

  // ---- the line above the panel: the way in, or who is signed in (states in the header note) ----
  // The website's Leaderboard shows the same "Signed in as" row (liquidity/points/site-board.js), in the same panel classes.
  const panelApi = () => root.LiquiditySidePanel || {};
  // Signed in with an email: the engine lists the account service among the player's ways in (as account-panel.js hasEmail)
  const hasEmail = (m) => !!(m && Array.isArray(m.apps) && m.apps.some((a) => a && a.provider === 'account'));
  const whoLine = doc.createElement('section');
  whoLine.className = 'lq-panel points-who';
  whoLine.setAttribute('aria-label', 'Sign in');
  target.before(whoLine);

  function drawWho() {
    const me = session.me(), p = me && me.profile;
    if (session.hasAccount() && hasEmail(me)) {
      const named = p && !p.guest && p.name;
      const line = doc.createElement('span');
      line.className = 'points-who-name';
      line.append('Signed in', named ? ' as ' : '');
      if (named) { const b = doc.createElement('b'); b.textContent = p.name; line.append(b); }
      const end = doc.createElement('span');
      end.className = 'points-who-end';
      end.append(historyButton());
      if (panelApi().openAccount) {   // the side panel (Android for now): Account opens it on the account part
        const open = doc.createElement('button');
        open.type = 'button';
        open.className = 'lq-link';
        open.textContent = 'Account';
        open.addEventListener('click', () => panelApi().openAccount());
        end.append(open);
      }
      const row = doc.createElement('div');
      row.className = 'lq-card lq-row lq-between points-who-row';
      row.append(line, end);
      whoLine.replaceChildren(row);
      whoLine.hidden = false;
    } else if (!session.hasAccount() && panelApi().signIn) {
      const signIn = doc.createElement('button');
      signIn.type = 'button';
      signIn.className = 'btn btn-primary points-sign-in';
      signIn.textContent = 'Sign in with email';
      signIn.addEventListener('click', () => panelApi().signIn());
      whoLine.replaceChildren(signIn);
      whoLine.hidden = false;
    } else {
      whoLine.replaceChildren();
      whoLine.hidden = true;
    }
  }

  // The account changed outside the panel (the side panel signed in, renamed, signed out or deleted): another account is mounted
  // afresh, the same account is asked again
  session.subscribe(() => {
    if (history && !(session.hasAccount() && hasEmail(session.me()))) history.reset();   // signed out: the drawer forgets its rows
    drawWho();
    if (echo) return;
    if (who() !== shown) { panel.destroy(); mount(); } else panel.refresh();
  });

  mount();
  drawWho();
  root.addEventListener('load', drawWho);   // the side panel's module loads after this script
})(window);
