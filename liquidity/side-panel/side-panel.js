/* Liquidity side panel: the signature side window, for web pages and the Giddy's Shop app (Madden, Dec 27, 2026).
   The page version of the side drawer Giddy's Blinko draws in its game (apps/giddys-blinko/src/view/drawer.js, the Liquidity UI
   core note, section 7). The game draws in game units, so the two can't share code; they share the numbers in SPEC below.
   If you change one, change the other.

   Sides: the left panel holds everything (account, reading, links); the right panel holds Settings only. One open at a time.
   This file holds no content: a panel's owner (liquidity/side-panel/giddys-panel.js) fills its body.

   What every panel gets from here:
     - sliding in from its own edge, the shade behind, and the page held still (the site's one page lock, liquidity/core.js)
     - closing by the shade, Escape, a swipe toward its own edge, or LiquiditySidePanel.closeAny() (the app's Back button)
     - an optional pull tab on the screen edge while closed (tap it, or swipe it toward the middle, to open)
     - focus moving into the panel on open and back to what opened it on close

   createSidePanel({ side, id, title, icon, lock, pullTab, onToggle }) -> { el, head, body, foot, open(from), close(), isOpen() }
     side     "left" or "right"
     id       the panel's id (its title gets id + "-title" for screen readers)
     title    the header's words; icon: an <svg> string shown before them, or ""
     lock     the name it holds the page lock under
     pullTab  true: the 7 x 150 px tab on the screen edge while closed
     onToggle called with true after it opens and false after it closes */

// ---------- the numbers (same as the game's drawer) ----------
export const SPEC = Object.freeze({
  MAX_PX: 420, WIDTH_FRACTION: 0.88,        // width: min(420 px, 88 % of the screen) (side-panel.css)
  OPEN_MS: 400, SHADE_MS: 340,              // slide and shade timing (side-panel.css)
  CLOSE_PX: 120, CLOSE_FRACTION: 0.25,      // a swipe closes past min(120 px, 25 % of the width) ...
  FLICK_PX: 30, FLICK_PX_PER_MS: 0.5,       // ... or on a flick of more than 30 px at over 0.5 px per ms
  START_PX: 8,                              // a finger must move this far before a swipe or a scroll is chosen
});

const panels = new Set();

export function createSidePanel({ side = "left", id = "lq-side-" + side, title = "", icon = "", lock = "side-panel", pullTab = false, onToggle = () => {} } = {}) {
  const shade = document.createElement("div");
  shade.className = "lq-side-shade";
  const el = document.createElement("aside");
  el.className = `lq-side lq-side--${side}`;
  el.id = id;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-labelledby", id + "-title");
  el.tabIndex = -1;
  el.innerHTML = `<header class="lq-side-head">${icon ? `<span class="lq-side-icon" aria-hidden="true">${icon}</span>` : ""}<h2 id="${id}-title"></h2></header>
    <div class="lq-side-body"></div>
    <footer class="lq-side-foot"></footer>`;
  el.querySelector("h2").textContent = title;
  document.body.append(shade, el);
  const head = el.querySelector(".lq-side-head"), body = el.querySelector(".lq-side-body"), foot = el.querySelector(".lq-side-foot");

  let tab = null;
  if (pullTab) {
    tab = document.createElement("button");
    tab.type = "button";
    tab.className = `lq-side-tab lq-side-tab--${side}`;
    tab.setAttribute("aria-label", "Open " + (title || "menu"));
    tab.setAttribute("aria-controls", id);
    document.body.append(tab);
    tab.addEventListener("click", () => api.open(tab));
    // A swipe from the edge: a drag on the tab toward the middle of the screen opens the panel too. (On Android, a swipe from the
    // very edge of the screen can be the phone's own Back gesture, so the tab is the dependable place to start one.)
    let pull = null;
    tab.addEventListener("pointerdown", (e) => { pull = { id: e.pointerId, x: e.clientX }; try { tab.setPointerCapture(e.pointerId); } catch {} });
    tab.addEventListener("pointermove", (e) => {
      if (!pull || e.pointerId !== pull.id) return;
      if ((e.clientX - pull.x) * (side === "left" ? 1 : -1) > SPEC.FLICK_PX) { pull = null; api.open(tab); }
    });
    const endPull = () => { pull = null; };
    tab.addEventListener("pointerup", endPull);
    tab.addEventListener("pointercancel", endPull);
  }

  // ---------- opening and closing ----------
  const pageLock = (on) => (window.LiquidityPageLock ? LiquidityPageLock.set(lock, on) : document.body.classList.toggle("is-locked", on));
  let isOpen = false, opener = null;
  const set = (on, from) => {
    if (on === isOpen) return;
    if (on) panels.forEach((p) => p !== api && p.close());   // one open at a time (the page lock is counted, so nothing unlocks in between)
    isOpen = on;
    el.style.transform = ""; shade.style.opacity = "";
    el.classList.toggle("open", on);
    shade.classList.toggle("open", on);
    tab?.classList.toggle("is-hidden", on);
    pageLock(on);
    if (on) { opener = from || document.activeElement; el.focus({ preventScroll: true }); }
    else if (opener && document.contains(opener)) { opener.focus({ preventScroll: true }); opener = null; }
    onToggle(on);
  };
  const api = {
    el, head, body, foot, side,
    open: (from) => set(true, from),
    close: () => set(false),
    isOpen: () => isOpen,
  };
  panels.add(api);

  shade.addEventListener("click", () => set(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen) set(false); });

  // ---------- swipe toward its own edge to close ----------
  // The panel follows the finger; up-and-down moves are left to the body's own scrolling.
  const toEdge = side === "left" ? -1 : 1;
  let drag = null;
  el.addEventListener("pointerdown", (e) => {
    if (!isOpen || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, t: e.timeStamp, last: e.clientX, lastT: e.timeStamp, v: 0 };
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SPEC.START_PX) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // a scroll, not a swipe
      drag.on = true;
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.style.transition = "none"; shade.style.transition = "none";
    }
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.v = (e.clientX - drag.last) / dt;
    drag.last = e.clientX; drag.lastT = e.timeStamp;
    drag.dx = toEdge * Math.max(0, dx * toEdge);   // only toward its own edge
    const w = el.offsetWidth || 1;
    el.style.transform = `translateX(${drag.dx}px)`;
    shade.style.opacity = String(1 - Math.abs(drag.dx) / w);
  });
  let eatClick = 0;
  const letGo = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on) return;
    eatClick = Date.now();   // a swipe is never a tap on a link
    el.style.transition = ""; shade.style.transition = "";
    const w = el.offsetWidth || 1, far = Math.abs(d.dx);
    const flick = far > SPEC.FLICK_PX && d.v * toEdge > SPEC.FLICK_PX_PER_MS && e.timeStamp - d.lastT < 120;
    if (far > Math.min(SPEC.CLOSE_PX, w * SPEC.CLOSE_FRACTION) || flick) set(false);
    else { el.style.transform = ""; shade.style.opacity = ""; }   // springs back
  };
  el.addEventListener("pointerup", letGo);
  el.addEventListener("pointercancel", letGo);
  el.addEventListener("click", (e) => { if (eatClick && Date.now() - eatClick < 600) { e.preventDefault(); e.stopPropagation(); } eatClick = 0; }, true);

  return api;
}

// The app's Back button (and anything else) can close whichever panel is open. Returns true if one was.
window.LiquiditySidePanel = window.LiquiditySidePanel || {
  closeAny() {
    for (const p of panels) if (p.isOpen()) { p.close(); return true; }
    return false;
  },
  isOpen: () => [...panels].some((p) => p.isOpen()),
};
