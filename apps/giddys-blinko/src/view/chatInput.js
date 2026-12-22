/**
 * Ask Giddy's text box in the game: the purple CHAT button in the drawer's footer turns into it (Drawer.setMorph) when the player taps ASK A QUESTION
 * or the button, and back again once the question is sent or put away. The canvas can't take typing, so the box is a small page element laid
 * exactly over the button (Drawer.footRect, through the camera and the canvas's place on the page): a text field and ENTER, in the theme's colours.
 * It fades in with the morph and out the same way (MORPH_MS). Enter or ENTER sends; Escape, or leaving it empty, puts it away.
 *
 *   const box = GB.ChatInput.open({ scene, rect: () => drawer.footRect(), colours: { field, ink, line, acc, onAcc }, placeholder, max, send,
 *                                   onSend: text => ..., onClose: () => ... });
 *   box.close();
 */
(function (GB) {
  'use strict';

  const FADE_MS = 220, CURVE = 'cubic-bezier(.2,.8,.2,1)';

  /** A point in the scene's world -> the page (CSS pixels), and how many page pixels one game unit is. */
  function toPage(scene, x, y) {
    const cam = scene.cameras && scene.cameras.main, wv = cam && cam.worldView, sc = scene.scale, b = sc && sc.canvasBounds;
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
      padding: '0 4px 0 12px', margin: '0', opacity: '0', transition: `opacity ${FADE_MS}ms ${CURVE}` });
    const input = style(doc.createElement('input'), { flex: '1', minWidth: '0', height: '100%', border: '0', outline: 'none', background: 'transparent', color: c.ink || '#ffffff',
      font: '16px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', padding: '0' });
    input.type = 'text'; input.maxLength = opts.max || 500; input.placeholder = opts.placeholder || ''; input.autocomplete = 'off'; input.spellcheck = true; input.autocapitalize = 'sentences';
    input.setAttribute('aria-label', opts.placeholder || 'Question');
    const go = style(doc.createElement('button'), { flex: 'none', border: '0', borderRadius: '8px', padding: '0 12px', background: c.acc || '#7b5bd6', color: c.onAcc || '#ffffff',
      font: 'bold 13px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', letterSpacing: '.06em', cursor: 'pointer' });
    go.type = 'submit'; go.textContent = opts.send || 'ENTER';
    form.appendChild(input); form.appendChild(go);

    let gone = false;
    const place = () => {
      const r = opts.rect(), a = toPage(scene, r.x, r.y), k = a.k;
      style(form, { left: a.x + 'px', top: a.y + 'px', width: r.w * k + 'px', height: r.h * k + 'px' });
      go.style.height = Math.max(24, r.h * k - 10) + 'px';
    };
    const win = globalThis;
    function close() {
      if (gone) return;
      gone = true;
      if (win.removeEventListener) win.removeEventListener('resize', place);
      form.style.opacity = '0';   // fades out as the button comes back
      setTimeout(() => { if (form.parentNode) form.parentNode.removeChild(form); }, FADE_MS + 40);
      try { input.blur(); } catch (e) { /* gone */ }
      if (opts.onClose) opts.onClose();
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
    input.addEventListener('blur', () => setTimeout(() => { if (!gone && !String(input.value || '').trim() && doc.activeElement !== go) close(); }, 0));   // tapped away with nothing typed: put away
    ['pointerdown', 'touchstart', 'mousedown'].forEach(t => form.addEventListener(t, e => e.stopPropagation()));   // the game under it gets no touches
    place();
    doc.body.appendChild(form);
    if (win.addEventListener) win.addEventListener('resize', place);
    void form.offsetWidth;   // the starting look is drawn first, so the fade animates
    form.style.opacity = '1';
    input.focus();   // inside the tap that opened it, so the phone shows its keyboard
    return { close, form, input, place, get open() { return !gone; } };
  }

  GB.ChatInput = { open, toPage, FADE_MS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
