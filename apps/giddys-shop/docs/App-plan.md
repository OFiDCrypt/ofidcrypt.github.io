# Giddy's Shop app: plan

Branch `giddys-shop-play-testing` (named `giddys-shop-app` until Jan 1, 2027), made from `redesign` at 3a78ecc on 2026-12-26. Nothing here is live or sent to a store.
Rules: one app, one codebase, features switched per platform. Same Capacitor pattern as Giddy's Blinko
(`apps/giddys-blinko/mobile/`) and Trip Sheet (`trip-sheet` repo, `mobile/`). Gold palette unchanged.
Packages: Madden said "Install and build" (Dec 26, 05:12 UTC). Build details: `../mobile/README.md`.

## App
- Name: Giddy's Shop. App ID proposed: `ca.giddys.shop` (matches `ca.giddys.blinko`). It can't change after the first upload.
- Folder: `apps/giddys-shop/mobile/` in this repo, beside Blinko, so it builds from the same live pages.
- `build-www.js` copies the built site pages the app needs into `www/` (bundled in the app, not a live web view),
  per platform, and leaves out what that platform hides.

## Tabs (the site's own lower nav)
The app keeps the pages' own lower nav. In the app, Cash Wheel becomes Points, and buttons for pages a platform leaves out come off.
Checkout is the shop's cart sheet; Redeem is the wallet's Redeem sheet and the Redeem page.

| Tab | Google build | Apple build (until incorporated) |
|---|---|---|
| Shop | shop.html | shop.html |
| Checkout | in app, token checkout with 10% off | opens giddys.ca checkout in the browser |
| Redeem | gift-code Redeem | hidden |
| Wallet | wallet (non-custodial, Privy) | hidden |
| Points | Blinko points and leaderboards from points.giddys.ca, "points with no cash value" | same |

- Swap and buy/sell (Banxa) open in the app on the Google build (Madden, Dec 27), and in the browser on the Apple build while its wallet is off. No Cash Wheel in the app (the Points tab replaces it).

## Platform switch
- One file `native/features.js` holds a single table: `{ android: {...}, ios: {...} }` with
  `wallet`, `redeem`, `tokenCheckout`, `swapInApp`, `banxaInApp`.
- `build-www.js --platform ios|android` writes the matching row into the copy and leaves hidden pages out of that
  copy entirely, so an Apple reviewer can't reach them. The website is unchanged.
- When OFiDCrypt incorporates, flip the `ios` row and rebuild. Every fix lands in both builds.

## Shared code (no duplicates)
- The tab bar is the site's own `.tabs` nav, not a second one.
- Points uses the engine's panel, copied once into `liquidity/points/` for any page to use.
- `native/secure-kv.js` is a general key store for the panel; Blinko's `secure-store.js` is built for Blinko's engine host and stays.

## Packages (all already used in Blinko or Trip Sheet, same versions)
- `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/ios` (^9.2)
- `@capacitor/app` (back button, return links), `@capacitor/browser` (Swap, Banxa, Apple checkout)
- `@capacitor/haptics`, `@capacitor/share` (native extras for Apple rule 4.2)
- `capacitor-secure-storage-plugin` 0.15.0 (points account keys; already allowed)

## Builds
- Android: `.github/workflows/giddys-shop-android.yml` (debug APK on pull requests), signed .aab from Codemagic.
- iOS: new workflows in the root `codemagic.yaml`, TestFlight, started by hand.
- Store submission only on Madden's word.

## To check on a test build
- Privy Google sign-in inside an app web view (Google blocks sign-in in embedded views; email sign-in or the system
  browser may be needed). Privy's allowed origins need the app origin `https://localhost`.
- reCAPTCHA on Redeem needs `localhost` on its key's domain list.
- Points engine: register the shop as an app client (CORS already allows the app origins).
- Apple 4.2: app-only value (tab bar, haptics, share, saved cart, points). Google closed test: 12 testers, 14 days.
- Shop, checkout and wallet pages are team 1's: the app wraps them without editing; page changes go through team 1.
