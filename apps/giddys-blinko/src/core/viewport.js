/**
 * Keeps the game the right size and the right way up.
 *
 * 1. Re-measure: a phone reports its new size a moment AFTER it rotates, so measuring once leaves the picture small. We measure
 *    again on every size change and a few times just after a rotation, and whenever the game's own box changes size.
 * 2. Portrait only: asks the phone to lock to portrait (Android allows this in full screen or an installed app; iPhone never does).
 *    Where the lock is refused, a touch device held sideways shows "Turn your phone upright" and the game waits underneath.
 *    Computers and mouse-driven screens are never blocked.
 * Plain DOM, no Phaser: the host passes in what to measure and what to pause.
 */
(function (GB) {
  'use strict';

  const SETTLE_MS = [60, 160, 320, 650, 1200, 2200, 3600];   // follow-up measurements after a rotation (an iPhone shortcut app can report its new size more than a second late)

  /** True when a touch screen is held sideways (wider than tall). `win` is the window (a stand-in in tests). */
  function sideways(win) {
    const touch = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    return touch && win.innerWidth > win.innerHeight;
  }

  /**
   * watch(element, { win, refresh, pause, resume }) -> { remeasure, update, destroy }
   *   refresh: re-measures the game.  pause / resume: hold the game while the "turn upright" card shows.
   */
  function watch(element, { win = globalThis, refresh, pause, resume, lock = true, changed } = {}) {
    const watchHooks = { changed };
    const doc = win.document;
    const timers = [];
    let card = null, held = false, gone = false;

    const remeasure = () => { if (!gone && refresh) refresh(); };
    const settle = () => {
      remeasure();
      if (win.requestAnimationFrame) win.requestAnimationFrame(remeasure);
      SETTLE_MS.forEach(ms => timers.push((win.setTimeout || setTimeout).call(win, () => { remeasure(); update(); }, ms)));
    };

    function showCard() {
      if (card || !doc) return;
      card = doc.createElement('div');
      card.className = 'gb-turn';
      card.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b0616;color:#f3eeff;font:600 18px/1.3 system-ui,sans-serif;text-align:center;padding:24px';
      card.innerHTML = '<div style="font-size:54px;transform:rotate(-90deg)">&#128241;</div><div>Turn your phone upright to play</div>';
      (doc.body || element).appendChild(card);
    }
    function hideCard() { if (card && card.parentNode) card.parentNode.removeChild(card); card = null; }

    /** Shows or hides the card and holds or releases the game, to match how the phone is held right now. */
    function update() {
      if (gone) return;
      const side = sideways(win);
      if (side && !held) { held = true; showCard(); if (pause) pause(); }
      else if (!side && held) { held = false; hideCard(); if (resume) resume(); settle(); }
    }

    const onChange = () => { if (win.requestAnimationFrame) { /* the first touch after a turn re-checks too (see host.js) */ } settle(); update(); if (watchHooks.changed) watchHooks.changed(); };
    const listen = (t, n, f) => { if (t && t.addEventListener) t.addEventListener(n, f); };
    const unlisten = (t, n, f) => { if (t && t.removeEventListener) t.removeEventListener(n, f); };
    listen(win, 'resize', onChange);
    listen(win, 'orientationchange', onChange);
    listen(win, 'pageshow', onChange);   // coming back to the app
    listen(doc, 'visibilitychange', () => { if (!doc.hidden) onChange(); });
    const vv = win.visualViewport;
    listen(vv, 'resize', onChange);
    let ro = null;
    if (win.ResizeObserver) { ro = new win.ResizeObserver(remeasure); ro.observe(element); }

    // Ask for a portrait lock. Refused almost everywhere outside full screen: that is fine, the card is the fallback.
    if (lock && win.screen && win.screen.orientation && win.screen.orientation.lock) {
      try { const p = win.screen.orientation.lock('portrait'); if (p && p.catch) p.catch(() => {}); } catch (e) { /* not allowed here */ }
    }

    update();
    return {
      remeasure, update, get held() { return held; },
      destroy() {
        gone = true;
        timers.forEach(t => (win.clearTimeout || clearTimeout).call(win, t));
        unlisten(win, 'resize', onChange);
        unlisten(win, 'orientationchange', onChange);
        unlisten(vv, 'resize', onChange);
        if (ro) ro.disconnect();
        hideCard();
      },
    };
  }

  GB.Viewport = { watch, sideways };
})(globalThis.GBlinko = globalThis.GBlinko || {});
