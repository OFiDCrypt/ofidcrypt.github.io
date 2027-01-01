# Giddy's Blinko in the App Store and Google Play: plan (Dec 18, 2026)

Status: **scaffold only.** `mobile/` holds the Capacitor settings and a script that gathers the game's files. Nothing has been built for iOS or Android yet, and nothing here needs a Mac of your own.

## What is already in the repo (`apps/giddys-blinko/mobile/`)
- `build-www.js`: copies the game's own files (index.html, manifest, `src/`, `assets/`, `vendor/`) into `mobile/www/` (about 216 files, 41 MB) and writes `app-build.txt` with the build number. Checked: the copy runs the game from a plain web server with no error screen.
- `capacitor.config.json`: app id **`ca.giddysblinko.app`** (see decisions), name "Giddy's Blinko", the game's dark background colour, web folder `www`.
- `package.json`: the three commands (`build:www`, `sync`, `add:ios` / `add:android`). Capacitor itself is installed when the project is first built (`npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android`); my workspace has no package access, so that has not been run.

## How a build works without a Mac
Apple's build tools run only on macOS. A cloud build service rents a Mac for each build, signs the app with your Apple credentials and sends it to **TestFlight** (Apple's test channel; internal testers install it on their own phone without a review). Services that advertise this for Capacitor: Capawesome Cloud, Capgo Build; GitHub Actions' own macOS machines also work. Prices and limits change: compare them when you choose. Debugging inside the iOS simulator still needs a real Mac; cloud builds do not.

## Steps (you do the Apple parts, we do the code)
1. Enrol in the **Apple Developer Program** (yearly fee, identity check; an organisation needs a D-U-N-S number, an individual does not).
2. Create the app in **App Store Connect**: name, bundle id, age rating, privacy answers, a **privacy policy web address**, screenshots, 1024 x 1024 icon without transparency.
3. Create an **App Store Connect API key** and give it to the chosen build service (never to chat or the repo).
4. Pick the build service, run `npm install` in `mobile/`, `npx cap add ios`, `npm run sync`, commit the generated `ios/` folder, run the cloud build.
5. Install from TestFlight on a phone (your wife's) and test.
6. Submit for review.
Android: a Google Play developer account (one-time fee), the same Capacitor project, an `.aab` file; no Mac involved.

## Review risks (be honest with yourself about these)
- **Guideline 4.2 (minimum functionality).** Apple rejects apps that are mainly a website in a frame. Developers report this often. This game has its own files inside the app, works offline and is a real game, which helps. Adding something native helps more: Game Center leaderboards or achievements, haptics, sharing, push notifications. Pick at least one before submitting.
- **Crypto and unlocks.** Apple has special rules about unlocking content or features with cryptocurrency or NFTs and about in-app purchases (App Review Guidelines section 3.1). Characters unlocked by points, card backs and any NFT claim or minting feature must be checked against those rules before the iOS version includes them. The iOS app may need those parts hidden or handled through Apple's purchase system. I have not verified the current wording: read section 3.1 first.
- **Account sign-in.** If an app offers account creation, Apple requires in-app account deletion, and may ask for its own sign-in option if another service's sign-in is offered. Decide this with the Trip Sheet / engine side.

## How the app updates
Store apps update through the store. The game's own "NEW VERSION" banner reads the files inside the app, so it never fires there (it only helps the website and Home Screen shortcut). If you want faster updates without a new review, a live-update service for Capacitor exists, but Apple limits what may change that way; decide later.

## Decisions (Dec 18, 2026)
1. **App id and name:** `ca.giddysblinko.app` and "Giddy's Blinko" (Tokin changed the id from `com.ofidcrypt.giddysblinko` on Dec 19, before any upload). Searching both stores found no listing with that name, but a name is only held once its record exists, so create the App Store Connect record early. The unrelated developer Giddyonics, LLC (binary converter, checklist, racing game) does not clash. An id cannot be changed after release.
2. **Apple account:** individual. OFiDCrypt is a registered sole proprietorship, which Apple treats as an individual (it does not accept trade names or sole proprietorships as organisations). No D-U-N-S number is needed. The seller name on the App Store is your legal name. To show a company name later you would need to incorporate and enrol as an organisation.
3. **Builds:** Codemagic for iOS, GitHub Actions for Android. Keys and certificates live only in those services' private settings, never in this repo (a test in `tests/mobile.test.js` fails if a key file or key text appears in `mobile/`).
4. **Native features (for guideline 4.2):** Game Center leaderboards, haptics on each ball drop, and a share button for scores. Not built yet: they need the Capacitor project first.
5. **Version 1 on both stores is points only.** No wallet, no NFT claim, no EXPB, GIDDY or CADG links. Apple 3.1 bars unlocking content with crypto or NFTs; points earned by playing are fine. Done in build 42: the app copy hides the Solana row of the Account status box and makes no request to any Solana address (`hideSolana: true`, added by `mobile/build-www.js`; the website keeps the row). The coin names on screen are plain "Gold coin" / "Silver coin".
6. **Privacy policy:** a page on blinko.giddys.ca or giddys.ca (giddysblinko.ca was cancelled Dec 31, 2026). If the Railway points engine adds accounts, add in-app account deletion before submitting (Apple requires it when an app has account creation).
7. **Update banner:** off in the app build. `mobile/build-www.js` adds `updateCheck: false` to the copy in `mobile/www/` only; the website keeps its banner. Apple does not allow swapping in new game code after review, so every change ships as a new store version.

## Google Play: the closed test
New personal developer accounts must run a closed test with at least 12 testers opted in for 14 days in a row before they can apply for production access. Plan: create the Play account early, recruit 12 testers (family and friends with Android phones, each needs the Google account email added to the test list), ship a first build to the closed track as soon as Android builds, and keep them opted in for the full 14 days. Confirmed on Google's own help page. You are registering a personal account, so it applies. Start this account first.

## Order of work
1. Push the scaffold (done: builds 41 and 42).
2. You, at the same time: enrol in the Apple Developer Program as an individual, and create the Google Play account and recruit the 12 testers (the 14 days start once a build is in the closed test, so start early).
3. You, after Apple approves the enrolment: create the App Store Connect record to hold "Giddy's Blinko" (it cannot be created before approval), then the App Store Connect API key into Codemagic.
4. Me, in a new chat with package installs on: install Capacitor in `mobile/`, add the iOS and Android projects, the GitHub Actions workflow for Android, the Codemagic file for iOS, then Game Center, haptics and share.
5. Privacy policy page, store listings, screenshots, TestFlight, review.
