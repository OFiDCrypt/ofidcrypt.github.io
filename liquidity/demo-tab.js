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

  function show(on) {
    const html = document.documentElement;
    if (!on) {
      if (tab) tab.classList.remove("on");
      delete html.dataset.demoTab;
      return;
    }
    tab = tab || make();
    if (!tab) return;
    html.dataset.demoTab = "";
    if (read("sessionStorage", RISEN)) { tab.classList.add("on", "is-still"); return; }   // already up: no second rise
    keep("sessionStorage", RISEN, "1");
    requestAnimationFrame(() => requestAnimationFrame(() => tab.classList.add("on")));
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
  function makeRoom(away) {
    if (!tab || !demoNow()) return;
    tab.classList.remove("is-still");
    tab.classList.toggle("on", !away);
  }

  window.LiquidityDemoTab = Object.freeze({ set, makeRoom });
})();
