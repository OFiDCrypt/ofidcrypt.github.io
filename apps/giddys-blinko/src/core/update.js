/**
 * UPDATE CHECK: tells a player that a newer build is out, so nobody has to remove and re-add the Home Screen shortcut.
 * It reads GB.BUILD out of the live src/config.js (fetched fresh with ?ping=, which sw.js sends straight to the network),
 * compares it with the build that is running, and shows a small "NEW VERSION · UPDATE" banner. UPDATE reloads the page.
 * Checks run when the game opens, when it comes back to the front, when the phone comes back online, and every few minutes.
 * The banner never shows while a round is being played (isBusy), and appears on the next check after the round ends.
 *
 *   GB.UpdateCheck.parseBuild(text) -> number | null     (pure, tested)
 *   GB.UpdateCheck.watch(env)       -> { stop() }        env: { isBusy, show(latest), fetch, base, everyMs, listen, setTimer, clearTimer }
 *   GB.UpdateCheck.show(element, latest, onUpdate) -> { remove() }
 */
(function (GB) {
  'use strict';

  const CSS = `
.gbup{position:absolute;left:50%;bottom:max(8px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:55;display:flex;align-items:center;gap:12px;padding:8px 8px 8px 16px;border:2px solid #f5c542;border-radius:999px;background:#2d2a20;color:#d8d0ee;font:700 13px Jost,"Helvetica Neue",Arial,sans-serif;letter-spacing:.08em;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.45)}
.gbup button{border:0;border-radius:999px;padding:8px 16px;background:#f5c542;color:#1a0f33;font:700 13px Jost,"Helvetica Neue",Arial,sans-serif;letter-spacing:.14em;cursor:pointer}`;

  const Update = GB.UpdateCheck = {
    /** The build number written in a config.js text ("GB.BUILD = 39;"), or null. */
    parseBuild(text) {
      const m = /GB\.BUILD\s*=\s*(\d+)/.exec(String(text || ''));
      return m ? +m[1] : null;
    },

    show(element, latest, onUpdate) {
      if (typeof document === 'undefined' || !element) return { remove() {} };
      if (!document.getElementById('gbup-style')) { const st = document.createElement('style'); st.id = 'gbup-style'; st.textContent = CSS; document.head.appendChild(st); }
      if (getComputedStyle(element).position === 'static') element.style.position = 'relative';
      const root = document.createElement('div');
      root.className = 'gbup'; root.setAttribute('role', 'status');
      root.innerHTML = '<span>NEW VERSION</span><button type="button">UPDATE</button>';
      root.querySelector('button').addEventListener('click', () => { if (typeof onUpdate === 'function') onUpdate(); });
      element.appendChild(root);
      return { remove() { root.remove(); } };
    },

    /** env (tests pass their own): isBusy(), show(latest) -> handle, fetch, base, everyMs, listen(name, fn), setTimer, clearTimer, running. */
    watch(env) {
      env = env || {};
      const cfg = GB.CONFIG.update || {};
      const doFetch = env.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      const running = env.running || GB.BUILD;
      const every = env.everyMs || cfg.everyMs || 300000;
      const setT = env.setTimer || setTimeout, clearT = env.clearTimer || clearTimeout;
      const listen = env.listen || ((name, fn, target) => { const t = target === 'document' ? (typeof document !== 'undefined' ? document : null) : (typeof addEventListener === 'function' ? globalThis : null); if (t) t.addEventListener(name, fn); return () => { if (t) t.removeEventListener(name, fn); }; });
      let timer = null, stopped = false, shown = null, latest = null;

      const check = async () => {
        if (stopped || !doFetch) return null;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
        try {
          const url = `${env.base || ''}src/config.js?ping=${Date.now()}`;
          const res = await doFetch(url, { cache: 'no-store' });
          if (!res || !res.ok) return null;
          const build = Update.parseBuild(await res.text());
          if (build && build > running) latest = build;
        } catch (e) { /* no signal or the site is busy: try again later */ }
        present();
        return latest;
      };
      const present = () => {
        if (stopped || !latest || shown) return;
        if (env.isBusy && env.isBusy()) return;   // never during a round; the next check after it shows the banner
        shown = env.show ? env.show(latest) : null;
      };
      const again = () => { timer = setT(() => { check().then(() => { if (!stopped) again(); }); }, every); };

      const offs = [
        listen('visibilitychange', () => { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') check(); }, 'document'),
        listen('online', () => check()),
        listen('pageshow', () => check()),
      ];
      check(); again();
      return { check, stop() { stopped = true; clearT(timer); offs.forEach(f => f && f()); if (shown && shown.remove) shown.remove(); } };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
