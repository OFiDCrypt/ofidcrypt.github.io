/**
 * Ask Giddy's text box in the game: the purple CHAT button in the drawer's footer turns into it (Drawer.setMorph) when the player taps ASK A QUESTION
 * or the button, and back again once the question is sent or put away. The canvas can't take typing, so the box is a small page element laid
 * exactly over the button (Drawer.footRect, through the camera and the canvas's place on the page): a text field and the send button, in the
 * theme's colours. The send button shows the enter-key icon (Tokin, Dec 22) and has the same corner shape as the box it sits in: its corners
 * follow the box's, less the gap between them, so the two curves run side by side.
 * It fades in with the morph and out the same way (MORPH_MS). Enter or ENTER sends; Escape, or leaving it empty, puts it away.
 * An iPhone lays its keyboard over the page (Android pushes the page up by itself): while the box is up, the shared core's watchKeyboard says how far
 * the box is covered and the game (its page element) and the box move up together by that much, in LIFT_MS on the core curve, and back down the
 * same way. opts.rest() (game units, optional) is the line that should sit right on the keyboard's top (the chat: the footer card's top border, the
 * card fading out meanwhile); without it the box's bottom sits 8 px above. onLift(px, { k, seenTop, open }) tells the chat: k = page pixels per game unit, seenTop = the top of what can be seen in game units
 * (iOS may also scroll the page itself), open = a keyboard is up. onFocus(true/false) says when the cursor is in the box (Asking...).
 *
 *   const box = GB.ChatInput.open({ scene, rect: () => drawer.footRect(), colours: { field, ink, line, acc, onAcc }, placeholder, max, send,
 *                                   onSend: text => ..., onClose: () => ... });
 *   box.close();
 */
