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
- `checkout-test.js` the test shop (the Giddy's Shop app's test mode): the server's test shop routes, products from the server, payments on Solana's devnet and Square's sandbox only. No real money.
- The totals: once the server answers `POST /api/checkout/quote` (or the test shop's quote), the page shows its numbers, sales tax included; until then it works them out the same way without tax.
- `pay-card.js` card payments, provider-neutral: asks the order server which card provider is on (`GET /api/payments/config`), draws that provider's form, pays through `POST /api/payments/card/pay`. The server prices the cart; card numbers stay in the provider's form.
- `card-square.js` the Square card form (Web Payments SDK, loaded from Square only when the form opens). `card-demo.js` is its stand-in for demo previews. Another provider is one more adapter file with the same three exports (`mount`, `tokenize`, `unmount`) and one more entry in `cardAdapters`.
- `distributor.js` optional plug-in: a second place to buy, such as Amazon (see below).
- `cart.js`, `sheets.js`, `format.js` small shared parts.

Checkout switches:
- `checkout.enabled` false keeps the Checkout button off ("Checkout opens soon").
- `checkout.mode` "live", "demo" or "test". A "test" store has `productsFrom` (its products come from the server, which the owner edits at admin.giddys.ca/test-shop), `checkout.app` "test", and `explorer` + `explorerQuery` for devnet's explorer. `notice.always` shows the notice while checkout is open too.
- `checkout.demo` (live stores): while live checkout is off and the owner has the test shop on, the store's own Checkout runs the test checkout on the store's own products, marked Demo. `demo.store` names the store file whose payment settings it uses (Square sandbox cards, devnet tokens), `demo.button` the button's words and `demo.note` the note in checkout. The server prices the store's own products for it (giddy-key-swaps testShop/, catalog "shop").
- Card: the Card tile turns on by itself when the order server has a card provider on (giddy-key-swaps `PAYMENTS_CARD_PROVIDER`), and shows Coming soon otherwise. `checkout.card` holds only its label and note; `checkout.app` (default "shop") is the app tag the server prices and reports by.
- `?testcode=CODE` (from the shop bot's /testcode) opens checkout in that tab only, with the hidden test item.

Second place to buy (optional, `distributor.js`):
- `distributor.name` in the store file turns on a small "Also on NAME" link above the products. With no `distributor` block it stays hidden and nothing changes.
- When a shopper picks it, each Add to cart becomes Buy on NAME, opening the product's `distributorUrl`, or `distributor.storeUrl` when the product has none. "Buy here instead" switches back. The cart is kept either way, and the choice lasts for the browser tab.
- Addresses not known yet: leave them empty. Those buttons show "Coming soon on NAME" switched off, and the store link shows a Coming soon badge. Fill in the addresses to swap them for links; remove the `distributor` block to take the switch away.
- `distributor.logo` (optional): a small image of the distributor's own mark, shown left of each button's words, which then shorten to "Coming soon" or "Buy". Use the distributor's official logo file.
- Only https addresses are used.
