# Liquidity store

The storefront, cart and checkout that Giddy's Shop runs on. OFiDCrypt Commerce stores reuse it unchanged.

A store is three things:
1. A page (like `shop.html`) with the brand pack, `liquidity/core.css`, `store.css` and `<main data-store="stores/NAME/store.json">`.
2. A data file, `stores/NAME/store.json`: name, copy, products, accepted tokens, shipping regions, order server address.
3. Media in `stores/NAME/media/`.

Files here:
- `store.js` storefront: products, product sheet, cart sheet, bubble.
- `checkout.js` three steps: delivery, payment (wallet and token), pay (exact amount held, wallet signs, server confirms).
- `checkout-live.js` the order server routes (`/api/checkout/order`, `/confirm`, `/order/:id`, `/api/prices`, `/api/balances`) and the site wallet module (`assets/js/wallet`, Wallet Standard; more wallet providers plug in there).
- `checkout-demo.js` stand-ins for previews: no server, no wallet, nothing charged.
- `cart.js`, `sheets.js`, `format.js` small shared parts.

Checkout switches:
- `checkout.enabled` false keeps the Checkout button off ("Checkout opens soon").
- `checkout.mode` "live" or "demo".
- `?testcode=CODE` (from the shop bot's /testcode) opens checkout in that tab only, with the hidden test item.
