/**
 * Giddy's Blinko inside the iOS and Android apps only (never the website): the phone's own extras.
 *   - Haptics: a light tap on the phone each time the player drops a ball.
 *   - Share: a SHARE SCORE button on the game-over panel opens the phone's share sheet with the round's points.
 *   - Game Center (iPhone and iPad): signs the player in quietly, sends each round's points to the leaderboard,
 *     and the trophy on the home screen opens Game Center's leaderboard.
 *   - Keeping the account: once a player with a points account on this phone has played a few rounds, the app shows their recovery
 *     code once (selectable, with a COPY button), so they can get the account back after deleting the app or on a new phone.
 *     On a fresh install with no account it offers once to type a saved recovery code. The code is the player key, read from and
 *     saved to the phone's secure storage by native/secure-store.js; it is never logged or put in a web address.
 * mobile/build-www.js copies this file and Capacitor's own runtime (capacitor.js) into mobile/www/native/ and loads them before src/main.js.
 * It only listens to the game's public events (the `giddys-blinko` DOM event on #game, see README "Events") and answers the
 * stable `onAction` hook; it changes nothing in the game itself. Points only: nothing here touches crypto (tests/mobile.test.js checks).
 * Opened in a plain browser (no Capacitor), every call quietly does nothing.
 */
