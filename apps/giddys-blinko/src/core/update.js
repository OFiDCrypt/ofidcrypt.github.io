/**
 * UPDATE CHECK: tells a player that a newer build is out, so nobody has to remove and re-add the Home Screen shortcut.
 * It reads GB.BUILD out of the live src/config.js (fetched fresh with ?ping=, which sw.js sends straight to the network),
 * compares it with the build that is running, and tells the host (env.show), which shows it on the drawers' footer card (view/footerCard.js); its arrows reload the page.
 * Checks run when the game opens, when it comes back to the front, when the phone comes back online, and every few minutes.
 * It is never shown while a round is being played (isBusy), and appears on the next check after the round ends.
 *
 *   GB.UpdateCheck.parseBuild(text) -> number | null     (pure, tested)
 *   GB.UpdateCheck.watch(env)       -> { stop() }        env: { isBusy, show(latest), fetch, base, everyMs, listen, setTimer, clearTimer }
 */
(function (GB) {
  'use strict';

  const Update = GB.UpdateCheck = {
    /** The build number written in a config.js text ("GB.BUILD = 39;"), or null. */
    parseBuild(text) {
      const m = /GB\.BUILD\s*=\s*(\d+)/.exec(String(text || ''));
      return m ? +m[1] : null;
    },

    /** env (tests pass their own): isBusy(), show(latest) -> handle, fetch, base, everyMs, listen(name, fn), setTimer, clearTimer, running. */
    watch(env) {
      env = env || {};
      const cfg = GB.CONFIG.update || {};
      const doFetch = env.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      const running = env.running || GB.BUILD;
      const every = env.everyMs || cfg.everyMs || 300000;
      const setT = env.setTimer || setTimeout, clearT = env.clearTimer || clearTimeout;
      const listen =
        env.listen ||
        ((name, fn, target) => {
          const t =
            target === 'document'
              ? typeof document !== 'undefined'
                ? document
                : null
              : typeof addEventListener === 'function'
                ? globalThis
                : null;
          if (t) t.addEventListener(name, fn);
          return () => {
            if (t) t.removeEventListener(name, fn);
          };
        });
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
        if (env.isBusy && env.isBusy()) return;   // never during a round; the next check after it shows it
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
