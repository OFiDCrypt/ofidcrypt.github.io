# Giddy's Blinko: iOS and Android apps (Capacitor)

The store apps wrap the same game files as the website. Decisions are in `../docs/App-Store-plan.md`.

## What is here
- `package.json`: Capacitor 9 (core, CLI, iOS, Android) and the official Haptics and Share plugins. Needs Node 24 or newer.
- `build-www.js`: copies the game into `www/` (ignored by git). In that copy only it turns off the update banner and the Solana row,
  passes the app's `onAction` hook, and loads `native/capacitor.js` and `native/blinko-native.js` before `src/main.js`.
- `native/blinko-native.js`: the app's extras, listening only to the game's public events. A light haptic tap on each ball the player drops
  (and a firmer one at the end of a round), a SHARE SCORE button on the game-over panel, and Game Center on iPhone and iPad
  (quiet sign-in, each round's points sent to leaderboard `ca.giddys.blinko.points`, the home-screen trophy opens Game Center).
  In a plain browser it does nothing.
- `native/secure-store.js`: keeps the account's two secrets, the player key and the points engine's refresh token, in the iPhone Keychain or
  the Android Keystore through `capacitor-secure-storage-plugin` 0.15.0 (MIT, by martinkasa; pinned). Everything else the engine host keeps
  (round tickets, the outbox, the last synced profile) stays in web storage. The 15-minute access token is only ever in memory. See
  "Secure storage" below.
- `native/start-game.js`: starts `src/main.js` once the secure store has been read, so the engine host finds the saved account.
- `ios/`: the Xcode project (Swift Package Manager, no CocoaPods). `ios/App/App/GameCenterPlugin.swift` is the app's own small Game Center
  plugin, registered by `BlinkoBridgeViewController.swift`; `App.entitlements` turns on Game Center. Portrait only.
- `android/`: the Android Studio / Gradle project. Portrait only. Game Center is iOS only; Android has no leaderboard yet.

## Family version (Dec 30)
This mobile/ folder is the same on the website branch (redesign) and the Play branch (blinko-play-testing) since Dec 31, so a Play
build is a plain copy of the whole `apps/giddys-blinko/` folder from redesign: nothing in it is kept or edited by hand on
blinko-play-testing (named play-testing until Jan 1, 2027). The
website never uses mobile/. The family build also sends `X-Edition: family` to the points engine (`../src/engineHost.js`), and the
engine leaves wallets, NFT cards and crypto items out on its side too (points-engine `src/editions.js`). Card copies stay on the account.
Google Play's Families policy applies because the Play app's target age includes children. `native/family-build.js` turns on the game's
family version (`../src/familyMode.js`, which lists every change) in every store build; `BLINKO_FAMILY=0 npm run sync` leaves it out.
The Android project has no Bluetooth plug-in or Bluetooth and location permissions (`android-extras/README.md`). Crash reports and
usage counts go to our own points engine (`../src/appReports.js`), with no outside service.

## Commands (run in this folder)
- `npm ci` once, then `npm run sync` after any change to the game: copies the game into both projects.
- `npm run sync:android` / `npm run sync:ios` for one side; `npm run open:android` / `npm run open:ios` open the native IDE.

## Cloud builds (no Mac needed)
- **Android:** `.github/workflows/giddys-blinko-android.yml` runs the game's tests and builds a debug APK on every pull request that touches
  the game, or by hand from the Actions tab. The APK is kept as a download on the run for 14 days. It installs on a phone with
  "install unknown apps" on. The same run also builds the release bundle unsigned, to check it; the signed Play Store bundle
  comes from Codemagic (see "Google Play internal testing" below).
- **iOS:** `codemagic.yaml` (repository root) builds, signs with the App Store Connect API key stored in Codemagic and sends the build to
  TestFlight. Its header lists the four things to set up first. It only runs when started by hand.

## Secure storage
- `build-www.js` hands `GBlinko.EngineHost.create` the `storage` object from `native/secure-store.js` and the app's `client` (`ios` or
  `android`, sent as X-Client). The website is unchanged: there the engine host keeps using localStorage.
- Moving from older builds: a player key or refresh token still in web storage is copied into the secure store, and removed from web
  storage only after that copy succeeded. If the secure store fails or doesn't answer within 8 seconds, nothing is deleted and no new
  secret is written to web storage; the move is tried again at the next start.
- Android backups: `android/app/src/main/res/xml/backup_rules.xml` (Android 11 and older) and `data_extraction_rules.xml` (Android 12 and
  newer) leave the plugin's file `cap_sec.xml` out of cloud backups and phone-to-phone copies. Its contents are encrypted with a Keystore
  key that never leaves the phone, so a restored copy couldn't be read anyway. The game's settings and progress in web storage are still
  backed up. `@capacitor/preferences` is not used: it isn't encrypted, so it would only ever be for harmless settings.
