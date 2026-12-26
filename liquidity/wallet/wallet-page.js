/* Wallet plug-in: page behaviour for wallet.html that wallet.js leaves to the page.
   Currency switch, Receive, closing sheets by tapping outside, Escape or a swipe down, page scroll locked
   while a sheet is open, and sheets that close the way they opened. Loaded after wallet.js. */
{
  const sheets = [...document.querySelectorAll(".wsheet")];
  const closers = {
    redeem: () => window.closeModal("redeem"),
    signin: () => window.closeCreateSignInModal(),
    swap: () => window.closeSwapSheet(),
    send: () => window.closeSendSheet(),
    ramp: () => window.closeOnOffRampModal(),
    tx: () => window.closeTxSuccessModal(),
    redeemed: () => window.closeRedeemSuccessModal(),
  };
  const isShown = (el) => el.style.display === "flex";
  const closeSheet = (el) => { const fn = closers[el.dataset.close]; if (fn) fn(); };

  // Toast for short notes
  const toast = document.getElementById("toast");
  let toastTimer;
  const say = (msg) => {
    toast.textContent = msg;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-on"), 2200);
  };

  // Lock page scroll while any sheet shows; play the close animation before the sheet leaves
  // The site's one page lock (liquidity/core.js, LiquidityPageLock); the class by hand only on a page without core.js
  const lock = () => {
    const on = sheets.some(isShown);
    if (window.LiquidityPageLock) window.LiquidityPageLock.set("wallet-sheet", on); else document.body.classList.toggle("is-locked", on);
  };
  for (const el of sheets) {
    let shown = isShown(el);
    let timer;
    new MutationObserver(() => {
      const now = isShown(el);
      if (now === shown) return;
      shown = now;
      clearTimeout(timer);
      if (now) {
        el.classList.remove("closing");
      } else {
        el.classList.add("closing");
        timer = setTimeout(() => el.classList.remove("closing"), 300);
      }
      lock();
    }).observe(el, { attributes: true, attributeFilter: ["style"] });
    el.addEventListener("click", (e) => { if (e.target === el) closeSheet(el); });
  }
  // Swipe a sheet down to close it. The sheet scrolls as usual; only once it is scrolled to the top does a finger moving
  // down take hold of the whole sheet instead, so scrolling and closing never fight. It follows the finger; let go past a
  // quarter of its height, or with a quick flick, and it carries on down and closes, otherwise it settles back.
  // The grab bar also takes a mouse drag. core.js's page lock already holds the page itself still.
  for (const el of sheets) {
    const panel = el.querySelector(".panel");
    if (!panel) continue;
    let drag = null;
    const start = (y, t, fromBar) => { drag = { y0: y, last: y, lastT: t, v: 0, dy: 0, on: false, fromBar, top: panel.scrollTop <= 0 }; };
    const move = (y, t, e) => {
      if (!drag) return;
      const dy = y - drag.y0;
      if (!drag.on) {
        // Take hold only for a downward move that starts with the sheet at its top (or on the grab bar)
        if (dy < 8 || !(drag.fromBar || (drag.top && panel.scrollTop <= 0))) { if (dy < -4) drag = null; return; }
        drag.on = true;
        panel.style.transition = "none";
        panel.style.animation = "none";
      }
      if (e?.cancelable) e.preventDefault();
      const dt = t - drag.lastT;
      if (dt > 0) drag.v = (y - drag.last) / dt; // px per ms, down is positive
      drag.last = y; drag.lastT = t;
      drag.dy = Math.max(0, dy);
      panel.style.transform = `translateY(${drag.dy}px)`;
    };
    const end = (t) => {
      const d = drag;
      drag = null;
      if (!d?.on) return;
      if (t - d.lastT > 120) d.v = 0; // the finger stopped before it lifted: no flick
      const h = panel.offsetHeight || 1;
      if (d.dy > h / 4 || d.v > 0.5) {
        panel.style.transition = "transform 200ms ease-out";
        panel.style.transform = "translateY(104%)";
        setTimeout(() => {
          closeSheet(el);
          // Put the panel back for next time once the sheet has gone
          setTimeout(() => { panel.style.transition = ""; panel.style.transform = ""; panel.style.animation = ""; }, 320);
        }, 200);
      } else {
        panel.style.transition = "transform 220ms cubic-bezier(.2,.8,.2,1)";
        panel.style.transform = "";
        setTimeout(() => { panel.style.transition = ""; panel.style.animation = ""; }, 240);
      }
    };
    panel.addEventListener("touchstart", (e) => { if (e.touches.length === 1) start(e.touches[0].clientY, e.timeStamp, Boolean(e.target.closest(".grab"))); }, { passive: true });
    panel.addEventListener("touchmove", (e) => move(e.touches[0].clientY, e.timeStamp, e), { passive: false });
    panel.addEventListener("touchend", (e) => end(e.timeStamp));
    panel.addEventListener("touchcancel", (e) => end(e.timeStamp));
    // Mouse: the grab bar only, so text in the sheet can still be selected
    const bar = panel.querySelector(".grab");
    bar?.addEventListener("mousedown", (e) => {
      start(e.clientY, e.timeStamp, true);
      const mm = (ev) => move(ev.clientY, ev.timeStamp, ev);
      const mu = (ev) => { removeEventListener("mousemove", mm); removeEventListener("mouseup", mu); end(ev.timeStamp); };
      addEventListener("mousemove", mm);
      addEventListener("mouseup", mu);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const open = sheets.find(isShown);
    if (open) closeSheet(open);
  });

  // Currency switch
  const seg = document.querySelectorAll(".seg button");
  seg.forEach((b) => b.addEventListener("click", () => {
    window.changeCurrency(b.dataset.cur);
    seg.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));

  // Receive: share or copy the connected address (wallet.js's share button does the work)
  document.querySelector("[data-share]")?.addEventListener("click", (e) => {
    if (!window.connectedWallet) {
      e.stopPropagation(); // keep wallet.js's outside-click handler from closing the menu at once
      say("Connect a wallet first");
      window.toggleWalletDropdown();
      return;
    }
    document.getElementById("shareWalletBtn").click();
    if (!navigator.share) say("Address copied");
  });

  // Worldwide currencies start open
  const world = document.querySelector("[data-start-open]");
  if (world) {
    world.style.transition = "none";
    window.toggleWorldwideCurrencies();
    world.offsetHeight;
    world.style.transition = "";
  }
}
