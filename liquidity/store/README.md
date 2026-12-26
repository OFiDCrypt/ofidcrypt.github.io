# Liquidity store

The storefront, cart and checkout that Giddy's Shop runs on. OFiDCrypt Commerce stores reuse it unchanged.

A store is three things:
1. A page (like `shop.html`) with the brand pack, `liquidity/core.css`, `store.css` and `<main data-store="stores/NAME/store.json">`.
2. A data file, `stores/NAME/store.json`: name, copy, products, how each token looks, shipping regions, order server address. Which tokens checkout accepts, and under which group headings, comes from the order server (`GET /api/checkout/tokens`, set in giddy-key-swaps checkoutTokens.js).
3. Media in `stores/NAME/media/`.

Files here:
- `store.js` storefront: products, product sheet, cart sheet, bubble.
- `checkout.js` three steps: delivery, payment (wallet and token), pay (exact amount held, wallet signs, server confirms).
- `checkout-live.js` the order server routes (`/api/checkout/order`, `/confirm`, `/order/:id`, `/api/prices`, `/api/balances`) and the site wallet module (`assets/js/wallet`, Wallet Standard; more wallet providers plug in there).
- `checkout-demo.js` stand-ins for previews: no server, no wallet, nothing charged.
- `distributor.js` optional plug-in: a second place to buy, such as Amazon (see below).
- `cart.js`, `sheets.js`, `format.js` small shared parts.

Checkout switches:
- `checkout.enabled` false keeps the Checkout button off ("Checkout opens soon").
- `checkout.mode` "live" or "demo".
- `?testcode=CODE` (from the shop bot's /testcode) opens checkout in that tab only, with the hidden test item.

Second place to buy (optional, `distributor.js`):
- `distributor.name` in the store file turns on a small "Also on NAME" link above the products. With no `distributor` block it stays hidden and nothing changes.
- When a shopper picks it, each Add to cart becomes Buy on NAME, opening the product's `distributorUrl`, or `distributor.storeUrl` when the product has none. "Buy here instead" switches back. The cart is kept either way, and the choice lasts for the browser tab.
- Addresses not known yet: leave them empty. Those buttons show "Coming soon on NAME" switched off, and the store link shows a Coming soon badge. Fill in the addresses to swap them for links; remove the `distributor` block to take the switch away.
- `distributor.logo` (optional): a small image of the distributor's own mark, shown left of each button's words, which then shorten to "Coming soon" or "Buy". Use the distributor's official logo file.
- Only https addresses are used.
