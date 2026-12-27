/**
 * Liquidity wallet status: the header's wallet chip on every page, connected or not, the same look as the wallet page's own
 * (Madden, Dec 27: "carry over across all app pages"; a tap when connected opens the disconnect menu, not the wallet page).
 *
 * The connection lives with the wallet module (assets/js/wallet/ofid-wallet.js), which keeps the connected wallet in this
 * browser (localStorage "ofid_wallet": { address, walletName, signIn }). This file only reads that, so it is drawn with the
 * page's first frame and loads nothing: no wallet app, no Privy, until someone taps Disconnect.
 *
 *   LiquidityWalletStatus.chip(walletPage)   -> the chip for a page without its own (liquidity/header-tools.js puts it in .tools)
 *     Connected:     live dot + "Connected" + chevron. A tap opens the menu: the short address, Open my wallet, Disconnect.
 *     Not connected: grey dot + "Add wallet". A tap opens the wallet page with its Connect sheet open (#connect).
 *   On the wallet page itself the page's own chip (wallet.html .acct-wrap, assets/js/webapp/wallet.js) does all of this, and this
 *   file only opens its Connect sheet when the page was opened with #connect.
 *
 * Disconnect: the wallet module is loaded then (import), and ends the wallet's session, Privy's too for a sign-in wallet.
 * Kept in step: another page's connect or disconnect (storage event) and a page shown again from memory (pageshow).
 * Demo mode doesn't change the chip: which network a wallet is on is the wallet page's business (liquidity/wallet/network.js).
 * Looks: .acct-wrap, .acct, .wdrop in liquidity/core.css. Load it before liquidity/header-tools.js, as a plain script.
 */
(function () {
  "use strict";
  const KEY = "ofid_wallet";                              // the wallet module's own key (assets/js/wallet/config.js STORAGE_KEY)
  const MODULE = "/assets/js/wallet/ofid-wallet.js";
  const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

  const saved = () => {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.address ? s : null; } catch (e) { return null; }
  };
  const short = (a) => a.slice(0, 6) + "..." + a.slice(-4);
  const chips = new Set();

  function closeMenus(except) {
    chips.forEach((c) => { if (c !== except) { c.menu.hidden = true; c.btn.setAttribute("aria-expanded", "false"); } });
  }

  /** Draws one chip from what this browser has saved. */
  function paint(c) {
    const s = saved();
    const was = c.wrap.dataset.state;
    const now = s ? "on" : "off";
    c.wrap.dataset.state = now;
    c.btn.classList.toggle("is-live", Boolean(s));
    c.label.textContent = s ? "Connected" : "Add wallet";
    c.btn.setAttribute("aria-label", s ? "Wallet " + short(s.address) + ", open the wallet menu" : "Add a wallet");
    c.btn.setAttribute("aria-haspopup", s ? "true" : "false");
    c.addr.textContent = s ? short(s.address) : "";
    if (!s) closeMenus();
    if (was && was !== now) {   // a change while the page is open comes in with the shared reveal (liquidity/loading.css)
      c.btn.classList.remove("lq-reveal");
      void c.btn.offsetWidth;
      c.btn.classList.add("lq-reveal");
    }
  }
  const paintAll = () => chips.forEach(paint);

  async function disconnect(c) {
    c.off.disabled = true;
    c.off.textContent = "Disconnecting...";
    try {
      const { ofidWallet } = await import(MODULE);
      await ofidWallet.disconnect();
    } catch (e) {
      try { localStorage.removeItem(KEY); } catch (x) { /* storage off */ }   // the page still shows it as off
    }
    c.off.disabled = false;
    c.off.textContent = "Disconnect";
    paintAll();
  }

  function chip(walletPage) {
    const wrap = document.createElement("div");
    wrap.className = "acct-wrap";
    wrap.dataset.tool = "wallet";
    wrap.innerHTML =
      '<button class="acct" type="button" aria-expanded="false"><i></i><span class="acct-label"></span>' + CHEVRON + "</button>" +
      '<div class="wdrop" hidden><p class="wdrop-addr"></p>' +
      '<a class="wdrop-item" data-wallet-open></a><button type="button" class="wdrop-item" data-wallet-off>Disconnect</button></div>';
    const c = {
      wrap,
      btn: wrap.querySelector(".acct"),
      label: wrap.querySelector(".acct-label"),
      menu: wrap.querySelector(".wdrop"),
      addr: wrap.querySelector(".wdrop-addr"),
      off: wrap.querySelector("[data-wallet-off]"),
    };
    const open = wrap.querySelector("[data-wallet-open]");
    open.href = walletPage;
    open.textContent = "Open my wallet";
    c.btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!saved()) {   // the wallet page with its Connect sheet, where the host's link rules send it (the app: its own copy, native/shop-native.js)
        const to = walletPage.replace(/#.*$/, "") + "#connect";
        const r = globalThis.GiddysShopNative && globalThis.GiddysShopNative.route(to);
        location.assign((r && r.inApp) || to);
        return;
      }
      const opening = c.menu.hidden;
      closeMenus();
      c.menu.hidden = !opening;
      c.btn.setAttribute("aria-expanded", String(opening));
    });
    c.off.addEventListener("click", () => disconnect(c));
    chips.add(c);
    paint(c);
    return wrap;
  }

  // One set of page listeners for every chip
  document.addEventListener("click", (ev) => { if (!ev.target.closest || !ev.target.closest(".acct-wrap")) closeMenus(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape") closeMenus(); });
  addEventListener("storage", (ev) => { if (ev.key === KEY || ev.key === null) paintAll(); });
  addEventListener("pageshow", paintAll);
  addEventListener("ofid-wallet:change", paintAll);   // this page's own connect or disconnect (ofid-wallet.js)

  // The wallet page opened from a chip with no wallet: its Connect sheet, once its script is ready
  if (location.hash === "#connect" && document.querySelector(".acct-wrap #addWalletBtn")) {
    addEventListener("load", () => setTimeout(() => {   // after the page's own start-up (wallet.js, also on load)
      history.replaceState(null, "", location.pathname + location.search);
      if (!saved() && typeof window.openWalletMenu === "function") window.openWalletMenu();
    }));
  }

  window.LiquidityWalletStatus = Object.freeze({ chip, refresh: paintAll });
})();
