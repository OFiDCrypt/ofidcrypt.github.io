/**
 * Liquidity header tools: the buttons at the right of the header, the same on every page of a host that asks for them.
 * The Giddy's Shop app first (Madden, Dec 27: "have the wallet and check out in the upper right of each tab. Wallet first, then
 * Cart as it is. The shop keeps its lower right floating one"). The website doesn't load this file, so its header is unchanged.
 *
 * One tag in the page's <head> sets it up (the app's build-www.js writes it into every page it copies):
 *   <meta name="liquidity-header-tools" content="wallet cart"
 *         data-wallet="<the wallet page>" data-cart="<the shop page>#cart" data-cart-store="<store id>">
 *   content: which buttons, in that order. A page that has its own button for one keeps it, in that spot:
 *     wallet: the wallet page's own Connect / address button (.acct-wrap)
 *     cart:   the shop page's own Cart button (.cartbtn, which opens its cart sheet)
 *   On the other pages the wallet spot is the wallet status chip (liquidity/wallet/wallet-status.js, loaded just before this file:
 *   Connected or Add wallet, the same chip as the wallet page's), else a link to the wallet page; the cart button links to the shop with its cart open (#cart,
 *   liquidity/store/store.js), with the count of the cart kept in this browser (lq-cart-<store>, liquidity/store/cart.js).
 *   The host's own link rules decide where a link opens (the app: native/shop-native.js, which also takes the wallet link off
 *   where the platform has no wallet).
 * Looks: .tool-btn in core.css, the shop's Cart button look, so every button follows the brand pack and the active theme.
 * Room: the buttons keep their size; the brand's name is cut short, or gives way to the logo alone (html[data-header-tight]).
 * Place: after the page's own header buttons and before the account spot (core.js section 5 puts that last by CSS order).
 * Load it at the end of <body>, after core.js, as a plain script, so the buttons are there in the page's first frame (the app's
 * build-www.js puts it there, with a render hold until the page's end is read: no button pops in after the page shows).
 */
(function () {
  "use strict";
  const meta = document.querySelector('meta[name="liquidity-header-tools"]');
  const tools = document.querySelector(".header .tools");
  if (!meta || !tools) return;

  const ICON = {
    wallet: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="3"/><path d="M16 13h2M3 10h18"/></svg>',
    cart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8zm4 0a3 3 0 0 1 6 0"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  };
  const OWN = { wallet: ".acct-wrap", cart: ".cartbtn" };   // a page's own button for that spot
  const WORDS = { wallet: ["Wallet", "My wallet"], cart: ["Cart", "My cart"], bell: ["Alerts", "Notifications"] };   // shown text, read-out name
  const cartKey = "lq-cart-" + (meta.dataset.cartStore || "");

  const cartCount = () => {
    try { return (JSON.parse(localStorage.getItem(cartKey)) || []).reduce((n, l) => n + (l.q > 0 ? l.q : 0), 0); } catch (e) { return 0; }
  };

  const make = (name) => {
    const href = meta.dataset[name];
    // The bell (Dec 30): a button with a count, no page of its own; liquidity/notify/notices.js opens its list
    if (name === "bell") {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tool-btn"; b.dataset.tool = "bell";
      b.setAttribute("aria-label", WORDS.bell[1]);
      b.innerHTML = ICON.bell + WORDS.bell[0] + '<span class="count"></span>';
      return b;
    }
    if (!href || !ICON[name]) return null;
    // The wallet's chip shows whether a wallet is connected, on every page (liquidity/wallet/wallet-status.js)
    if (name === "wallet" && globalThis.LiquidityWalletStatus) return globalThis.LiquidityWalletStatus.chip(href);
    const a = document.createElement("a");
    a.className = "tool-btn";
    a.dataset.tool = name;
    a.href = href;
    a.setAttribute("aria-label", WORDS[name][1]);
    a.innerHTML = ICON[name] + WORDS[name][0];
    if (name === "cart") {
      const n = document.createElement("span");
      n.className = "count";
      a.appendChild(n);
    }
    return a;
  };

  (meta.content || "").split(/\s+/).filter(Boolean).forEach((name) => {
    const el = (OWN[name] && tools.querySelector(":scope > " + OWN[name])) || make(name);
    if (el) tools.appendChild(el);   // in the order asked for; the account spot stays last (CSS order)
  });

  // Room: the buttons keep their size. Where they and the brand's name don't both fit, the name is cut short (core.css), and with
  // too little room left for a word (the wallet page's Connect button is wide) the logo stays alone (html[data-header-tight]).
  // Checked again when a button's width changes (a wallet connects) and when the screen turns.
  const html = document.documentElement;
  const fit = () => {
    delete html.dataset.headerTight;
    const words = document.querySelector(".header .brand .brand-words");   // the page / account name (core.js, with the side panel)
    if (tools.scrollWidth > tools.clientWidth + 1 || (words && words.getBoundingClientRect().width < 56)) html.dataset.headerTight = "";
  };
  fit();
  if (typeof ResizeObserver === "function") new ResizeObserver(fit).observe(tools);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  addEventListener("resize", fit);

  // The count on pages other than the shop (the shop page keeps its own up to date)
  const paintCount = () => {
    const n = cartCount();
    tools.querySelectorAll('[data-tool="cart"] .count').forEach((c) => { c.textContent = n || ""; });
    // The shop page's own Cart count (.cartbtn #count): store.js fills it once its store data is in, after the first frame, so the number
    // popped in on every visit to the shop tab. Painted here from the same saved cart, it is there from the first frame, and
    // store.js then keeps it up to date (same number).
    tools.querySelectorAll(".cartbtn .count").forEach((c) => { if (!c.textContent) c.textContent = n || ""; });
  };
  paintCount();
  addEventListener("storage", (e) => { if (e.key === cartKey) paintCount(); });
  addEventListener("pageshow", paintCount);   // back to a page kept in memory after the cart changed on the shop
})();
