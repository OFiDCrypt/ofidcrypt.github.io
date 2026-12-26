/* Liquidity drag-scroll: lets a mouse drag a sideways snap row, the way a finger already swipes it.
   Any element with data-drag-row is set up when this file loads; pages can also call LiquidityDragScroll(el).
   The row follows the mouse (even outside the row), then settles on the nearest item, or the next one after a clear flick.
   The click that ends a drag is swallowed, so a drag never opens a card. Look while dragging: core.css [data-drag-row].
   Used by the Cards page Originals and the Blinko page card backs. */
(() => {
  const done = new WeakSet();
  const smooth = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  function attach(row) {
    if (!row || done.has(row)) return;
    done.add(row);
    let drag = null, dragged = false;
    const items = () => [...row.children];
    const pos = (el) => el.offsetLeft - row.children[0].offsetLeft;   // an item's scroll position in the row
    const nearest = (left) => items().reduce((best, el, k) => (Math.abs(pos(el) - left) < Math.abs(pos(items()[best]) - left) ? k : best), 0);
    row.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
    row.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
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
      const list = items(), dx = e.clientX - d.x, start = nearest(d.left);
      let i = nearest(row.scrollLeft);
      if (i === start && Math.abs(dx) > 40) i = Math.max(0, Math.min(list.length - 1, start - Math.sign(dx)));   // a flick moves one
      row.classList.remove("is-dragging");
      row.scrollTo({ left: Math.min(pos(list[i]), row.scrollWidth - row.clientWidth), behavior: smooth() });
      dragged = true; setTimeout(() => { dragged = false; }, 0);
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    row.addEventListener("dragstart", (e) => e.preventDefault());   // pictures aren't picked up as files
  }
  window.LiquidityDragScroll = attach;
  document.querySelectorAll("[data-drag-row]").forEach(attach);
})();
