/* Liquidity drawer: the one see-through drawer that slides up out of the lower nav, used by every panel that needs one
   (Ask Giddy, liquidity/chat/site-panel.js; the app's token drawer, liquidity/wallet/token-drawer.js). Its look and its
   slide are .tabs-drawer and .tabs-shade in liquidity/tabs.css: it opens up out of the nav and closes out through the
   bottom of the screen (Madden, Dec 27, 2026).

   What every drawer gets from here, so each panel only draws its own inside:
     - the shade behind it, and the page held still while it is open (the site's one page lock, liquidity/core.js)
     - closing by the inset top line, the shade, a touch outside it (the lower nav keeps its own buttons) or Escape
     - a swipe down by its top that follows the finger, with the shade fading along; let go past a quarter of its height,
       or with a quick flick, and it closes, otherwise it settles back
     - its resting place on the nav, kept right when the nav's height changes (--tabs-h)

   createDrawer({ anchor, className, labelledBy, html, grips, lock, onToggle }) -> { el, shade, open(), close(), set(on), isOpen() }
     anchor     the lower nav (.tabs) it slides out of, or null
     className  the panel's own class beside tabs-drawer (e.g. "askg")
     labelledBy the id of its title, for screen readers
     html       its inside; it must start with <button class="tabs-drawer-line" type="button" aria-label="Close"></button>
     grips      selectors inside it that a swipe down can start on (the line always can)
     lock       the name it holds the page lock under
     onToggle   called with true after it opens and false after it closes, for the panel's own work */

export function createDrawer({ anchor = null, className = "", labelledBy = "", html = "", grips = [], lock = "drawer", onToggle = () => {} } = {}) {
  const shade = document.createElement("div");
  shade.className = "tabs-shade";
  const el = document.createElement("section");
  el.className = `tabs-drawer ${className}`.trim();
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  if (labelledBy) el.setAttribute("aria-labelledby", labelledBy);
  el.tabIndex = -1;
  el.innerHTML = html;
  document.body.append(shade, el);
  const line = el.querySelector(".tabs-drawer-line");

  // ---------- opening and closing ----------
  const pageLock = (on) => (window.LiquidityPageLock ? LiquidityPageLock.set(lock, on) : document.body.classList.toggle("is-locked", on));
  const fit = () => { if (anchor) el.style.setProperty("--tabs-h", Math.round(anchor.getBoundingClientRect().height) + "px"); };
  let open = false;
  const set = (on) => {
    if (on === open) return;
    open = on;
    fit();
    el.classList.toggle("open", on);
    shade.classList.toggle("open", on);
    pageLock(on); // the page behind never scrolls while the drawer is open
    onToggle(on);
  };
  addEventListener("resize", fit);
  if (line) line.onclick = () => set(false);
  shade.onclick = () => set(false);
  // A touch anywhere else outside the drawer (the header, its menu button) closes it too; the lower nav keeps its own buttons.
  document.addEventListener("pointerdown", (e) => {
    if (open && !el.contains(e.target) && !shade.contains(e.target) && !anchor?.contains(e.target)) set(false);
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) set(false); });

  // ---------- swipe down to close ----------
  let drag = null, eatTap = 0;
  const onDown = (e) => {
    if (!open || (e.pointerType === "mouse" && e.button !== 0)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, on: false, t: e.timeStamp, last: e.clientY, lastT: e.timeStamp, v: 0, from: e.currentTarget };
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(dx)) return;
      drag.on = true;
      try { drag.from.setPointerCapture(e.pointerId); } catch {}
      el.style.transition = "none"; shade.style.transition = "none";
    }
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.v = (e.clientY - drag.last) / dt; // px per ms, down is positive
    drag.last = e.clientY; drag.lastT = e.timeStamp;
    drag.dy = dy > 0 ? dy : dy / 4; // pulling up only stretches a little
    el.style.transform = `translate(-50%, ${drag.dy}px)`;
    shade.style.opacity = String(Math.max(0, 1 - Math.max(0, drag.dy) / (el.offsetHeight || 1)));
  };
  // A swipe that closes the drawer carries on at the finger's speed and eases out (the plain close starts slowly, which
  // after a swipe read as a stall); the shade fades over the same time. The plain timing comes back once it is down.
  const SWIPE_OUT = 260;
  let swipeOut = 0;
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.on) return;
    eatTap = Date.now(); // a swipe on the line is not also a tap on it
    if (e.timeStamp - d.lastT > 120) d.v = 0; // the finger stopped before it lifted: no flick
    const quick = d.dy > 40 && e.timeStamp - d.t < 300; // a short, fast flick
    const closing = d.dy > el.offsetHeight / 4 || d.v > 0.5 || quick;
    clearTimeout(swipeOut);
    if (closing) {
      el.style.transition = `transform ${SWIPE_OUT}ms cubic-bezier(.25, .6, .45, 1), visibility 0s linear ${SWIPE_OUT}ms`;
      shade.style.transition = `opacity ${SWIPE_OUT}ms ease, visibility 0s linear ${SWIPE_OUT}ms`;
      swipeOut = setTimeout(() => { el.style.transition = ""; shade.style.transition = ""; }, SWIPE_OUT + 40);
    } else {
      el.style.transition = ""; shade.style.transition = "";
    }
    el.style.transform = ""; shade.style.opacity = ""; // from where the finger left it: on down to closed, or back up to open
    if (closing) set(false);
  };
  for (const g of [line, ...grips.map((s) => el.querySelector(s))].filter(Boolean)) {
    g.style.touchAction = "none";
    g.addEventListener("pointerdown", onDown);
    g.addEventListener("pointermove", onMove);
    g.addEventListener("pointerup", onUp);
    g.addEventListener("pointercancel", onUp);
  }
  line?.addEventListener("click", (e) => {
    if (eatTap && Date.now() - eatTap < 800) e.stopImmediatePropagation();
    eatTap = 0;
  }, true);

  return { el, shade, open: () => set(true), close: () => set(false), set, isOpen: () => open };
}