(function (root) {
  'use strict';

  // The leaderboard id must match the one created in App Store Connect (Features > Game Center > Leaderboards).
  const LEADERBOARD_ID = 'ca.giddys.blinko.points';
  const SHARE_URL = 'https://blinko.giddys.ca';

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
      onRoundForAccount();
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

  // ---- keeping the account: the recovery code ---------------------------------------------------------------------------------------
  // Plain settings only in web storage here (counts and "seen" flags). The code itself lives in the secure store (native/secure-store.js).
  const SEEN_KEY = 'giddys-blinko.app.welcomed';          // the fresh-install "Played before?" card was shown
  const ROUNDS_KEY = 'giddys-blinko.app.accountRounds';   // rounds finished on this phone while it had a points account
  const SAVED_KEY = 'giddys-blinko.app.recoverySaved';    // '1' once the player said they saved the code
  const LATER_KEY = 'giddys-blinko.app.recoveryLater';    // round count at which to ask again after LATER
  const ASK_AFTER_ROUNDS = 3;
  const ASK_AGAIN_AFTER = 5;
  const secure = () => root.BlinkoSecure || null;
  const hasAccount = () => { const s = secure(); return !!(s && s.secrets().playerKey); };
  const pref = {
    get: k => { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { root.localStorage.setItem(k, String(v)); } catch (e) { /* storage blocked: it may ask again */ } },
  };
  const roundsWithAccount = () => Number(pref.get(ROUNDS_KEY)) || 0;

  /** True when the app should show the recovery code now: a points account on this phone, a few rounds played, not saved yet. */
  function shouldShowRecovery() {
    if (!isNative || !hasAccount() || pref.get(SAVED_KEY) === '1') return false;
    const n = roundsWithAccount();
    return n >= Math.max(ASK_AFTER_ROUNDS, Number(pref.get(LATER_KEY)) || 0);
  }

  /** True on a fresh install with no account: offer once to type a saved recovery code. */
  function shouldOfferRestore() {
    return isNative && !!secure() && secure().available && !hasAccount() && pref.get(SEEN_KEY) !== '1' && roundsWithAccount() === 0;
  }

  // A small dialog drawn over the game in the share button's colours. Taps inside never reach the game.
  function dialog({ title, lines, code, input, buttons }) {
    return new Promise(resolve => {
      const shade = document.createElement('div');
      Object.assign(shade.style, { position: 'fixed', inset: '0', zIndex: '40', background: 'rgba(5, 2, 12, 0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'].forEach(t => shade.addEventListener(t, e => e.stopPropagation()));
      const box = document.createElement('div');
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-label', title);
      Object.assign(box.style, { maxWidth: '420px', width: '100%', background: '#0b0616', border: '2px solid #ffe9a8', borderRadius: '18px', padding: '20px', color: '#fff6dc', font: '15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' });
      const h = document.createElement('div');
      h.textContent = title;
      Object.assign(h.style, { font: 'bold 19px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', color: '#ffe9a8', marginBottom: '10px' });
      box.appendChild(h);
      (lines || []).forEach(t => { const p = document.createElement('p'); p.textContent = t; p.style.margin = '0 0 10px'; box.appendChild(p); });
      let field = null;
      if (code) {
        field = document.createElement('div');
        field.textContent = code;
        field.setAttribute('aria-label', 'Your recovery code');
        Object.assign(
          field.style,
          { userSelect: 'all', WebkitUserSelect: 'all', wordBreak: 'break-all', font: '15px/1.4 ui-monospace, Menlo, Consolas, monospace', background: 'rgba(255, 233, 168, 0.1)', border: '1px solid rgba(255, 233, 168, 0.5)', borderRadius: '10px', padding: '10px 12px', margin: '4px 0 12px' },
        );
        box.appendChild(field);
      } else if (input) {
        field = document.createElement('input');
        field.type = 'text';
        field.placeholder = input;
        field.setAttribute('aria-label', input);
        ['autocapitalize', 'autocorrect', 'spellcheck', 'autocomplete'].forEach(a => field.setAttribute(a, 'off'));
        Object.assign(field.style, { width: '100%', boxSizing: 'border-box', font: '15px/1.4 ui-monospace, Menlo, Consolas, monospace', background: '#1a1030', color: '#fff6dc', border: '1px solid #ffe9a8', borderRadius: '10px', padding: '10px 12px', margin: '4px 0 12px' });
        box.appendChild(field);
      }
      const row = document.createElement('div');
      Object.assign(row.style, { display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'flex-end' });
      const close = value => { shade.remove(); resolve({ value, typed: input && field ? field.value : null }); };
      (buttons || []).forEach(b => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = b.label;
        Object.assign(
          btn.style,
          { padding: '9px 18px', borderRadius: '999px', border: '2px solid #ffe9a8', background: b.main ? '#ffe9a8' : 'transparent', color: b.main ? '#0b0616' : '#ffe9a8', font: 'bold 14px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', letterSpacing: '0.05em', touchAction: 'manipulation' },
        );
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (b.onTap) { b.onTap(btn, field); return; }
          close(b.value);
        });
        row.appendChild(btn);
      });
      box.appendChild(row);
      shade.appendChild(box);
      document.body.appendChild(shade);
      if (field && input) setTimeout(() => field.focus(), 50);
    });
  }

  function copyText(text, field) {
    const done = () => true;
    if (root.navigator && root.navigator.clipboard && typeof root.navigator.clipboard.writeText === 'function') {
      return root.navigator.clipboard.writeText(text).then(done, () => selectField(field));
    }
    return Promise.resolve(selectField(field));
  }
  function selectField(field) {
    try {
      const range = document.createRange();
      range.selectNodeContents(field);
      const sel = root.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      return !!(document.execCommand && document.execCommand('copy'));
    } catch (e) { return false; }
  }

  async function showRecovery() {
    const code = secure() && secure().secrets().playerKey;
    if (!code) return;
    const { value } = await dialog({
      title: 'Keep your account',
      lines: [
        'Sign in to keep your account: save this recovery code somewhere safe, like your password manager.',
        "Your points and unlocks are tied to this phone. If you delete the app or get a new phone, this code is how you get them back. Anyone with the code can use your account, so don't share it.",
      ],
      code,
      buttons: [
        { label: 'COPY', onTap: (btn, field) => copyText(code, field).then(ok => { btn.textContent = ok ? 'COPIED' : 'SELECT AND COPY'; }) },
        { label: 'LATER', value: 'later' },
        { label: 'I SAVED IT', value: 'saved', main: true },
      ],
    });
    if (value === 'saved') pref.set(SAVED_KEY, '1');
    else pref.set(LATER_KEY, roundsWithAccount() + ASK_AGAIN_AFTER);
  }

  const engineBase = () => {
    const cfg = root.GBlinko && root.GBlinko.CONFIG && root.GBlinko.CONFIG.engine;
    return cfg && cfg.url ? String(cfg.url).replace(/\/+$/, '') : '';
  };

  /** Check a typed recovery code with the points engine, then keep it in the secure store. Resolves 'ok', 'bad' or 'offline'. */
  async function restoreFromCode(typed) {
    const key = String(typed || '').trim();
    if (key.length < 16 || key.length > 256 || /\s/.test(key)) return 'bad';
    const base = engineBase();
    if (!base || typeof root.fetch !== 'function') return 'offline';
    let res;
    try {
      res = await root.fetch(base + '/v1/auth/player-key', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': 'blinko', 'X-Client': platform }, body: JSON.stringify({ playerKey: key }) });
    } catch (e) { return 'offline'; }
    if (!res.ok) return res.status >= 500 ? 'offline' : 'bad';
    let body = null;
    try { body = await res.json(); } catch (e) { body = null; }
    const saved = await secure().saveSecrets({ playerKey: (body && body.playerKey) || key, refreshToken: body && body.refreshToken });
    await secure().whenWritten();
    return saved ? 'ok' : 'offline';
  }

  async function offerRestore() {
    pref.set(SEEN_KEY, '1');
    const first = await dialog({
      title: 'Played before?',
      lines: ['If you saved a recovery code, type it to get your points and unlocks back.'],
      buttons: [{ label: 'ENTER CODE', value: 'code' }, { label: 'PLAY', value: 'play', main: true }],
    });
    if (first.value !== 'code') return;
    for (;;) {
      const r = await dialog({ title: 'Enter your recovery code', lines: [], input: 'Recovery code', buttons: [{ label: 'CANCEL', value: 'cancel' }, { label: 'RESTORE', value: 'go', main: true }] });
      if (r.value !== 'go') return;
      const result = await restoreFromCode(r.typed);
      if (result === 'ok') { root.location.reload(); return; }
      const again = await dialog({
        title: result === 'bad' ? 'Code not recognised' : 'No connection',
        lines: [result === 'bad' ? 'Check the code and try again. It is the long code you saved, not a 6-letter link code.' : 'Try again when you are online.'],
        buttons: [{ label: 'CANCEL', value: 'cancel' }, { label: 'TRY AGAIN', value: 'again', main: true }],
      });
      if (again.value !== 'again') return;
    }
  }

  function onRoundForAccount() { if (hasAccount()) pref.set(ROUNDS_KEY, roundsWithAccount() + 1); }

  if (isNative && secure() && !root.__blinkoNoAutoPrompt /* mobile/tests only */) {
    secure().ready.then(() => setTimeout(() => {
      if (shouldOfferRestore()) offerRestore();
      else if (shouldShowRecovery()) showRecovery();
    }, 1500));
  }

  root.BlinkoNative = {
    isNative,
    platform,
    recovery: { shouldShowRecovery, shouldOfferRestore, showRecovery, offerRestore, restoreFromCode },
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
