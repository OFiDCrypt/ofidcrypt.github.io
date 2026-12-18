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
  function watch(element, { win = globalThis, refresh, pause, resume, lock = true, changed, look } = {}) {
    const watchHooks = { changed };
    const doc = win.document;
    const timers = [];
    let card = null, held = false, gone = false, leaveTimer = null;

    // While the "turn upright" card is up nothing is re-measured: resizing the big sideways picture under the card made the turn stutter on a phone.
    const remeasure = () => { if (!gone && !held && refresh) refresh(); };
    const settle = () => {
      remeasure();
      if (win.requestAnimationFrame) win.requestAnimationFrame(remeasure);
      SETTLE_MS.forEach(ms => timers.push((win.setTimeout || setTimeout).call(win, () => { remeasure(); update(); }, ms)));
    };

    const later = (f, ms) => (win.setTimeout || setTimeout).call(win, f, ms);
    function showCard() {
      if (!doc) return;
      if (leaveTimer !== null) { (win.clearTimeout || clearTimeout).call(win, leaveTimer); leaveTimer = null; }
      if (card) { card.style.transition = 'none'; card.style.opacity = '1'; return; }   // turned sideways again while it was still fading out
      // The Liquidity UI look (core note, Dec 18, 2026): the Gold palette in light or dark to match the phone, Arial, a bold first line then the detail.
      const dark = !!(win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches);
      const legacy = typeof look === 'function' && look() === 'legacy';   // Blinko Legacy: the original purple menus
      const c = legacy ? { bg: '#120a24', ink: '#ffffff', mut: '#d8d0ee', line: '#f5c542' }
        : dark ? { bg: '#17160f', ink: '#f6e7a8', mut: '#b9ac6a', line: '#6b6130' } : { bg: '#f9e9a5', ink: '#161616', mut: '#5b5320', line: '#2b2b2b' };
      card = doc.createElement('div');
      card.className = 'gb-turn';
      card.style.cssText = `position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:${c.bg};color:${c.ink};font:16px/1.35 Arial,Helvetica,sans-serif;text-align:center;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));opacity:0;transition:opacity 160ms ease-out`;
      card.innerHTML = `<div style="font-size:54px;transform:rotate(-90deg);margin-bottom:6px">&#128241;</div><div style="font-size:20px;font-weight:700">Turn your phone upright</div><div style="color:${c.mut};max-width:260px">Giddy's Blinko plays in portrait. Turn it back and your game carries on.</div>`;
      (doc.body || element).appendChild(card);
      later(() => { if (card) card.style.opacity = '1'; }, 16);
    }
    function removeCard() { if (card && card.parentNode) card.parentNode.removeChild(card); card = null; leaveTimer = null; }
    /** Upright again: the card keeps covering the game while it re-measures (a phone reports its new size late), then fades away, so the game never shows half-fitted. */
    function hideCard(instant) {
      if (!card) return;
      if (instant || !win.requestAnimationFrame) { removeCard(); return; }
      if (leaveTimer !== null) return;
      leaveTimer = later(() => {
        if (!card) return;
        card.style.transition = 'opacity 320ms ease-in-out'; card.style.opacity = '0';
        leaveTimer = later(removeCard, 360);
      }, 520);
    }

    /** Shows or hides the card and holds or releases the game, to match how the phone is held right now. */
    function update() {
      if (gone) return;
      const side = sideways(win);
      if (side && !held) { held = true; showCard(); if (pause) pause(); }
      else if (!side && held) { held = false; hideCard(); if (resume) resume(); settle(); }
    }

    const onChange = () => { update(); settle(); if (watchHooks.changed) watchHooks.changed(); };   // decide held or not first, so a sideways turn never re-measures the game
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
        hideCard(true);
      },
    };
  }

  GB.Viewport = { watch, sideways };
})(globalThis.GBlinko = globalThis.GBlinko || {});
