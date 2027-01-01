# Giddy's Shop app: the web pages the phone app needs (team 2)

These files are served on **shop.giddys.ca** by `cloudflare/app-links.mjs` (called from `functions/_middleware.js`).
They are part of the website build, unlike `../mobile/`, which stays out of it.

| File | Served at | What it is for |
|---|---|---|
| `app-signin/index.html` | `https://shop.giddys.ca/app-signin` | Where Privy sends people after Google (or Apple) sign-in in the Android app. Android opens the app straight away (App Link); if the browser stays on this page, it hands the sign-in to the app with an `intent:` link. |
| `app-pay/index.html`, `app-pay/app-pay.js` | `https://shop.giddys.ca/app-pay?h=<key>` | The app's card step, in a browser tab: Google Pay on the web won't run inside the app's own web view (Google's OR_BIBED_21). The app hands its cart to the server (`POST /api/payments/card/handoff` on api.giddys.ca), opens this page, and Square's card form and Google Pay button take the payment here. Then the page sends people back to the app (`intent:` link to `/app-paid`, which the app claims); the app asks the server whether the order is paid. |
| `assetlinks.json` | `https://shop.giddys.ca/.well-known/assetlinks.json` | Tells Android that the app `ca.giddys.shop` may open its links here (`/app-signin` and `/app-paid`). |

**App signing key:** `assetlinks.json` holds both of Play's app signing keys' SHA-256 (the Classical key and the
Post-quantum cryptography key, Play Console > Giddy's Shop > Test and release > App integrity > App signing; Madden sent
them Dec 27, 2026). Android accepts the link when either matches the installed app. If Play's key ever changes, replace it there. If
Android can't verify the link, the return page's `intent:` link still brings people back to the app.

**Privy dashboard** (the OFiDCrypt app): Domains must list `https://localhost` (the Android app) and
`https://shop.giddys.ca`; Advanced > Allowed OAuth redirect URLs must list `https://shop.giddys.ca/app-signin`.

The app side lives on the `giddys-shop-play-testing` branch: `mobile/native/sign-in-return.js`, the App Link in
`mobile/android/app/src/main/AndroidManifest.xml`, and the sign-in tab in `MainActivity.java`.
