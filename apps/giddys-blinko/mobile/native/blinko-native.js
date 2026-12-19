/**
 * Giddy's Blinko inside the iOS and Android apps only (never the website): the phone's own extras.
 *   - Haptics: a light tap on the phone each time the player drops a ball.
 *   - Share: a SHARE SCORE button on the game-over panel opens the phone's share sheet with the round's points.
 *   - Game Center (iPhone and iPad): signs the player in quietly, sends each round's points to the leaderboard,
 *     and the trophy on the home screen opens Game Center's leaderboard.
 * mobile/build-www.js copies this file and Capacitor's own runtime (capacitor.js) into mobile/www/native/ and loads them before src/main.js.
 * It only listens to the game's public events (the `giddys-blinko` DOM event on #game, see README "Events") and answers the
 * stable `onAction` hook; it changes nothing in the game itself. Points only: nothing here touches crypto (tests/mobile.test.js checks).
 * Opened in a plain browser (no Capacitor), every call quietly does nothing.
 */
(function (root) {
  'use strict';

  // The leaderboard id must match the one created in App Store Connect (Features > Game Center > Leaderboards).
  const LEADERBOARD_ID = 'com.ofidcrypt.giddysblinko.points';
  const SHARE_URL = 'https://GiddysBlinko.com';

  const cap = root.Capacitor;
  const isNative = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const platform = isNative && typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'web';
  const register = root.capacitorExports && root.capacitorExports.registerPlugin;
  const plugin = name => (isNative && typeof register === 'function' ? register(name) : null);
  const Haptics = plugin('Haptics');
  const Share = plugin('Share');
  const GameCenter = platform === 'ios' ? plugin('GameCenter') : null;
  const quiet = p => { if (p && typeof p.catch === 'function') p.catch(() => {}); };

  let gameCenterReady = false;
  let shareButton = null;
  let lastRound = null;

  // Game Center: sign in without a screen when the phone already has an account; Apple shows its own small banner.
  if (GameCenter) {
    GameCenter.signIn().then(r => { gameCenterReady = !!(r && r.authenticated); }).catch(() => { gameCenterReady = false; });
  }

  function shareText(r) {
    const verb = r.status === 'won' ? 'won a round of' : 'played';
    return `I ${verb} Giddy's Blinko: ${r.points} pts, ${r.caught} caught in ${Number(r.elapsed || 0).toFixed(1)}s. Can you beat it?`;
  }

  function hideShare() { if (shareButton) shareButton.style.display = 'none'; }

  function showShare() {
    if (!Share || !lastRound) return;
    if (!shareButton) {
      shareButton = document.createElement('button');
      shareButton.type = 'button';
      shareButton.textContent = 'SHARE SCORE';
      shareButton.setAttribute('aria-label', 'Share your score');
      Object.assign(shareButton.style, {
        position: 'fixed', left: '50%', transform: 'translateX(-50%)', zIndex: '20',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 13vh)',
        padding: '10px 22px', border: '2px solid #ffe9a8', borderRadius: '999px',
        background: 'rgba(11, 6, 22, 0.82)', color: '#ffe9a8',
        font: 'bold 16px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', letterSpacing: '0.06em',
        WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation',
      });
      // The button sits over the game's "Tap to continue" panel: stop the tap here so it shares instead of continuing.
      ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(t => shareButton.addEventListener(t, e => e.stopPropagation()));
      shareButton.addEventListener('click', e => {
        e.stopPropagation();
        if (Haptics) quiet(Haptics.impact({ style: 'LIGHT' }));
        quiet(Share.share({ title: "Giddy's Blinko", text: shareText(lastRound), url: SHARE_URL, dialogTitle: 'Share your score' }));
      });
      document.body.appendChild(shareButton);
    }
    shareButton.style.display = 'block';
  }

  function onGameEvent(evt) {
    if (!evt || !evt.type) return;
    const d = evt.data || {};
    if (evt.type === 'ball_spawned' && d.source === 'player') {
      if (Haptics) quiet(Haptics.impact({ style: 'LIGHT' }));
    } else if (evt.type === 'round_started') {
      lastRound = null;
      hideShare();
    } else if (evt.type === 'round_ended') {
      lastRound = { status: d.status, points: Math.max(0, Math.round(Number(d.points) || 0)), caught: d.caught || 0, elapsed: d.elapsed || 0 };
      if (Haptics) quiet(Haptics.impact({ style: d.status === 'won' ? 'HEAVY' : 'MEDIUM' }));
      if (GameCenter && gameCenterReady) quiet(GameCenter.submitScore({ leaderboardId: LEADERBOARD_ID, score: lastRound.points }));
      // Wait for the game-over panel to fade in before the button appears.
      setTimeout(() => { if (lastRound) showShare(); }, 900);
    }
  }

  function attach() {
    const el = document.getElementById('game');
    if (!el) return;
    el.addEventListener('giddys-blinko', e => onGameEvent(e.detail));
    // Any tap on the game itself ("Tap to continue") puts the share button away.
    el.addEventListener('pointerdown', hideShare);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach); else attach();

  root.BlinkoNative = {
    isNative,
    platform,
    /** The game's onAction hook (passed in by mobile/build-www.js). Return true only when the app handled the tap itself. */
    onAction(name) {
      if (name === 'leaderboard' && GameCenter && gameCenterReady) {
        quiet(GameCenter.showLeaderboard({ leaderboardId: LEADERBOARD_ID }));
        return true;
      }
      return false;
    },
  };
})(window);
