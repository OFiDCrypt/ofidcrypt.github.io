/**
 * LIQUIDITY DESKTOP: one shared way for a phone-shaped Liquidity UI app to sit well on a computer (Tokin, Dec 26: "Start the desktop pass" and
 * "Are the graphical improvements for modern processors? looks a bit shit at the moment"). Like LiquidityLoading it knows nothing about any one
 * app: no app words, no app ids. An app passes in its own sizes, pictures, word swaps and key actions.
 *
 *   LiquidityDesktop.computer(win)                  true on a computer: a mouse or trackpad that hovers, and not a phone app's own web view
 *   LiquidityDesktop.res({ boxW, boxH, unitsW, unitsH, dpr, max })   the canvas density that matches how big the app is really shown
 *   LiquidityDesktop.wording(pairs)                 a function that swaps touch words for computer words: [['Tap the sky', 'Click the sky'], ...]
 *   LiquidityDesktop.sides(doc, el, o)              the empty space beside the app filled with a soft, blurred copy of its scene
 *                                                   -> { show(image, color), destroy() }; o = { blur, dim, fadeMs }
 *   LiquidityDesktop.keys(win, onKey)               keyboard play: onKey(name, event) for Space, Enter and the arrow keys; returns stop()
 *
 * Why apps looked soft on a computer: the canvas was drawn at the screen's pixel density, which is about 1 on most monitors, so a 360-unit-wide
 * app was drawn 360 pixels wide and stretched 1.5 to 2 times to fill the window. res() draws it at the size it is shown instead (up to max).
 *
 * A plug-in: an app checks for LiquidityDesktop before using it, so removing this file leaves the phone layout exactly as before on every screen.
 * Phones never take any of these paths (computer() is false for touch screens and phone apps).
 */
(function (root) {
  'use strict';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const KEYS = Object.freeze({ ' ': 'space', Spacebar: 'space', Enter: 'enter', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' });

  /** True on a computer: the main pointer hovers and is precise (mouse, trackpad), and this is not a phone app's own web view (Capacitor). */
  function computer(win) {
    try {
      const C = win && win.Capacitor;
      if (C && typeof C.isNativePlatform === 'function' && C.isNativePlatform()) return false;
      return !!(win && typeof win.matchMedia === 'function' && win.matchMedia('(hover: hover) and (pointer: fine)').matches);
    } catch (e) { return false; }
  }

  /**
   * The canvas density for an app of unitsW x unitsH fitted into a boxW x boxH box (CSS pixels) on a screen of density dpr: how many real
   * pixels each app unit covers once it is fitted, rounded up (a hair over a whole number stays on it), between 1 and max.
   */
  function res({ boxW, boxH, unitsW, unitsH, dpr = 1, max = 3 }) {
    if (!(boxW > 0 && boxH > 0 && unitsW > 0 && unitsH > 0)) return clamp(Math.ceil(dpr || 1), 1, max);
    const shown = Math.min(boxW / unitsW, boxH / unitsH) * (dpr > 0 ? dpr : 1);
    return clamp(Math.ceil(shown - 0.05), 1, max);
  }

  /** A function that swaps each `from` for its `to` in a text (every place it appears). Anything that is not text comes back as it was. */
  function wording(pairs) {
    const list = (pairs || []).filter(p => Array.isArray(p) && typeof p[0] === 'string' && p[0] && typeof p[1] === 'string');
    return text => (typeof text === 'string' ? list.reduce((s, [from, to]) => s.split(from).join(to), text) : text);
  }

  /** True while the person is typing (a text box, a text area, editable text), when keys belong to the box. */
  function typing(doc) {
    const el = doc && doc.activeElement;
    if (!el || !el.tagName) return false;
    const tag = String(el.tagName).toLowerCase();
    if (tag === 'textarea' || el.isContentEditable === true) return true;
    return tag === 'input' && !/^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/i.test(el.type || 'text');
  }

  /**
   * Keyboard play. onKey('space' | 'enter' | 'left' | 'right' | 'up' | 'down', event) runs on a key press (held keys don't repeat), except while
   * the person types or a page dialog (aria-modal) is open, which keep their own keys. onKey returns true when it used the key: the page then
   * doesn't scroll or press a focused button. Returns stop().
   */
  function keys(win, onKey) {
    if (!win || typeof win.addEventListener !== 'function') return () => {};
    const doc = win.document;
    const on = e => {
      const name = KEYS[e.key];
      if (!name || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (typing(doc) || (doc && doc.querySelector && doc.querySelector('[aria-modal="true"]'))) return;
      if (onKey(name, e) === true && typeof e.preventDefault === 'function') e.preventDefault();
    };
    win.addEventListener('keydown', on);
    return () => win.removeEventListener('keydown', on);
  }

  const SIDES_CSS = `
.lq-desk-sides{position:fixed;inset:0;overflow:hidden;pointer-events:none}
.lq-desk-sides i{position:absolute;inset:-6%;background-position:center;background-size:cover;opacity:0;transition:opacity var(--lq-desk-fade,600ms) ease}
.lq-desk-sides i.on{opacity:1}
.lq-desk-sides b{position:absolute;inset:0;background:radial-gradient(ellipse 60% 120% at 50% 50%,rgba(0,0,0,0) 30%,rgba(0,0,0,.55) 100%)}
`;

  /**
   * Fill the space beside a centred app with a soft copy of its scene: the picture blurred, dimmed and a little larger than the window, with a
   * light vignette, behind the app (inserted just before `el`, which must be drawn over the page and have a see-through background). show()
   * crossfades to another picture once it has loaded, so nothing pops in; a colour stands in until then (or when there is no picture).
   */
  function sides(doc, el, { blur = 18, dim = 0.45, fadeMs = 600 } = {}) {
    if (!doc || !el || !el.parentNode || typeof doc.createElement !== 'function') return { show() {}, destroy() {} };
    if (!doc.getElementById('lq-desk-style')) {
      const s = doc.createElement('style'); s.id = 'lq-desk-style'; s.textContent = SIDES_CSS; (doc.head || doc.body).appendChild(s);
    }
    const box = doc.createElement('div');
    box.className = 'lq-desk-sides'; box.setAttribute('aria-hidden', 'true');
    box.style.setProperty('--lq-desk-fade', `${fadeMs}ms`);
    const layers = [doc.createElement('i'), doc.createElement('i')];
    layers.forEach(l => { l.style.filter = `blur(${blur}px) brightness(${dim})`; box.appendChild(l); });
    box.appendChild(doc.createElement('b'));
    el.parentNode.insertBefore(box, el);
    let front = 0, wanted = null;
    return {
      show(image, color) {
        if (color) box.style.backgroundColor = color;
        wanted = image || null;
        if (!image) { layers.forEach(l => l.classList.remove('on')); return; }
        const swap = () => {
          if (wanted !== image) return;   // another pick came first
          const next = layers[1 - front];
          next.style.backgroundImage = `url("${String(image).replace(/"/g, '%22')}")`;
          next.classList.add('on'); layers[front].classList.remove('on');
          front = 1 - front;
        };
        const Img = doc.defaultView && doc.defaultView.Image;
        if (typeof Img !== 'function') { swap(); return; }
        const probe = new Img(); probe.onload = swap; probe.onerror = () => {}; probe.src = image;   // the picture fades in only once it is here
      },
      destroy() { if (box.parentNode) box.parentNode.removeChild(box); },
    };
  }

  root.LiquidityDesktop = { computer, res, wording, keys, sides, typing };
})(typeof globalThis !== 'undefined' ? globalThis : this);
