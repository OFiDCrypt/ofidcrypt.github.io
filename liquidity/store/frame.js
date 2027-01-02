// Liquidity store: the store page's shared frame, drawn once for every store page (shop.html, pages/store.html): the cart bar,
// the shade behind sheets, the product, cart and checkout sheets, and the little message tab. One copy, so every store's sheets
// are the same (selling step 3: every store shares one checkout). store.js calls mountFrame() first, before it looks anything up.
// Styles: store.css, core.css (.play-bar, .btn-lg) and nav-pop.css. A page that already has the sheets keeps its own.

const FRAME = `
<!-- Cart bar: the Blinko tab's Play bar (core.css .play-bar, .btn-lg), pinned above the lower nav while the cart has something in it (Madden, Dec 28) -->
<div class="play-bar cart-bar" id="cartBar" data-nav-stack>
  <button class="btn btn-primary btn-lg" type="button" data-open="cart"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8zm4 0a3 3 0 0 1 6 0"/></svg>My cart <span class="count" id="cartBarCount"></span></button>
</div>

<div class="scrim" id="scrim"></div>

<section class="bsheet" id="product" role="dialog" aria-modal="true" aria-labelledby="pH">
  <span class="grab"></span>
  <div class="gallery" id="gallery"></div>
  <div class="dots" id="dots"></div>
  <h2 id="pH"></h2>
  <div class="price" id="pPrice"></div>
  <p class="lead" id="pDesc"></p>
  <button class="btn btn-primary" type="button" id="pAdd">Add to cart</button>
  <a class="btn btn-primary" id="pAway" hidden></a>
  <button class="cancel" type="button" data-close>Close</button>
</section>

<section class="bsheet" id="cart" role="dialog" aria-modal="true" aria-labelledby="cartH">
  <span class="grab"></span>
  <h2 id="cartH">Your cart</h2>
  <div class="dev" id="pendingBox" hidden><b>We're still checking your last payment</b>It was sent from your wallet. <button class="linkbtn" type="button" id="pendingCheck">Check now</button></div>
  <div class="lines" id="lines"></div>
  <button class="btn" type="button" id="addTest" hidden>Add the test item</button>
  <div class="in" id="cartMore">
    <div class="list sum" id="cartSum"></div>
    <div class="dev" id="coClosed"><b>Checkout opens soon</b>You can keep your cart; it stays in this browser.</div>
    <div class="btn-row">
      <button class="btn" type="button" id="clear">Clear</button>
      <button class="btn btn-primary" type="button" id="toCheckout">Checkout</button>
    </div>
  </div>
  <button class="cancel" type="button" data-close>Keep shopping</button>
</section>

<section class="bsheet" id="checkout" role="dialog" aria-modal="true" aria-labelledby="coH">
  <span class="grab"></span>
  <div class="in" id="coBody"></div>
</section>

<!-- The little message ("... added"): a tab that rises from behind the lower nav or the cart bar (liquidity/nav-pop.js, nav-pop.css) -->
<div class="nav-pop" id="toast" role="status"></div>
`;

/** Adds the frame to the end of the page's body, once (a page that already holds the cart sheet is left as it is) */
export function mountFrame(doc = document) {
    if (doc.getElementById('cart')) return false;
    doc.body.insertAdjacentHTML('beforeend', FRAME);
    return true;
}
