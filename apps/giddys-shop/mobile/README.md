# Giddy's Shop: iOS and Android apps (Capacitor)

One app, one codebase, built from the same pages as the website (shop, wallet, redeem). The plan and the store rules behind it are
in `../docs/App-plan.md`. App ID `ca.giddys.shop`, name "Giddy's Shop". Nothing here is sent to a store without Madden's word.

## What is here
- `package.json`: Capacitor 9 (core, CLI, iOS, Android) and the official App, Browser, Haptics and Share plugins, plus
  `capacitor-secure-storage-plugin` 0.15.0 (pinned, the same one Blinko uses). Needs Node 24 or newer.
- `native/features.js`: the one table of what each store's build turns on. Apple: wallet, Redeem and token checkout off until
  OFiDCrypt incorporates. Android: all on. Swap and buy/sell (Banxa) always open in the browser.
- `build-www.js --platform android|ios`: copies the built site (`dist/`) into `www/` for that platform only. Pages the row turns off
  are not in the copy at all. Adds the app's scripts to the top of each page's head; the pages' own files are not changed.
- `native/shop-native.js`: links to pages the app carries open in the app, everything else in the phone's browser; the site's lower nav
  with Cash Wheel turned into Points; Apple's Checkout opens giddys.ca; Android back button; haptics; a Share button on products.
- `native/points.html` + `native/points.js`: the Points tab, the points engine's own panel (`liquidity/points/`, a copy of the engine's
  `panel/`) as app `giddys-shop`. "Points have no cash value" is on the page. Link Giddy's Blinko brings Blinko points in.
- `native/secure-kv.js`: keeps the Points account (player key and refresh token) in the Keychain / Keystore. Android backups leave the
  plugin's file out (`android/app/src/main/res/xml/`).
- `icon/`: the store icons (`icon-1024.png` for the App Store, `play-store-512.png` for Play), made from the Giddy's Shop bag logo
  (`brands/ofidcrypt/media/giddys-logo.webp`) on the brand's dark background. The Android launcher icons (adaptive, all densities,
  round), the splash screens and the iOS app icon are made from the same logo.
- `version.json`: the version shown in the stores. Raise `code` by one for each store upload.
- `android/`, `ios/`: the native projects (Swift Package Manager on iOS, no CocoaPods). Portrait only.

## Commands (run in this folder)
- Build the website first at the repository root: `npm ci && npm run build`.
- `npm ci` once here, then `npm run sync:android` or `npm run sync:ios` (copies the pages for that platform, then `cap sync`).
- `npm test` runs the app's tests (no packages needed).

## Cloud builds
- **Android test APK:** `.github/workflows/giddys-shop-android.yml` runs the tests and builds a debug APK on pushes to
  `giddys-shop-app` and on pull requests. The APK is a download on the run for 14 days.
- **Store builds:** `codemagic.yaml` workflows `giddys-shop-android` (signed .aab to Play internal testing, as a draft) and
  `giddys-shop-ios` (TestFlight). Both are started by hand in Codemagic.

## Before the first Play upload (Play Console)
1. The first bundle sets the package name for good: it must be `ca.giddys.shop`.
2. Make this app's own upload key and add it in Codemagic as `giddys_shop_upload` (same steps as Blinko's README).
3. Give the Play service account access to Giddy's Shop.
4. App content: Financial features declaration (non-custodial software wallet), Data safety, privacy policy link, content rating, ads.
5. Closed test with 12 testers for 14 days before production (personal developer account).

## To check on a test build
- Wallet sign-in: Google may refuse its sign-in inside an app web view; email sign-in may be needed in the app.
- Privy: add the app address `https://localhost` to the allowed origins. reCAPTCHA (Redeem): add `localhost` to the key's domains.
- Link Giddy's Blinko opens blinko.giddys.ca in the browser; check whether Android hands it to the Blinko app.
- Apple's Checkout opens giddys.ca, where the cart starts empty (the app's cart stays in the app).
