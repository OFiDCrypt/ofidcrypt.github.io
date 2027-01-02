/**
 * Liquidity Demo mode tab: a small tab that rises from behind the lower nav and stays there while this wallet is in Demo mode
 * (devnet test tokens, no real money), with a red recording dot to its left. Madden, Dec 27: in place of the Demo line at the top
 * of the wallet page, "a pop-up notification from behind the lower navigation bar that says demo mode with a recording symbol red
 * to the left of it the same as we have in the cabin calculator on trip sheet page 1" (Trip Sheet's .kcc-toast.tabm with .kcc-rec,
 * trip-sheet app-source/keypad.css; the same shape, sizes and timing here).
 *
 *   LiquidityDemoTab.set(on)   the wallet page says so once it knows the wallet's network (liquidity/wallet/network.js)
 *   LiquidityDemoTab.makeRoom(away)   another message takes this spot for a moment (liquidity/nav-pop.js, Madden, Dec 29): true
 *                              slides the tab down behind the lower nav, false brings it back; Demo mode itself doesn't change
 * Where it sits (Madden, Dec 29): on top of whatever is pinned above the lower nav ([data-nav-stack]: the shop's cart bar, the app's
 * Play Blinko bar), else on the lower nav. It rides on that bar frame by frame while the bar slides up or down, so the two stay
 * joined (Madden, Jan 2: coming from the wallet tab, the tab had jumped ahead of the shop's rising cart bar). While the page scrolls
 * down (the thumb moving up) it slides away, also at the page's end, so the buttons it covered can be reached; scrolling back up
 * brings it back.
 * The answer is kept in this browser with the wallet's address (localStorage), so every other page (shop, Points, Blinko) shows the
 * tab in its first frame without asking the server, and only while that same wallet is connected (the wallet module's saved wallet,
 * assets/js/wallet/ofid-wallet.js). It rises once per session (sessionStorage); after that it is simply there (the app's page turn
 * keeps it in place, liquidity/page-turn.css). Pages with no lower nav show nothing. Looks: liquidity/demo-tab.css.
 * Load it at the end of <body> as a plain script, after the lower nav.
 */
