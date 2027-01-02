/* Wallet plug-in: page behaviour for wallet.html that wallet.js leaves to the page.
   Currency switch, Receive, closing sheets by tapping outside, Escape, the grab bar or a swipe down, page scroll
   locked while a sheet is open, and sheets that slide open and closed like the Ask Giddy drawer. Loaded after wallet.js. */
// The token drawer: only the Giddy's Shop app opens it (native/shop-native.js), in place of the website's token page
import "./token-drawer.js";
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
    partner: () => window.closePartnerSheet(),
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

  // Lock page scroll while any sheet shows, and turn display:flex / display:none into the slide (wallet.css Sheets):
  // .is-open slides the panel up; on close, .closing holds the sheet on screen until the panel is down.
  // The site's one page lock (liquidity/core.js, LiquidityPageLock); the class by hand only on a page without core.js
  const lock = () => {
    const on = sheets.some(isShown);
    if (window.LiquidityPageLock) window.LiquidityPageLock.set("wallet-sheet", on); else document.body.classList.toggle("is-locked", on);
  };
  const SLIDE_MS = 360; // wallet.css .panel transition; a back-stop for when no transitionend comes (reduced motion)
  // A sheet rests on the lower nav and slides out from behind it (wallet.css Sheets): --tabs-h is the nav's height, kept right
  // when the window changes size, the same as the Ask Giddy drawer (liquidity/drawer.js)
  const nav = document.querySelector(".tabs");
  const fit = (el) => el.style.setProperty("--tabs-h", (nav ? Math.round(nav.getBoundingClientRect().height) : 0) + "px");
  addEventListener("resize", () => sheets.filter(isShown).forEach(fit));
  sheets.forEach(fit);
  for (const el of sheets) {
    const panel = el.querySelector(".panel");
    let shown = isShown(el);
    let timer;
    const done = () => { clearTimeout(timer); panel && (panel.style.transition = ""); if (!isShown(el)) el.classList.remove("closing"); };
    if (shown) el.classList.add("is-open");
    new MutationObserver(() => {
      const now = isShown(el);
      if (now === shown) return;
      shown = now;
      clearTimeout(timer);
      if (now) {
        fit(el);
        el.classList.remove("closing");
        void el.offsetWidth; // the panel starts below the screen (or wherever a close left it) before it slides up
        el.classList.add("is-open");
      } else {
        el.classList.add("closing");
        el.classList.remove("is-open");
        timer = setTimeout(done, SLIDE_MS + 80);
      }
      lock();
    }).observe(el, { attributes: true, attributeFilter: ["style"] });
    panel?.addEventListener("transitionend", (e) => { if (e.target === panel && e.propertyName === "transform") done(); });
    el.addEventListener("click", (e) => { if (e.target === el) closeSheet(el); });
  }
  // Swipe a sheet down to close it, the way the Ask Giddy drawer closes (liquidity/chat/site-panel.js). The sheet scrolls as
  // usual; only once it is scrolled to the top does a finger moving down take hold of the whole sheet instead, so scrolling
  // and closing never fight. A finger that moves more sideways than down first is left to the row it is on (the wallet
  // apps strip), so the sheet holds still. The panel follows the finger and the shade lightens with it; let go past a
  // quarter of its height, or with a quick flick, and it slides on down and closes, otherwise it settles back. Either way
  // the sheet's own slide carries it on from where the finger left it. A tap on the grab bar closes it too; the bar also takes a mouse drag.
  // core.js's page lock already holds the page itself still.
  for (const el of sheets) {
    const panel = el.querySelector(".panel");
    if (!panel) continue;
    let drag = null, eatTap = 0;
    const start = (x, y, t, fromBar) => { drag = { x0: x, y0: y, t0: t, last: y, lastT: t, v: 0, dy: 0, on: false, fromBar, top: panel.scrollTop <= 0 }; };
    const move = (x, y, t, e) => {
      if (!drag) return;
      const dy = y - drag.y0;
      if (!drag.on) {
        // A sideways move (the wallet apps strip, or any row that scrolls sideways) is never a swipe to close: drop it
        if (Math.abs(x - drag.x0) > Math.abs(dy)) { if (Math.abs(x - drag.x0) > 6) drag = null; return; }
        // Take hold only for a downward move that starts with the sheet at its top (or on the grab bar)
        if (dy < 8 || !(drag.fromBar || (drag.top && panel.scrollTop <= 0))) { if (dy < -4) drag = null; return; }
        drag.on = true;
        panel.style.transition = "none";
        el.style.transition = "none";
      }
      if (e?.cancelable) e.preventDefault();
      const dt = t - drag.lastT;
      if (dt > 0) drag.v = (y - drag.last) / dt; // px per ms, down is positive
      drag.last = y; drag.lastT = t;
      drag.dy = Math.max(0, dy);
      panel.style.transform = `translateY(${drag.dy}px)`;
      el.style.setProperty("--shade", String(0.6 * Math.max(0, 1 - drag.dy / (panel.offsetHeight || 1))));
    };
    const end = (t) => {
      const d = drag;
      drag = null;
      if (!d?.on) return;
      eatTap = Date.now(); // a swipe that started on the bar is not also a tap on it
      if (t - d.lastT > 120) d.v = 0; // the finger stopped before it lifted: no flick
      // Hand back to the sheet's own slide, from where the finger left it: on down to closed, or back up to open
      const quick = d.dy > 40 && t - d.t0 < 300; // a short, fast flick
      const closing = d.dy > panel.offsetHeight / 4 || d.v > 0.5 || quick;
      // A swipe that closes carries on at the finger's speed and eases out (the plain close starts slowly, which after a swipe
      // reads as a stall), as the Ask Giddy drawer does; the plain timing comes back once it is down (done())
      panel.style.transition = closing ? "transform 260ms cubic-bezier(.2, .6, .4, 1)" : ""; panel.style.transform = "";
      el.style.transition = ""; el.style.removeProperty("--shade");
      if (closing) closeSheet(el);
    };
    // A touch that starts on a slider is the slider's (the swap sheet's amount), never a swipe to close (Madden, Dec 29)
    panel.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1 || e.target.closest?.('input[type="range"]')) return;   // one finger, and not on the slider
      const touch = e.touches[0];
      start(touch.clientX, touch.clientY, e.timeStamp, Boolean(e.target.closest(".grab")));
    }, { passive: true });
    panel.addEventListener("touchmove", (e) => move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp, e), { passive: false });
    panel.addEventListener("touchend", (e) => end(e.timeStamp));
    panel.addEventListener("touchcancel", (e) => end(e.timeStamp));
    const bar = panel.querySelector(".grab");
    bar?.addEventListener("click", () => {
      if (eatTap && Date.now() - eatTap < 800) { eatTap = 0; return; }
      closeSheet(el);
    });
    // Mouse: the grab bar only, so text in the sheet can still be selected
    bar?.addEventListener("mousedown", (e) => {
      start(e.clientX, e.clientY, e.timeStamp, true);
      const mm = (ev) => move(ev.clientX, ev.clientY, ev.timeStamp, ev);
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
      say("Connect a wallet first");
      window.openWalletMenu(); // slides out the Connect drawer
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