(function (GB) {
  'use strict';

  const FADE_MS = 220, CURVE = 'cubic-bezier(.2,.8,.2,1)';
  const GAP_PX = 4;   // between the send button and the box's edge
  const LIFT_MS = 320;   // the game and the box moving up above an iPhone's keyboard, and back
  const KEY_MARGIN_PX = 8;   // the box's bottom above a keyboard when the caller gives no rest line
  // The enter (return) key: a line down from the top right, then left to an arrowhead.
  const ENTER_ICON =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 5v7a3 3 0 0 1-3 3H6"/><path d="M10 11l-4 4 4 4"/></svg>';

  /** A point in the scene's world -> the page (CSS pixels), and how many page pixels one game unit is. */
  function toPage(scene, x, y, bounds) {
    const cam = scene.cameras && scene.cameras.main, wv = cam && cam.worldView, sc = scene.scale, b = bounds || (sc && sc.canvasBounds);
    if (!cam || !wv || !b || !sc.width) return { x, y, k: 1 };
    const kx = b.width / sc.width, ky = b.height / sc.height, zoom = cam.zoom || 1;
    return { x: b.x + (x - wv.x) * zoom * kx, y: b.y + (y - wv.y) * zoom * ky, k: zoom * kx };
  }

  function open(opts) {
    const doc = globalThis.document, scene = opts.scene;
    if (!doc || !doc.body) return null;
    const c = opts.colours || {};
    const style = (el, css) => { Object.assign(el.style, css); return el; };
    const form = style(doc.createElement('form'), { position: 'fixed', zIndex: '45', display: 'flex', alignItems: 'center', gap: '6px', boxSizing: 'border-box',
      padding: `0 ${GAP_PX}px 0 12px`, margin: '0', opacity: '0', transition: `opacity ${FADE_MS}ms ${CURVE}` });
    const input = style(doc.createElement('input'), { flex: '1', minWidth: '0', height: '100%', border: '0', outline: 'none', background: 'transparent', color: c.ink || '#ffffff',
      font: '16px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', padding: '0' });
    input.type = 'text'; input.maxLength = opts.max || 500; input.placeholder = opts.placeholder || ''; input.autocomplete = 'off'; input.spellcheck = true; input.autocapitalize = 'sentences';
    input.value = opts.value || '';   // what was typed before it was put away comes back
    input.setAttribute('aria-label', opts.placeholder || 'Question');
    const go = style(doc.createElement('button'), { flex: 'none', border: '0', padding: '0', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: c.acc || '#7b5bd6', color: c.onAcc || '#ffffff', cursor: 'pointer' });
    go.type = 'submit'; go.innerHTML = ENTER_ICON; go.setAttribute('aria-label', opts.send || 'Send'); go.title = opts.send || 'Send';
    form.appendChild(input); form.appendChild(go);

    let gone = false, lift = 0, kNow = 1;
    const page = scene.game && scene.game.canvas && scene.game.canvas.parentElement;   // the game's own element (#game): it moves up with the box
    const moved = [page, form].filter(Boolean);
    moved.forEach(el => { el.style.transition = (el === form ? `opacity ${FADE_MS}ms ${CURVE}, ` : '') + `transform ${LIFT_MS}ms ${CURVE}`; });
    // The canvas's place on the page with no lift, measured fresh every time (Phaser's own copy can be old: the browser's bars, or the game fitting
    // itself again, move it), with the page element's lift as it is this moment (the move may still be under way) taken back out.
    const canvas = scene.game && scene.game.canvas;
    const moving = () => {
      try {
        const t = page && globalThis.getComputedStyle ? globalThis.getComputedStyle(page).transform : '';
        const m = /matrix\(([^)]+)\)/.exec(t || '');
        return m ? parseFloat(m[1].split(',')[5]) || 0 : 0;
      } catch (e) { return 0; }
    };
    const bounds = () => {
      const b = scene.scale && scene.scale.canvasBounds;
      if (!canvas || !canvas.getBoundingClientRect || !b) return b;
      const r = canvas.getBoundingClientRect();
      return { x: r.left, y: r.top - moving(), width: r.width || b.width, height: r.height || b.height };
    };
    let bottom = 0, view = { top: 0, keyboard: 0 };
    const setLift = (px, seen = view) => {
      view = seen || view;
      const b = bounds();   // before the move
      if (px !== lift) { lift = px; moved.forEach(el => { el.style.transform = px ? `translateY(${-px}px)` : ''; }); }
      if (!opts.onLift) return;
      // where the top of what can be seen is, in game units: iOS may also have scrolled the page (view.top) besides the lift
      const cam = scene.cameras && scene.cameras.main, wv = cam && cam.worldView;
      const seenTop = b && wv ? (Number(wv.y) || 0) + (view.top + px - b.y) / kNow : 0;
      opts.onLift(px, { k: kNow, seenTop, open: !!view.open });
    };
    const place = () => {
      const r = opts.rect(), b = bounds(), a = toPage(scene, r.x, r.y, b), k = kNow = a.k;
      // what has to stay in view above a keyboard, with no lift: opts.rest() (game units) sits right on the keyboard's top, or else the box's bottom 8 px above it
      bottom = opts.rest ? toPage(scene, r.x, opts.rest(), b).y : a.y + r.h * k + KEY_MARGIN_PX;
      style(form, { left: a.x + 'px', top: a.y + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
      const h = Math.max(24, r.h * k - 2 * GAP_PX), radius = Math.max(0, (r.r || 0) * k - GAP_PX);   // the box's corners, less the gap: the same shape inside it
      style(go, { height: h + 'px', width: Math.round(h * 1.4) + 'px', borderRadius: Math.min(radius, h / 2) + 'px' });
    };
    const win = globalThis;
    const Core = globalThis.GiddyChatCore;
    let keys = null;
    function close() {
      if (gone) return;
      gone = true;
      if (keys) keys.stop();   // back down the same way
      else if (lift) setLift(0);
      if (opts.onFocus) opts.onFocus(false);
      if (win.removeEventListener) win.removeEventListener('resize', replace);
      if (scene.scale && scene.scale.off) scene.scale.off('resize', replace);
      form.style.opacity = '0';   // fades out as the button comes back
      setTimeout(() => { if (form.parentNode) form.parentNode.removeChild(form); }, FADE_MS + 40);
      const left = String(input.value || '');
      try { input.blur(); } catch (e) { /* gone */ }
      if (opts.onClose) opts.onClose(left);
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = String(input.value || '').trim();
      if (!text) { close(); return; }
      input.value = '';
      if (opts.onSend) opts.onSend(text);
      close();
    });
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });   // typing never reaches the game's own keys
    input.addEventListener('focus', () => { if (opts.onFocus) opts.onFocus(true); });
    input.addEventListener('blur', () => { if (!gone && opts.onFocus) opts.onFocus(false); });
    input.addEventListener('blur', () => setTimeout(() => { if (!gone && !String(input.value || '').trim() && doc.activeElement !== go) close(); }, 0));   // tapped away with nothing typed: put away
    ['pointerdown', 'touchstart', 'mousedown'].forEach(t => form.addEventListener(t, e => e.stopPropagation()));   // the game under it gets no touches
    place();
    doc.body.appendChild(form);
    const replace = () => { place(); if (keys) keys.check(); };   // the window or the game changed size: place it again and look at the keyboard again
    if (win.addEventListener) win.addEventListener('resize', replace);
    if (scene.scale && scene.scale.on) scene.scale.on('resize', replace);
    void form.offsetWidth;   // the starting look is drawn first, so the fade animates
    form.style.opacity = '1';
    input.focus();   // inside the tap that opened it, so the phone shows its keyboard
    if (Core && Core.watchKeyboard) keys = Core.watchKeyboard({ bottom: () => { place(); return bottom; }, onLift: setLift, margin: 0, win });
    return { close, form, input, place, setLift, refresh: () => { if (!gone) replace(); }, get lift() { return lift; }, get open() { return !gone; } };
  }

  GB.ChatInput = { open, toPage, FADE_MS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