- Tests: `tests/secure-store.test.js` (runs with the game's `node --test`) fakes the plugin and checks the move, the failure cases, the
  real engine host reading and rotating the refresh token, the recovery code rules and the backup rule files.

## Keeping a guest's account
A player who taps PLAY FOR POINTS gets a points account that exists only as the player key on this phone.
- **Deleting and reinstalling on an iPhone:** Keychain items usually survive, so the account comes back by itself. Apple doesn't promise this.
- **New iPhone:** set up from an encrypted backup or iCloud backup, the Keychain items come along (this plugin doesn't mark them
  "this device only"). Set up as a new phone, they don't.
- **Android, reinstall or new phone:** the account does not come back by itself. The Keystore key is deleted with the app and the
  backup rules keep the secrets out of backups. The game's local settings may come back from a backup, but the points, unlocks and
  leaderboard place stay with the old key.
- **The way back that always works:** after 3 rounds with an account, the app shows the recovery code once (the player key, selectable,
  with a COPY button), with LATER asking again 5 rounds on. On a fresh install with no account it offers once to type a saved code; the
  code is checked with the engine (`POST /v1/auth/player-key`) before it is kept. When email sign-in comes (the account service), the
  same screen gets a sign-in button.

## Checking on a phone (the fake in the tests can't show these)
Android test APK from this pull request's Actions run, then:
1. Fresh install: the "Played before?" card shows once; PLAY dismisses it.
2. PLAY FOR POINTS, play 3 rounds, close and reopen: the "Keep your account" card shows the code; COPY puts it on the clipboard; the
   code can also be selected by hand. Close and reopen again: the account is still signed in.
3. Uninstall, reinstall, "ENTER CODE", paste the code: the points and unlocks come back. A wrong code says "Code not recognised".
4. Updating over the current build 61 app (not a fresh install): the account carries over and is still signed in.
TestFlight on an iPhone: steps 1 and 2, then delete and reinstall: the account should come back without the code (Keychain).

## Google Play internal testing (first upload)
The app ID is `ca.giddys.blinko`, as set in Play Console. The version code is the game's build number (GB.BUILD), so every upload is
higher than the last; set BLINKO_VERSION_CODE in Codemagic to upload the same game build twice. The release targets Android API 37.

1. **Make the upload key (once, on a Mac or PC):** Android Studio: Build > Generate Signed Bundle/APK > Android App Bundle > Create new.
   Or with Java installed:
   `keytool -genkey -v -keystore blinko-upload.jks -storetype JKS -keyalg RSA -keysize 2048 -validity 10000 -alias upload`
   Use a strong password. Keep the `.jks` file and its password in your password manager plus one offline copy. Never put it in this
   repository, a chat or an email. Google keeps the separate key that signs what players download (Play App Signing).
2. **Give it to Codemagic:** Team settings > codemagic.yaml settings > Code signing identities > Android keystores: upload the `.jks`,
   enter its password, the alias `upload` and the key password, and name the reference `giddys_blinko_upload`.
3. **Let Codemagic upload to Play (once):** Codemagic sends each build to internal testing as a draft. It needs a Google Play key:
   - Google Cloud Console: create a project (or pick one), enable the **Google Play Android Developer API**, then IAM and Admin >
     Service accounts > Create service account (no role needed). Open it > Keys > Add key > JSON. The file downloads; keep it in your
     password manager. Never put it in this repository, a chat or an email.
   - Play Console > Users and permissions > Invite new users: the service account's email. Under App permissions add Giddy's Blinko
     with **Release apps to testing tracks** only. No account permissions, no Admin.
   - Codemagic > Team settings > Environment variables: name `GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS`, paste the whole JSON file as
     the value, tick Secret, group `google_play`.
4. **Each new version:** in Codemagic, start "Giddy's Blinko Android (signed .aab)" on the branch to ship. When it finishes, Play
   Console > Testing > Internal testing shows a draft release with that version: open it and press Review release, then Start rollout.
   Until you do, no tester gets it.
5. **Before Play accepts the release:** fill in the store listing, content rating, target audience, Data safety (answers in the
   project's Play draft) and the privacy policy and account deletion addresses (blinko.giddys.ca/delete-account).

On your own computer instead of Codemagic: put `storeFile`, `storePassword`, `keyAlias`, `keyPassword` in `android/keystore.properties`
(ignored by git) and run `npm run sync:android`, then `./gradlew bundleRelease` in `android/`.

## Not in the repo, ever
Signing keys, certificates, provisioning profiles, keystores, `google-services.json`, `.env` files. They live only in Codemagic's settings
or GitHub's repository secrets.

## Opening from Trip Sheet (Android App Link, Dec 24)
Trip Sheet's "Open in browser" opens `https://blinko.giddys.ca/#signin=<code>` (and "Link Giddy's Blinko" `#link=<token>`). With this
build installed, Android opens those links in the app, and `native/app-links.js` hands the code or token to the game (only
`https://blinko.giddys.ca/` addresses, only those two hand-offs). Android only does this once the site vouches for the app:
1. In Play Console: Test and release > App integrity > App signing, copy the **SHA-256 certificate fingerprint** of the app signing key.
2. Put it in `apps/giddys-blinko/.well-known/assetlinks.json` in place of `PLAY_APP_SIGNING_SHA256_FROM_PLAY_CONSOLE`
   (keep the colons; a debug or upload key's fingerprint can be added as a second entry in the list for testing).
3. Once merged and live, https://blinko.giddys.ca/.well-known/assetlinks.json must answer with that file. Android checks it when the app is
   installed or updated; Settings > Apps > Giddy's Blinko > Open by default should then show blinko.giddys.ca as verified.
iOS needs Associated Domains (paid Apple Developer account) and an apple-app-site-association file: not done yet.
