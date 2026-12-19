# Giddy's Blinko: iOS and Android apps (Capacitor)

The store apps wrap the same game files as the website. Decisions are in `../docs/App-Store-plan.md`.

## What is here
- `package.json`: Capacitor 9 (core, CLI, iOS, Android) and the official Haptics and Share plugins. Needs Node 24 or newer.
- `build-www.js`: copies the game into `www/` (ignored by git). In that copy only it turns off the update banner and the Solana row,
  passes the app's `onAction` hook, and loads `native/capacitor.js` and `native/blinko-native.js` before `src/main.js`.
- `native/blinko-native.js`: the app's extras, listening only to the game's public events. A light haptic tap on each ball the player drops
  (and a firmer one at the end of a round), a SHARE SCORE button on the game-over panel, and Game Center on iPhone and iPad
  (quiet sign-in, each round's points sent to leaderboard `com.ofidcrypt.giddysblinko.points`, the home-screen trophy opens Game Center).
  In a plain browser it does nothing.
- `ios/`: the Xcode project (Swift Package Manager, no CocoaPods). `ios/App/App/GameCenterPlugin.swift` is the app's own small Game Center
  plugin, registered by `BlinkoBridgeViewController.swift`; `App.entitlements` turns on Game Center. Portrait only.
- `android/`: the Android Studio / Gradle project. Portrait only. Game Center is iOS only; Android has no leaderboard yet.

## Commands (run in this folder)
- `npm ci` once, then `npm run sync` after any change to the game: copies the game into both projects.
- `npm run sync:android` / `npm run sync:ios` for one side; `npm run open:android` / `npm run open:ios` open the native IDE.

## Cloud builds (no Mac needed)
- **Android:** `.github/workflows/giddys-blinko-android.yml` runs the game's tests and builds a debug APK on every pull request that touches
  the game, or by hand from the Actions tab. The APK is kept as a download on the run for 14 days. It installs on a phone with
  "install unknown apps" on; it is not the Play Store file (that needs the upload key, added later as repository secrets).
- **iOS:** `codemagic.yaml` (repository root) builds, signs with the App Store Connect API key stored in Codemagic and sends the build to
  TestFlight. Its header lists the four things to set up first. It only runs when started by hand.

## Not in the repo, ever
Signing keys, certificates, provisioning profiles, keystores, `google-services.json`, `.env` files. They live only in Codemagic's settings
or GitHub's repository secrets.
