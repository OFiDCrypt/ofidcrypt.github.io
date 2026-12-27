/* Liquidity drag-scroll: sideways snap rows that a mouse can drag, the way a finger already swipes them.
   Any element with data-drag-row is set up when this file loads; pages can also call LiquidityDragScroll(el).
   - Drag: the row follows the mouse (even outside the row), then glides to the nearest item, or the next one after a clear
     flick. Snapping stays off until the glide has finished, so it never jumps. The click that ends a drag is swallowed.
   - data-dots: adds a row of dots under the row, one per screenful; the lit dot follows the scroll and a dot glides there.
     data-dots="items": one dot per item instead, for a row of full-width items (the wallet's money boxes).
   - data-edge-fade: the side that still has more cards fades out (core.css .more-left / .more-right).
   Looks live in core.css ([data-drag-row], .row-dots). Used by the Cards page Originals and the Blinko page card backs. */
(() => {
  const done = new WeakSet();
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  function attach(row) {
    if (!row || done.has(row)) return;
    done.add(row);
    let drag = null, dragged = false, settleTimer = 0;
    const items = () => [...row.children];
    const pos = (el) => el.offsetLeft - row.children[0].offsetLeft;   // an item's scroll position in the row
    const max = () => Math.max(0, row.scrollWidth - row.clientWidth);
    const nearest = (left) => items().reduce((best, el, k) => (Math.abs(pos(el) - left) < Math.abs(pos(items()[best]) - left) ? k : best), 0);

    // Glide to a position with snapping held off, then hand back to the browser's snap once the row has stopped.
    const glide = (left) => {
      row.classList.add("is-gliding");
      row.scrollTo({ left: Math.min(Math.max(0, left), max()), behavior: smooth() });
      clearTimeout(settleTimer);
      const release = () => { clearTimeout(settleTimer); row.classList.remove("is-gliding"); row.removeEventListener("scrollend", release); };
      row.addEventListener("scrollend", release);
      settleTimer = setTimeout(release, 700);   // browsers without scrollend
    };
    const glideTo = (i) => { const list = items(); glide(pos(list[Math.max(0, Math.min(list.length - 1, i))])); };

    // Mouse drag
    row.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
    row.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || max() === 0) return;
      drag = { x: e.clientX, left: row.scrollLeft, moved: false };
    });
    addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) { drag.moved = true; row.classList.add("is-dragging"); }
      row.scrollLeft = drag.left - dx;
    });
    const end = (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      if (!d.moved) return;
      const dx = e.clientX - d.x, start = nearest(d.left);
      let i = nearest(row.scrollLeft);
      if (i === start && Math.abs(dx) > 40) i = start - Math.sign(dx);   // a flick moves one
      row.classList.add("is-gliding");
      row.classList.remove("is-dragging");
      glideTo(i);
      dragged = true; setTimeout(() => { dragged = false; }, 0);
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    row.addEventListener("dragstart", (e) => e.preventDefault());   // pictures aren't picked up as files

    // Dots (one per screenful) and edge fades
    let dots = null;
    if (row.hasAttribute("data-dots")) {
      dots = document.createElement("div");
      dots.className = "row-dots";
      row.after(dots);
    }
    const perItem = row.dataset.dots === "items";
    // One dot per screenful (or per item). The last screenful can be short; one that is only the gap between cards (a whole number
    // of cards per screen) gets no dot of its own (redesign 429722a9, the Blinko page's emote cards).
    const pages = () => (max() === 0 ? 1 : perItem ? items().length : 1 + Math.ceil(max() / row.clientWidth - 0.05));
    const page = () => (pages() < 2 ? 0 : perItem ? nearest(row.scrollLeft) : Math.round((row.scrollLeft / max()) * (pages() - 1)));
    const drawDots = () => {
      if (!dots) return;
      const n = pages();
      if (dots.children.length !== n) {
        dots.replaceChildren(...Array.from({ length: n }, (_, k) => {
          const b = document.createElement("button");
          b.type = "button";
          b.setAttribute("aria-label", perItem ? items()[k]?.getAttribute("aria-label") || `Show ${k + 1} of ${n}` : `Show set ${k + 1} of ${n}`);
          b.addEventListener("click", () => glideTo(perItem ? k : nearest((k / Math.max(1, n - 1)) * max())));
          return b;
        }));
      }
      dots.hidden = n < 2;
      const on = page();
      [...dots.children].forEach((b, k) => b.setAttribute("aria-current", String(k === on)));
    };
    const update = () => {
      row.classList.toggle("more-left", row.scrollLeft > 2);
      row.classList.toggle("more-right", row.scrollLeft < max() - 2);
      drawDots();
    };
    row.addEventListener("scroll", update, { passive: true });
    new ResizeObserver(update).observe(row);
    update();
  }
  window.LiquidityDragScroll = attach;
  document.querySelectorAll("[data-drag-row]").forEach(attach);
})();