(function () {
  "use strict";
  const KEY = "lq-demo-wallet";     // the wallet the wallet page last found in Demo mode
  const RISEN = "lq-demo-risen";    // the tab already rose this session
  // area: "localStorage" or "sessionStorage", read inside try (a page may be refused its storage)
  const keep = (area, k, v) => { try { if (v == null) window[area].removeItem(k); else window[area].setItem(k, v); } catch (e) { /* storage off */ } };
  const read = (area, k) => { try { return window[area].getItem(k); } catch (e) { return null; } };
  const wallet = () => { try { return (JSON.parse(read("localStorage", "ofid_wallet")) || {}).address || null; } catch (e) { return null; } };
  const demoNow = () => { const w = wallet(); return Boolean(w && read("localStorage", KEY) === w); };

  let tab = null;
  let on = false;       // Demo mode, for this wallet
  let away = false;     // another message has the spot for a moment (makeRoom)
  let scrolled = false; // the page is being scrolled down: out of the way until it scrolls back up

  // The tab shows when Demo mode is on, unless a message has its spot or the page is scrolling down
  function paint(still) {
    if (!tab) return;
    if (!still) tab.classList.remove("is-still");
    tab.classList.toggle("on", on && !away && !scrolled);
  }

  // On top of the bars pinned above the lower nav, else on the lower nav (demo-tab.css). A bar's top is read from its CSS bottom, its
  // height and how far it is slid down right now, never from where the screen says it is: a phone's address bar hiding on scroll
  // grows the screen and would move it. A bar slid fully away (the empty cart) has its top at the screen's bottom, so it counts nil.
  const shown = (el) => el && el.getClientRects().length > 0;
  const bars = () => [...document.querySelectorAll("[data-nav-stack]")].filter(shown);
  let base = 0;   // the tab's own spot on the lower nav, px from the screen's bottom
  function spot() {
    let b = base;
    for (const bar of bars()) {
      const css = getComputedStyle(bar), slid = new DOMMatrixReadOnly(css.transform).m42;
      b = Math.max(b, (parseFloat(css.bottom) || 0) + bar.offsetHeight - slid);
    }
    return b;
  }
  let riding = 0;   // the frame request while a bar is on the move
  function place() {
    if (!tab) return;
    tab.style.bottom = `${spot()}px`;
    if (riding) return;
    const ride = () => {
      tab.style.bottom = `${spot()}px`;
      riding = bars().some((bar) => bar.getAnimations().length) ? requestAnimationFrame(ride) : 0;
    };
    riding = requestAnimationFrame(ride);
  }
  function measure() {
    if (!tab) return;
    tab.style.bottom = "";
    base = parseFloat(getComputedStyle(tab).bottom) || 0;
    place();
  }
  // Follows a bar as it comes and goes. The whole page is watched, not the bar itself: this script loads right after the lower
  // nav, and the shop's cart bar comes later in the page (shop.html), so it isn't there yet when the tab is made.
  function watchStack() {
    new MutationObserver((list) => { if (list.some((m) => m.target.hasAttribute?.("data-nav-stack"))) place(); })
      .observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"] });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", place, { once: true });   // a bar further down the page, always up (the app's Play Blinko bar)
    addEventListener("resize", measure);
  }

  // Scrolling down hides it, scrolling up (a clear move, not the bounce at the page's end) brings it back; at the top it shows
  let lastY = scrollY, moved = 0;
  addEventListener("scroll", () => {
    const y = scrollY, end = document.scrollingElement.scrollHeight - innerHeight;
    const dy = y - lastY;
    lastY = y;
    if (y <= 4) { moved = 0; if (scrolled) { scrolled = false; paint(); } return; }
    if (y >= end - 2 && dy < 0 && dy > -24) return;   // the bounce at the page's end is not a scroll back up
    moved = Math.sign(dy) === Math.sign(moved) ? moved + dy : dy;
    if (moved > 8 && !scrolled) { scrolled = true; paint(); }
    else if (moved < -24 && scrolled) { scrolled = false; paint(); }
  }, { passive: true });

  function make() {
    const tabs = document.querySelector("body > .tabs");
    if (!tabs) return null;
    const el = document.createElement("div");
    el.className = "lq-demo-tab";
    el.setAttribute("role", "status");
    el.innerHTML = '<i class="lq-rec" aria-hidden="true"></i><b>Demo mode</b>';
    el.title = "Test tokens on Solana devnet, no real money";
    tabs.before(el);   // behind the lower nav (its z-index is lower), so it rises out from under it
    return el;
  }

  function show(isOn) {
    const html = document.documentElement;
    on = isOn;
    if (!isOn) {
      paint();
      delete html.dataset.demoTab;
      return;
    }
    if (!tab) { tab = make(); if (!tab) return; watchStack(); }
    html.dataset.demoTab = "";
    measure();
    if (read("sessionStorage", RISEN)) { tab.classList.add("is-still"); paint(true); return; }   // already up: no second rise
    keep("sessionStorage", RISEN, "1");
    requestAnimationFrame(() => requestAnimationFrame(() => paint()));
  }

  function set(on) {
    const w = wallet();
    keep("localStorage", KEY, on && w ? w : null);
    if (!on) keep("sessionStorage", RISEN, null);
    show(demoNow());
  }

  show(demoNow());
  addEventListener("pageshow", (ev) => { if (ev.persisted) show(demoNow()); });   // back to a page kept in memory
  addEventListener("ofid-wallet:change", () => show(demoNow()));                  // a disconnect takes it down (ofid-wallet.js)
  addEventListener("storage", (ev) => { if (ev.key === KEY || ev.key === "ofid_wallet" || ev.key === null) show(demoNow()); });

  // The tab steps down behind the lower nav while another message uses its spot, then comes back (nav-pop.js)
  function makeRoom(step) {
    away = Boolean(step);
    place();
    paint();
  }

  window.LiquidityDemoTab = Object.freeze({ set, makeRoom });
})();
