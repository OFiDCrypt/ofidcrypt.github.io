/**
 * LOAD ERROR: what the player sees when the game cannot finish loading (no signal, a slow connection, a missing picture).
 * Without it the game would start with pieces missing. The page is plain HTML/CSS over the game's element, in the same look as the
 * Liquidity intro, so it works even when Phaser itself never got going.
 *
 *   GB.LoadError.describe(info, online) -> { title, body, detail }   (the words; pure, tested)
 *   GB.LoadError.show(element, info, onRetry) -> { remove() }       (draws the screen with a TRY AGAIN button)
 *   GB.LoadError.watch(bridge, env) -> { stop() }                   (watches a starting game: failed files, no signal, too slow)
 *
 * Retry reloads the page (a phone that was offline needs a fresh start anyway). When the signal comes back by itself the page
 * retries on its own. A host app can handle it instead with the mount option onLoadFail(info): return true and the game draws nothing.
 */
(function (GB) {
  'use strict';

  const CSS = `
.gble{position:absolute;inset:0;z-index:60;background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;padding:32px;text-align:center;font-family:Jost,"Helvetica Neue",Arial,sans-serif;color:#d9cfb4;background:radial-gradient(120% 80% at 50% 55%,#120e05 0%,#000 70%)}
.gble *{box-sizing:border-box}
.gble svg{width:min(26vw,15vh,150px);height:auto;opacity:.85}
.gble h1{margin:6px 0 0;font-size:clamp(20px,6vw,34px);font-weight:700;letter-spacing:.08em;color:#e8c766}
.gble p{margin:0;max-width:30em;font-size:clamp(14px,3.8vw,18px);line-height:1.45;color:#b9ae92}
.gble small{display:block;max-width:30em;font-size:12px;color:#7d7560;word-break:break-word}
.gble button{margin-top:10px;min-width:210px;padding:15px 30px;border:2px solid #f5c542;border-radius:999px;background:#2d2a20;color:#f5c542;font:700 16px Jost,"Helvetica Neue",Arial,sans-serif;letter-spacing:.2em;padding-left:calc(30px + .2em);cursor:pointer}
.gble button:active{background:#f5c542;color:#1a0f33}`;

  const MARK = `<svg viewBox="0 0 200 200" aria-hidden="true"><rect x="12" y="12" width="176" height="176" rx="50" fill="#2d2a20" stroke="#c9a24a" stroke-width="5"/>
<text x="100" y="128" text-anchor="middle" font-family="Jost,Arial,sans-serif" font-weight="700" font-size="92" fill="#e8c767">LQ</text></svg>`;

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const LoadError = GB.LoadError = {
    /** The words. info.reason: 'offline' | 'slow' | 'files' (pieces failed to arrive); info.files: the names that failed. */
    describe(info, online) {
      info = info || {};
      const files = (info.files || []).map(String);
      const detail = files.length ? `Could not load ${files.length} file${files.length === 1 ? '' : 's'}: ${files.slice(0, 3).join(', ')}${files.length > 3 ? ', ...' : ''}` : '';
      if (info.reason === 'offline' || online === false) return { title: "YOU'RE OFFLINE", body: "Giddy's Blinko needs a connection to load. Check your signal or Wi-Fi, then try again.", detail };
      if (info.reason === 'slow') return { title: 'TAKING TOO LONG', body: 'The connection is slow, so the game has not finished loading. Try again, or move to a stronger signal.', detail };
      return { title: "CAN'T REACH THE GAME", body: 'Some of the game did not arrive. Check your connection, then try again.', detail };
    },

    show(element, info, onRetry) {
      if (typeof document === 'undefined' || !element) return { remove() {} };
      if (!document.getElementById('gble-style')) { const st = document.createElement('style'); st.id = 'gble-style'; st.textContent = CSS; document.head.appendChild(st); }
      if (GB.Splash && GB.Splash.fonts) GB.Splash.fonts();   // Jost from the game's own files (it may show before the splash has played)
      if (getComputedStyle(element).position === 'static') element.style.position = 'relative';
      const text = LoadError.describe(info, typeof navigator !== 'undefined' ? navigator.onLine : true);
      const root = document.createElement('div');
      root.className = 'gble'; root.setAttribute('role', 'alert');
      root.innerHTML = `${MARK}<h1>${esc(text.title)}</h1><p>${esc(text.body)}</p><button type="button">TRY AGAIN</button>${text.detail ? `<small>${esc(text.detail)}</small>` : ''}`;
      root.querySelector('button').addEventListener('click', () => { if (typeof onRetry === 'function') onRetry(); });
      element.appendChild(root);
      return { remove() { root.remove(); } };
    },

    /**
     * Watches the start of a game. `bridge` has whenReady (the home screen is drawn) and whenFailed (files that did not load).
     * env (for tests): { timeoutMs, isOnline(), setTimer, clearTimer, listen(name, fn), show(info) }.
     * Returns { stop() }. Calls env.show(info) at most once.
     */
    watch(bridge, env) {
      env = env || {};
      const setT = env.setTimer || setTimeout, clearT = env.clearTimer || clearTimeout;
      const isOnline = env.isOnline || (() => typeof navigator === 'undefined' || navigator.onLine !== false);
      const listen =
        env.listen ||
        ((name, fn) => {
          if (typeof addEventListener === 'function') addEventListener(name, fn);
          return () => {
            if (typeof removeEventListener === 'function') removeEventListener(name, fn);
          };
        });
      let done = false, shown = false;
      const unlisten = [];
      const stop = () => { done = true; clearT(timer); unlisten.forEach(fn => fn && fn()); };
      const fail = info => { if (done || shown) return; shown = true; clearT(timer); if (env.show) env.show(info); };
      const timer = setT(() => fail({ reason: isOnline() ? 'slow' : 'offline' }), env.timeoutMs || GB.CONFIG.loadTimeoutMs || 25000);
      Promise.resolve(bridge.whenReady).then(() => { if (!shown) stop(); });
      Promise.resolve(bridge.whenFailed).then(info => fail(Object.assign({ reason: isOnline() ? 'files' : 'offline' }, info || {})));
      unlisten.push(listen('offline', () => fail({ reason: 'offline' })));
      return { stop, retryWhenOnline: fn => { unlisten.push(listen('online', () => { if (shown && typeof fn === 'function') fn(); })); } };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
