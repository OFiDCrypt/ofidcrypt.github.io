/* Token drawer: a token's card, drawn as a drawer that slides up out of the lower nav (the shared drawer, liquidity/drawer.js,
   the same glass and slide as Ask Giddy). The Giddy's Shop app opens it in place of the website's token page, so the app
   never shows a wrapped website page (Madden, Dec 27, 2026). The website itself keeps its Details links to the token page;
   it loads this module (wallet-page.js) but only the app calls it, from one place: native/shop-native.js in the app.

   Everything it shows comes from the token's own card on the wallet page (.tcard): the picture, name and line under it,
   the price and today's change, what is held and its value, and the card's own buttons (Buy, Lock value, Swap ...), copied
   without the Details link. So a change to a card on the website (a new button, a new wording, prices) shows in the drawer
   with no edit here. While it is open it follows the card, so a price refresh shows in the drawer too.

   window.LiquidityTokenDrawer.open(card)   card: the .tcard element (the Details link's own card) */
import { createDrawer } from "../drawer.js";

const CSS = new URL("./token-drawer.css", import.meta.url).href;
const DETAILS = 'a[href*="tokens"]';   // the card's link to the website's token page, left out of the drawer

let drawer = null;
let watch = null;   // follows the open card's numbers
let shownCard = null;

function ensure() {
  if (drawer) return drawer;
  if (!document.querySelector(`link[href="${CSS}"]`)) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = CSS;
    document.head.append(l);
  }
  drawer = createDrawer({
    anchor: document.querySelector(".tabs"),
    className: "tdrawer",
    labelledBy: "tdrawerT",
    grips: [".tdrawer-head"],
    lock: "token-drawer",
    html: `<button class="tabs-drawer-line" type="button" aria-label="Close"></button>
      <header class="tdrawer-head">
        <img class="tdrawer-coin" alt="" width="48" height="48">
        <div class="tdrawer-name"><h2 id="tdrawerT"></h2><p></p></div>
        <div class="tdrawer-price"><b></b><em class="chg"></em></div>
      </header>
      <div class="tdrawer-stats">
        <div><span>I hold</span><b data-k="qty"></b></div>
        <div><span>Value</span><b data-k="value"></b></div>
      </div>
      <div class="tdrawer-actions"></div>`,
    onToggle: (on) => {
      if (on) drawer.el.focus({ preventScroll: true });
      else { watch?.disconnect(); watch = null; shownCard = null; }
    },
  });
  // A button in the drawer closes it first, then does what the card's button does (its own onclick), so a swap or buy
  // sheet opens where the person is, with the drawer out of the way.
  drawer.el.querySelector(".tdrawer-actions").addEventListener("click", (e) => { if (e.target.closest("button, a")) drawer.close(); }, true);
  return drawer;
}

// The card's numbers into the drawer: called on open and whenever the card changes while open
function fillNumbers(card, el) {
  const stats = [...card.querySelectorAll(".stats > div")];
  const byLabel = (word) => stats.find((d) => d.querySelector("span")?.textContent.trim().toLowerCase() === word);
  const price = byLabel("price"), hold = byLabel("i hold"), value = byLabel("value");
  el.querySelector(".tdrawer-price b").textContent = price?.querySelector("b")?.textContent || "";
  const chg = price?.querySelector("em");
  const out = el.querySelector(".tdrawer-price em");
  out.textContent = chg?.textContent || "";
  out.className = chg?.className || "chg";
  el.querySelector('[data-k="qty"]').textContent = hold?.querySelector("b")?.textContent || "—";
  el.querySelector('[data-k="value"]').textContent = value?.querySelector("b")?.textContent || "";
}

function open(card) {
  if (!card) return;
  const d = ensure(), el = d.el;
  shownCard = card;
  const img = card.querySelector(".ttop img");
  // The coin fades in once its picture is ready (token-drawer.css .is-ready), never pops in
  const coin = el.querySelector(".tdrawer-coin"), src = img?.getAttribute("src") || "";
  if (coin.getAttribute("src") !== src) {
    coin.classList.remove("is-ready");
    coin.onload = () => coin.classList.add("is-ready");
    coin.src = src;
  }
  if (coin.complete && coin.naturalWidth) coin.classList.add("is-ready");
  el.querySelector("h2").textContent = card.querySelector(".ttop h3")?.textContent || "";
  el.querySelector(".tdrawer-name p").textContent = card.querySelector(".ttop p")?.textContent || "";
  fillNumbers(card, el);
  // The card's own buttons, as they are on the website, minus the link to the token page
  const actions = el.querySelector(".tdrawer-actions");
  actions.replaceChildren(...[...card.querySelectorAll(".row-actions > *")].filter((b) => !b.matches(DETAILS)).map((b) => {
    const c = b.cloneNode(true);
    c.removeAttribute("id");
    c.classList.remove("btn-sm");
    return c;
  }));
  watch?.disconnect();
  watch = new MutationObserver(() => { if (shownCard === card) fillNumbers(card, el); });
  watch.observe(card.querySelector(".stats") || card, { subtree: true, childList: true, characterData: true, attributes: true });
  d.open();
}

window.LiquidityTokenDrawer = Object.freeze({ open, close: () => drawer?.close() });
