/* Wallet plug-in: page behaviour for wallet.html that wallet.js leaves to the page.
   Currency switch, Receive, closing sheets by tapping outside or Escape, page scroll locked
   while a sheet is open, and sheets that close the way they opened. Loaded after wallet.js. */
{
  const sheets = [...document.querySelectorAll(".wsheet")];
  const closers = {
    redeem: () => window.closeModal("redeem"),
    signin: () => window.closeCreateSignInModal(),
    lock: () => window.closeValueLockModal(),
    swap: () => window.closeGiddySwapModal(),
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
