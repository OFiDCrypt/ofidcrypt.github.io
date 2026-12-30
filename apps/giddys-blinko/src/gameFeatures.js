/**
 * GAME FEATURES from the admin panel (Madden, Dec 29: "Add the plinko game and world builder to a feature toggle for testing"; "We can enable
 * that for testers cause we have the switch already"). The points engine keeps one switch per feature, off, testers or everyone, set on
 * admin.giddys.ca (Testing > Game tests). This file only reads them, for the parts of the game that follow a switch:
 *
 *   'plinko-bonus'        the Plinko bonus round after a game (src/plinkoBonus.js, 1 in 39)
 *   'plinko-every-round'  Plinko after every counted round, with prizes that count (src/plinkoBonus.js, the engine's src/plinko.js)
 *   'builder'             the world builder's crane button under the trophy (view/menuTopBar.js)
 *
 *   GB.GameFeatures.use(api)      engineHost's api ({ request, me }): reads the switches now and again a little later (the sign-in may still be on its way)
 *   GB.GameFeatures.refresh()     reads them again: GET /v1/me/features when signed in ({ on: [ids], tester }), else GET /v1/features (everyone only)
 *   GB.GameFeatures.on(id)        true or false once read, null when never read (no engine, or no answer yet): callers then keep their own default
 *   GB.GameFeatures.onChange(fn)  fn() after every read that changed something
 *
 * The last answer is kept on the phone (KEY), so a game offline goes by the switches as last read. Nothing here changes a switch.
 */
(function (GB) {
  'use strict';

  const KEY = 'giddys-blinko-features';
  let api = null, known = null, listeners = [], busy = null;   // known: { on: [ids], tester, at } or null
  try { const raw = globalThis.localStorage && globalThis.localStorage.getItem(KEY); if (raw) known = JSON.parse(raw); } catch (e) { /* unreadable: read again */ }

  const signedIn = () => { try { const m = api && api.me && api.me(); return !!(m && m.profile && m.profile.id); } catch (e) { return false; } };
  function keep(next) {
    const before = JSON.stringify(known && { on: known.on, tester: known.tester });
    known = next;
    try { if (globalThis.localStorage) globalThis.localStorage.setItem(KEY, JSON.stringify(known)); } catch (e) { /* private mode */ }
    if (JSON.stringify({ on: known.on, tester: known.tester }) !== before) listeners.forEach(fn => { try { fn(); } catch (e) { /* one listener's fault */ } });
  }

  let lastAsk = 0, lastWho = null;
  function refresh() {
    if (!api || typeof api.request !== 'function') return Promise.resolve(known);
    if (busy) return busy;
    const who = signedIn() ? 'me' : 'guest';   // asked at most every 5 seconds, unless the player just signed in or out
    if (who === lastWho && Date.now() - lastAsk < 5000) return Promise.resolve(known);
    lastAsk = Date.now(); lastWho = who;
    const ask = signedIn()
      ? api.request('GET', '/v1/me/features').then(r => ({ on: Array.isArray(r.on) ? r.on.map(String) : [], tester: r.tester === true }))
      : api.request('GET', '/v1/features', undefined, { auth: false }).then(r => ({ on: Object.keys(r.features || {}).filter(k => r.features[k] === 'everyone'), tester: false }));
    busy = ask.then(v => { keep(Object.assign(v, { at: Date.now() })); return known; }, () => known).finally(() => { busy = null; });
    return busy;
  }

  function use(engineApi) {
    api = engineApi || null;
    if (!api) return;
    refresh();
    // the account is often still signing in at load: read once more when it has had time, so a tester's own switches are used from the first round
    if (typeof setTimeout === 'function') { setTimeout(refresh, 4000); setTimeout(refresh, 15000); }
    if (typeof document !== 'undefined' && document && document.addEventListener) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  }

  const on = id => (known && Array.isArray(known.on) ? known.on.includes(id) : null);
  const onChange = fn => { if (typeof fn === 'function') listeners.push(fn); };

  GB.GameFeatures = { use, refresh, on, onChange, tester: () => !!(known && known.tester), _set: v => keep(v), _reset: () => { api = null; known = null; listeners = []; } };
})(globalThis.GBlinko = globalThis.GBlinko || {});
