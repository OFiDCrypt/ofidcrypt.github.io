/**
 * Keeps the game the right size and the right way up.
 *
 * 1. Re-measure: a phone reports its new size a moment AFTER it rotates, so measuring once leaves the picture small. We measure
 *    again on every size change and a few times just after a rotation, and whenever the game's own box changes size.
 * 2. Portrait only: asks the phone to lock to portrait (Android allows this in full screen or an installed app; iPhone never does).
 *    Where the lock is refused, a touch device held sideways shows "Turn your phone upright" and the game waits underneath.
 *    Computers and mouse-driven screens are never blocked.
 * 3. Typing in a phone app: an app's own web view (Capacitor: the Android and iOS store apps) shrinks the whole page when the keyboard opens, where
 *    a browser lays the keyboard over it. Re-fitting to the short page squeezed the game to about two thirds of its width (Tokin's Android test,
 *    build 82). So in such an app, while a text box has focus, the game's box keeps its size, nothing is re-measured and the sideways card stays
 *    away; the text box's own keyboard lift (the chat core's watchKeyboard) moves it above the keyboard, as in a browser. When the box loses focus
 *    the box is let go and measured again. A browser, a home-screen copy and computers never take this path.
 * Plain DOM, no Phaser: the host passes in what to measure and what to pause.
 */
(function (GB) {
  'use strict';

  const SETTLE_MS = [60, 160, 320, 650, 1200, 2200, 3600];   // follow-up measurements after a rotation (an iPhone shortcut app can report its new size more than a second late)

  /** True inside a store app's own web view (Capacitor), where the keyboard shrinks the page. */
  function inApp(win) {
    try { const C = win.Capacitor; return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()); } catch (e) { return false; }
  }

  /** True when `el` takes typing (a text box, a text area, or editable text), so focusing it brings up the keyboard. */
  function typesText(el) {
    if (!el || !el.tagName) return false;
    const tag = String(el.tagName).toLowerCase();
    if (tag === 'textarea') return true;
    if (tag === 'input') return !/^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/i.test(el.type || 'text');
    return el.isContentEditable === true;
  }

  /**
   * True when a touch screen is held sideways. `win` is the window (a stand-in in tests).
   * The phone's own orientation decides where the browser reports it (screen.orientation, or the older window.orientation on iPhones),
   * because the page's shape can lie: a wallet app's browser and some web views shrink the page when the keyboard opens, so a phone held
   * upright looked wider than tall and showed "Turn your phone upright" over the email box (Tokin's test in a wallet browser, Dec 25).
   * While a text box has focus the card never shows. Only where neither is reported does the page's width against its height decide.
   */
  function sideways(win) {
    const touch = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    if (!touch) return false;
    const doc = win.document;
    if (doc && typesText(doc.activeElement)) return false;
    const so = win.screen && win.screen.orientation;
    if (so && typeof so.type === 'string' && so.type) return so.type.indexOf('landscape') === 0;
    if (typeof win.orientation === 'number') return Math.abs(win.orientation) === 90;
    return win.innerWidth > win.innerHeight;
  }

  /**
   * watch(element, { win, refresh, pause, resume }) -> { remeasure, update, destroy }
   *   refresh: re-measures the game.  pause / resume: hold the game while the "turn upright" card shows.
   */
  function watch(element, { win = globalThis, refresh, pause, resume, lock = true, changed, look, app = inApp(win) } = {}) {
    const watchHooks = { changed };
    const doc = win.document;
    const timers = [];
    let card = null, held = false, gone = false, leaveTimer = null, typing = false;

    // While the "turn upright" card is up nothing is re-measured: resizing the big sideways picture under the card made the turn stutter on a phone.
    // While typing in an app (3. above) nothing is re-measured either.
    const remeasure = () => { if (!gone && !held && !typing && refresh) refresh(); };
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
      if (gone || typing) return;
      const side = sideways(win);
      if (side && !held) { held = true; showCard(); if (pause) pause(); }
      else if (!side && held) { held = false; hideCard(); if (resume) resume(); settle(); }
    }

    const onChange = () => { if (typing) return; update(); settle(); if (watchHooks.changed) watchHooks.changed(); };   // decide held or not first, so a sideways turn never re-measures the game

    // 3. Typing in an app: keep the game's box at its size from just before the keyboard, and let it go (and measure again) once typing ends.
    const box = element && element.style ? element.style : null;
    const startTyping = e => {
      if (!app || typing || gone || !typesText(e && e.target)) return;
      typing = true;
      if (box) { box.width = (element.clientWidth || win.innerWidth) + 'px'; box.height = (element.clientHeight || win.innerHeight) + 'px'; }
    };
    const stopTyping = () => {
      if (!typing) return;
      // focus can move from one text box to another: let go only when nothing that types has it a moment later
      later(() => {
        if (!typing || gone || typesText(doc && doc.activeElement)) return;
        typing = false;
        if (box) { box.width = ''; box.height = ''; }
        onChange();
      }, 60);
    };
    const listen = (t, n, f) => { if (t && t.addEventListener) t.addEventListener(n, f); };
    const unlisten = (t, n, f) => { if (t && t.removeEventListener) t.removeEventListener(n, f); };
    listen(win, 'resize', onChange);
    listen(win, 'orientationchange', onChange);
    listen(win, 'pageshow', onChange);   // coming back to the app
    listen(doc, 'visibilitychange', () => { if (!doc.hidden) onChange(); });
    if (app) { listen(doc, 'focusin', startTyping); listen(doc, 'focusout', stopTyping); }
    else listen(doc, 'focusout', () => later(onChange, 80));   // a browser: once the keyboard closes, check the phone's way up again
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
      remeasure, update, get held() { return held; }, get typing() { return typing; },
      destroy() {
        gone = true;
        timers.forEach(t => (win.clearTimeout || clearTimeout).call(win, t));
        unlisten(win, 'resize', onChange);
        unlisten(win, 'orientationchange', onChange);
        unlisten(vv, 'resize', onChange);
        if (app) { unlisten(doc, 'focusin', startTyping); unlisten(doc, 'focusout', stopTyping); }
        if (ro) ro.disconnect();
        hideCard(true);
      },
    };
  }

  GB.Viewport = { watch, sideways, inApp, typesText };
})(globalThis.GBlinko = globalThis.GBlinko || {});
