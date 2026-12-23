/**
 * Ask Giddy's human check, a removable plug-in for the shared chat core (src/chat/chatCore.js). No game parts, no app words.
 *
 * Team 2's server (giddy-key-swaps) can ask for a Cloudflare Turnstile token with each question: GET <chat>/config answers
 * turnstile: { required, siteKey, action }. Only when required is true does the core ask this plug-in for a token, and only then is Cloudflare's
 * script loaded (once). While required is false, or when this file is left out, nothing here runs and questions go as before.
 *
 *   const token = await GiddyTurnstile.token({ siteKey, action });   // one fresh token per question (tokens work once); rejects when none comes
 *   GiddyTurnstile.reset();                                          // after each answer, so the next question gets a new token
 *
 * The widget sits in a small box at the bottom of the page and stays hidden unless Cloudflare needs the person to tick it (interaction-only),
 * so most questions show nothing extra. Loaded by a script tag (the game) or as an import for its side effect (the site): either way it sets
 * globalThis.GiddyTurnstile.
 */
(function (root) {
  'use strict';

  const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  const LOAD_MS = 15000;    // Cloudflare's script must load within this long
  const TOKEN_MS = 45000;   // a token must come within this long (it can wait on the person ticking the box)

  let loading = null, box = null, widget = null, widgetFor = '', waiting = null;

  const doc = () => root.document || null;

  /** Cloudflare's script, loaded once, only when a token is first needed. Resolves the turnstile object. */
  function load() {
    if (root.turnstile && root.turnstile.render) return Promise.resolve(root.turnstile);
    if (loading) return loading;
    const d = doc();
    if (!d) return Promise.reject(new Error('no page'));
    loading = new Promise((resolve, reject) => {
      const s = d.createElement('script');
      s.src = SCRIPT_URL;
      s.async = true;
      s.defer = true;
      const clock = (root.setTimeout || setTimeout)(() => fail(new Error('turnstile load timeout')), LOAD_MS);
      function fail(e) { (root.clearTimeout || clearTimeout)(clock); loading = null; reject(e); }
      s.onload = () => { (root.clearTimeout || clearTimeout)(clock); root.turnstile && root.turnstile.render ? resolve(root.turnstile) : fail(new Error('no turnstile')); };
      s.onerror = () => fail(new Error('turnstile load failed'));
      d.head.appendChild(s);
    });
    return loading;
  }

  /** The box the widget lives in: bottom centre, over everything, empty (so invisible) until Cloudflare shows its tick box. */
  function holder() {
    if (box) return box;
    const d = doc();
    box = d.createElement('div');
    box.className = 'lq-human-check';
    box.setAttribute('aria-live', 'polite');
    box.style.cssText = 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom, 0px) + 96px);transform:translateX(-50%);z-index:2147483000;';
    d.body.appendChild(box);
    return box;
  }

  function settle(fn, value) { const w = waiting; waiting = null; if (w) { (root.clearTimeout || clearTimeout)(w.clock); w[fn](value); } }

  /** One fresh token for siteKey and action. */
  async function token({ siteKey, action }) {
    if (!siteKey) throw new Error('no site key');
    const ts = await load();
    const key = `${siteKey}|${action || ''}`;
    if (widget === null || widgetFor !== key) {
      if (widget !== null) { try { ts.remove(widget); } catch (e) { /* already gone */ } }
      widget = ts.render(holder(), {
        sitekey: siteKey, action: action || undefined, appearance: 'interaction-only', execution: 'execute', theme: 'auto',
        callback: t => settle('resolve', t),
        'error-callback': () => settle('reject', new Error('turnstile error')),
        'expired-callback': () => { /* a token is asked for per question, so an expired one is never used */ },
        'timeout-callback': () => settle('reject', new Error('turnstile timeout')),
      });
      widgetFor = key;
    } else {
      try { ts.reset(widget); } catch (e) { /* a fresh render follows next time */ }
    }
    if (waiting) settle('reject', new Error('replaced'));
    const got = new Promise((resolve, reject) => {
      waiting = { resolve, reject, clock: (root.setTimeout || setTimeout)(() => settle('reject', new Error('turnstile timeout')), TOKEN_MS) };
    });
    ts.execute(widget);
    return got;
  }

  /** Ready for the next question: the widget's used token is dropped. */
  function reset() {
    if (widget === null || !root.turnstile) return;
    try { root.turnstile.reset(widget); } catch (e) { /* nothing to reset */ }
  }

  root.GiddyTurnstile = { token, reset, SCRIPT_URL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
