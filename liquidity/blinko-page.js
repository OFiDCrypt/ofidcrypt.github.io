/* Giddy's Blinko page: pictures that fade in as they load, and the Series 1 pack that leans toward the mouse.
   Used by giddys.ca/blinko and the Giddy's Shop app's Blinko tab (apps/giddys-shop/mobile/native/blinko.html), so both behave alike.
   The fade needs <html class="js"> (set in each page's head) so pictures stay visible where scripts don't run. */
(() => {
  // Pictures fade in once loaded (and at once if they already are).
  const shown = (img) => img.classList.add("is-loaded");
  document.querySelectorAll('img[loading="lazy"]').forEach((img) => {
    if (img.complete && img.naturalWidth) shown(img);
    else { img.addEventListener("load", () => shown(img), { once: true }); img.addEventListener("error", () => shown(img), { once: true }); }
  });
  // The Series 1 pack leans toward the mouse; with no mouse it sways by itself (CSS). Off for reduced motion.
  const pack = document.querySelector(".s1-pack");
  if (pack && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let tx = 0, ty = 0, x = 0, y = 0, frame = 0, idle = 0;
    const step = () => {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12;
      pack.style.setProperty("--ry", `${x.toFixed(2)}deg`);
      pack.style.setProperty("--rx", `${y.toFixed(2)}deg`);
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.05 ? requestAnimationFrame(step) : 0;
    };
    const aim = (ry, rx) => { tx = ry; ty = rx; if (!frame) frame = requestAnimationFrame(step); };
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = pack.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth, dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
      pack.classList.add("is-held");
      aim(Math.max(-1, Math.min(1, dx * 2)) * 14, Math.max(-1, Math.min(1, dy * 2)) * -9);
      clearTimeout(idle);
      idle = setTimeout(() => { pack.classList.remove("is-held"); aim(0, 0); }, 2500);
    }, { passive: true });
  }
})();
