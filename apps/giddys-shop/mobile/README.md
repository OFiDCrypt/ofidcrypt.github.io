# Giddy's Shop: iOS and Android apps (Capacitor)

One app, one codebase, built from the same pages as the website (shop, wallet, redeem). The plan and the store rules behind it are
in `../docs/App-plan.md`. App ID `ca.giddys.shop`, name "Giddy's Shop". Nothing here is sent to a store without Madden's word.

## What is here
- `package.json`: Capacitor 9 (core, CLI, iOS, Android) and the official App, Browser, Haptics and Share plugins, plus
  `capacitor-secure-storage-plugin` 0.15.0 (pinned, the same one Blinko uses). Needs Node 24 or newer.
- `native/features.js`: the one table of what each store's build turns on. Apple: wallet, Redeem and token checkout off until
  OFiDCrypt incorporates. Android: all on, including Swap and buy/sell, which open in the app (a partner's own checkout opens in a browser tab).
- `build-www.js --platform android|ios`: copies the built site (`dist/`) into `www/` for that platform only. Pages the row turns off
  are not in the copy at all. Adds the app's scripts to the top of each page's head; the pages' own files are not changed.
- `native/shop-native.js`: links to pages the app carries open in the app, everything else in the phone's browser; the site's lower nav
  with Cash Wheel turned into Points; Apple's Checkout opens giddys.ca; Android back button; haptics; a Share button on products.
- `native/points.html` + `native/points.js`: the Points tab, the points engine's own panel (`liquidity/points/`, a copy of the engine's
  `panel/`) as app `giddys-shop`. "Points have no cash value" is on the page. Link Giddy's Blinko brings Blinko points in.
- `native/sign-in-return.js` + `android/.../SignInTabPlugin.java`: Google sign-in (Privy) on Android. Google refuses to sign in inside
  the app's web view, so its page opens in a browser tab, and Privy sends people back to `https://shop.giddys.ca/app-signin`, which
  the app claims as an App Link (`AndroidManifest.xml`). The app then reopens the page the sign-in started on with Privy's values,
  and the Privy plug-in finishes it. The website side (the return page and `/.well-known/assetlinks.json`) is
  `../site/` on the website branch `shop-app-signin-page`.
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
- Google sign-in: opens in a browser tab and comes back to the app (above). Needs, in Privy's dashboard: Domains `https://localhost`
  and `https://shop.giddys.ca`; Advanced > Allowed OAuth redirect URLs `https://shop.giddys.ca/app-signin`. The return page and
  assetlinks.json must be live on shop.giddys.ca, with the Play app signing SHA-256 in assetlinks.json for the no-tap return.
- Privy: without `https://localhost` in the allowed domains, no sign-in starts in the app (email included).
  reCAPTCHA (Redeem): add `localhost` to the key's domains.
- Link Giddy's Blinko opens blinko.giddys.ca in the browser; check whether Android hands it to the Blinko app.
- Apple's Checkout opens giddys.ca, where the cart starts empty (the app's cart stays in the app).
