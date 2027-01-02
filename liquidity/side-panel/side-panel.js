/* Liquidity side panel: the signature side window, for web pages and the Giddy's Shop app (Madden, Dec 27, 2026).
   The page version of the side drawer Giddy's Blinko draws in its game (apps/giddys-blinko/src/view/drawer.js, the Liquidity UI
   core note, section 7). The game draws in game units, so the two can't share code; they share the numbers in SPEC below.
   If you change one, change the other.

   Sides: the left panel holds everything (account, reading, links); the right panel holds Settings only. One open at a time.
   This file holds no content: a panel's owner (liquidity/side-panel/giddys-panel.js) fills its body.

   What every panel gets from here:
     - sliding in from its own edge, the shade behind, and the page held still (the site's one page lock, liquidity/core.js)
     - closing by the shade, Escape, a swipe toward its own edge, or LiquiditySidePanel.closeAny() (the app's Back button)
     - an optional pull tab, the one tab the panel owns, as in Trip Sheet's left drawer (its 638/639): closed, it rests muted on the
       screen edge; open, it rides on the panel's outer edge at full colour, sliding with it, and while a finger drags the panel it
       stays on the edge under the finger. A tap opens or closes; a drag on it pulls the panel in or pushes it out, following the finger
     - focus moving into the panel on open and back to what opened it on close

   createSidePanel({ side, id, title, icon, lock, pullTab, onToggle }) -> { el, head, body, foot, open(from), close(), isOpen() }
     side     "left" or "right"
     id       the panel's id (its title gets id + "-title" for screen readers)
     title    the header's words; icon: an <svg> string shown before them, or ""
     lock     the name it holds the page lock under
     pullTab  true: the 7 x 150 px tab (on the screen edge while closed, on the panel's edge while open); "open": the tab only
              shows while the panel is open, so it says the panel can be slid closed (Madden, Jan 2, 2027, for Settings)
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
  const name = (title || "menu").toLowerCase();   // the tab's words: "Open menu", "Close settings"
  if (pullTab) {
    tab = document.createElement("button");
    tab.type = "button";
    tab.className = `lq-side-tab lq-side-tab--${side}` + (pullTab === "open" ? " is-open-only" : "");
    tab.setAttribute("aria-controls", id);
    tab.setAttribute("aria-expanded", "false");
    tab.setAttribute("aria-label", "Open " + name);
    document.body.append(tab);
    tab.addEventListener("click", () => (isOpen ? set(false) : set(true, tab)));
  }
  // Where the tab rides while the panel is open: the panel's width, toward the middle (side-panel.css, --lq-tab-open)
  const placeTab = () => tab?.style.setProperty("--lq-tab-open", `${(side === "left" ? 1 : -1) * el.offsetWidth}px`);
  placeTab();
  addEventListener("resize", placeTab);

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
    if (tab) {
      placeTab();
      tab.style.transform = tab.style.transition = "";
      tab.classList.toggle("is-on", on);
      tab.setAttribute("aria-expanded", String(on));
      tab.setAttribute("aria-label", (on ? "Close " : "Open ") + name);
    }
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

  // ---------- following a finger ----------
  // One drag for the panel and its tab. Open: a swipe on the panel, or a drag on its tab, toward the panel's own edge pushes it out.
  // Closed: a drag on the tab toward the middle pulls it in. The panel, the shade and the tab follow the finger (up-and-down moves
  // on the panel are left to the body's own scrolling). On letting go it finishes the way it was going, past
  // min(CLOSE_PX, CLOSE_FRACTION of the width) or on a flick, and springs back otherwise.
  const toEdge = side === "left" ? -1 : 1;
  const parts = () => [el, shade, tab].filter(Boolean);
  let drag = null, eatClick = 0;
  // d: how far the panel is from open, toward its edge, in px (0: open, its width: closed)
  const paint = (d, w) => {
    el.style.transform = `translateX(${toEdge * d}px)`;
    shade.style.opacity = String(1 - d / w);
    if (tab) tab.style.transform = `translateX(${-toEdge * (w - d)}px)`;
  };
  function follow(handle) {
    handle.addEventListener("pointerdown", (e) => {
      if ((e.pointerType === "mouse" && e.button !== 0) || (handle === el && !isOpen)) return;
      drag = { handle, id: e.pointerId, x: e.clientX, y: e.clientY, from: 0, d: 0, w: 1, on: false, last: e.clientX, lastT: e.timeStamp, v: 0 };
    });
    handle.addEventListener("pointermove", (e) => {
      if (!drag || drag.handle !== handle || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SPEC.START_PX) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // a scroll, not a swipe
        drag.on = true;
        drag.w = el.offsetWidth || 1;
        drag.from = isOpen ? 0 : drag.w;
        try { handle.setPointerCapture(e.pointerId); } catch {}
        parts().forEach((n) => (n.style.transition = "none"));
        if (!isOpen) { el.style.visibility = shade.style.visibility = "visible"; tab?.classList.add("is-on"); }
      }
      const dt = e.timeStamp - drag.lastT;
      if (dt > 0) drag.v = (e.clientX - drag.last) / dt;
      drag.last = e.clientX; drag.lastT = e.timeStamp;
      drag.d = Math.min(drag.w, Math.max(0, drag.from + dx * toEdge));
      paint(drag.d, drag.w);
    });
    const letGo = (e) => {
      if (!drag || drag.handle !== handle || e.pointerId !== drag.id) return;
      const g = drag; drag = null;
      if (!g.on) return;
      eatClick = Date.now();   // a drag is never a tap
      const far = Math.min(SPEC.CLOSE_PX, g.w * SPEC.CLOSE_FRACTION), moved = Math.abs(g.d - g.from);
      const flick = moved > SPEC.FLICK_PX && e.timeStamp - g.lastT < 120 && Math.abs(g.v) > SPEC.FLICK_PX_PER_MS;
      const toward = g.v * toEdge > 0;   // the flick's way: toward the panel's edge (closing) or the middle (opening)
      const open = g.from === 0 ? !(moved > far || (flick && toward)) : moved > far || (flick && !toward);
      // Back to the styles' own slide from where the finger left it; set() does nothing when it stays as it was, so spring back here
      parts().forEach((n) => { n.style.transition = ""; n.style.transform = ""; n.style.visibility = ""; });
      shade.style.opacity = "";
      if (open !== isOpen) set(open, open ? tab : undefined);
      else tab?.classList.toggle("is-on", isOpen);
    };
    handle.addEventListener("pointerup", letGo);
    handle.addEventListener("pointercancel", letGo);
    handle.addEventListener("click", (e) => { if (eatClick && Date.now() - eatClick < 600) { e.preventDefault(); e.stopImmediatePropagation(); } eatClick = 0; }, true);
  }
  follow(el);
  if (tab) follow(tab);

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
