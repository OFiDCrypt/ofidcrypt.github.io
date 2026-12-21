# Giddy's Blinko: summary for hand-over (Dec 18, 2026, latest build 44)

## What it is
Giddy's Blinko is a 2D tap game: tap the sky to drop balls, the character at the bottom slides left and right, catch 30 to win, lose after 10 are popped, collect holo cards. The owner (creator of OFiDCrypt, Trixie and Trip Sheet; not a game developer, so explain things plainly) had it as a Unity game. It was rebuilt as HTML5/CSS/JS on **Phaser 3.80.1**. Giddy is female. Characters: Giddy (free), Buster and Rex (locked until the points engine unlocks them).

## Who focuses on what (Dec 18)
- **Main chat:** points engine, accounts and database plan, how the apps connect, Railway, keeping everyone in step.
- **Trip Sheet build:** the Trip Sheet app (now 648); publishes only on Tokin's "Publish" reply.
- **Points planning:** the points spec and the `giddy-key-swaps` review.
- **giddys-blinko channel:** the game, reading only for now.
- **Blinko dev chat:** the game code itself (`apps/giddys-blinko/`). It also added the unmerged branch `solana-health-endpoint` to `giddy-key-swaps`; Points planning decides what happens to it.
- **ofidcrypt-site channel:** site pages and design, plus the wallet switch due before Dec 24.

## Where everything lives
- **Source of truth:** GitHub `OFiDCrypt/ofidcrypt.github.io`, folder `apps/giddys-blinko/`.
- **Branches:** `redesign` (work), `site-beta` (staging). **`main` is the archive of the old site: never merge into it or save to it.**
- **Push rules:** push to GitHub only when the owner asks; say what is being pushed and to which branches (`redesign` + `site-beta` only). A push to `site-beta` runs the Pages deploy (`main` is the archive: never pushed to) (`.github/workflows/static.yml`).
- **Current tips (build 42; builds 43 and 44 add only this summary and a cache-name fix, read the newest with `git ls-remote`):** `redesign` `484069d050192dc10b3ddaa0b360a89f953c3a41`, `site-beta` `bdd3bc6a1fcec36c320f95ad4823d85fdcca8f83`, `main` `5f48c9b3bc4f9299c079a3aeb071b4d5536e70cb` (untouched).
- **Live addresses:** GiddysBlinko.com and .ca; `CNAME` in the repo says `www.ofidcrypt.com`. GiddysBlinko.app is the old Unity game.
- **Preview artifact:** https://claude.ai/artifact/JBrgFpWL9mjxWsKZHtsrVN (matches build 42). Account drawer mockup (out of date): https://claude.ai/artifact/K2FcxTeXdPgMHSAzPW33vC
- **Docs to read first** (in the folder): `README.md`, `INTEGRATION.md`, `docs/Points-and-plugin-handoff.md` (sections 8 to 11a list what is needed from the engine side), `docs/Note-to-points-and-trip-sheet-agent.md` (paste-ready note, hook spec, cards/NFT section, shared Classic theme proposal), `docs/Card-claims.md`, `docs/Rarities.md`, `docs/Theme-unlocks-handoff.md`, two user guides (`docs/Giddys Blinko User Guide - Colourful|Light .html/.pdf`).

## What was built this session (builds 30 to 43)
- **Cards:** suspense reveal by rarity (common white flips at the catch; uncommon pearl blue and rare gold stay face down until the results), corner card tray that slides in on the first catch, a lone card now slides to its slot, and after a loss the tray glides straight to the results from its raised spot. NEW CARD! strip, New Best notices, `card_claim` placeholder event.
- **Account drawer** (the picture at the top left): who is playing, sign-in buttons (Trip Sheet, Kinnected; say COMING SOON without a host), "Coming with accounts" list, record, leaderboard shortcut, cards found, card back, real character portraits (tap Giddy/Buster/Rex; locked ones call `onAction('unlock-character')`), and at the bottom the **Pulse box**.
- **Drawers:** footer button is CLOSE; every drawer ends with the LQ mark, "Giddy's Blinko" and "v1.0.0 · build N" (both muted lilac), then "© 2026 OFiDCrypt". A gold back arrow in the header returns to Account when a screen is opened from it.
- **Pulse box:** Connection (online/offline), GitHub (fetches `manifest.webmanifest?ping=` fresh), Server (pings the Railway server with no-cors; a host can overrule with `game.setServerStatus`), Solana (asks the Railway server's `/api/solana-health` first, falls back to the public RPC). Checks on open, every 20 s while open, and when the phone comes back online.
- **Load failures:** if pictures fail, the connection is gone or loading takes over 25 s, a screen shows YOU'RE OFFLINE / TAKING TOO LONG / CAN'T REACH THE GAME with a TRY AGAIN button and retries by itself when the signal returns. The intro no longer lifts on a timer.
- **Offline play:** `sw.js` (service worker) keeps the game's own files after a first visit; network first, saved copy after 4 s or offline. **Bump `CACHE` in `sw.js` together with `GB.BUILD` in `src/config.js`**; `tests/offline.test.js` fails if they differ.
- **Update check (build 40):** `src/core/update.js` reads the live `src/config.js` for its build number and shows a gold NEW VERSION · UPDATE banner at the bottom when it is newer (never during a round). Checks on open, on return to the app, when back online and every 5 minutes. It helps the website and Home Screen shortcut (no more removing and re-adding). Mount option `updateCheck: false` turns it off.
- **Mobile apps scaffold (builds 41 to 42):** `mobile/` holds `capacitor.config.json` (app id `ca.giddysblinko.app` since Dec 19, name "Giddy's Blinko"), `build-www.js` (gathers `index.html`, manifest, `src/`, `assets/`, `vendor/` into the ignored `mobile/www/`, about 42 MB; in that copy only it adds `updateCheck: false` and `hideSolana: true` to the mount options, so the store apps have no update banner, no Solana row and no Solana request) and `package.json`. `tests/mobile.test.js` checks this and fails if any key file or key text appears in `mobile/`. Nothing has been built for iOS or Android yet: Capacitor is not installed (the workspace had no package access).
- **Docs and guides** updated each build; both guide PDFs rebuilt with Playwright (5 pages each).

## App Store and Google Play plan (`docs/App-Store-plan.md`, decided Dec 18)
- App id `ca.giddysblinko.app` (changed from `com.ofidcrypt.giddysblinko` on Dec 19, before any upload) and name "Giddy's Blinko". Searches found no listing with the name; a name is held only once the store record exists. Giddyonics, LLC (not the owner's) does not clash.
- **Apple: individual account.** OFiDCrypt is a registered Canadian sole proprietorship, which Apple does not accept as an organisation; no D-U-N-S number needed; the seller name is the owner's legal name. The App Store Connect record can be created only after Apple approves the enrolment (enrol first, then create the record to hold the name).
- **Google Play: personal account**, so the closed test applies (12 testers opted in for 14 days; confirmed on Google's help page). Recruiting testers can run at the same time as the Apple enrolment; start Play early.
- **Builds:** Codemagic for iOS, GitHub Actions for Android. Keys and certificates live only in those services' private settings, never in the repo.
- **Native features (Apple guideline 4.2):** Game Center leaderboards, haptics on each ball drop, a share button for scores. Not built yet.
- **Version 1 is points only** on both stores: no wallet, NFT claim, EXPB, GIDDY or CADG links (Apple 3.1 bars unlocking content with crypto or NFTs; points earned by playing are fine). If the Railway points engine adds accounts, add in-app account deletion before submitting. Privacy policy page goes on giddysblinko.ca (site channel).
- **Next:** in a new chat with package installs on: `npm install` Capacitor in `mobile/`, add the iOS and Android projects, the Android workflow and Codemagic file, then Game Center, haptics and share. That chat starts without history: tell it to read `docs/App-Store-plan.md` and the README first.

## Railway server (repo `OFiDCrypt/giddy-key-swaps`)
- The Helius RPC key is the private `RPC_URL` setting on Railway; never put a keyed address in the game's code.
- Branch **`solana-health-endpoint`** (`c1fbd7f907f27f7634bc0d9c86ec4a781dcaf21b`), **not merged**: adds `GET /api/solana-health` (answers only `{ status }`, cached 15 s) and allows the origins `giddysblinko.com`, `giddysblinko.ca` (with `www.`) and `ofidcrypt.com`. Merge via https://github.com/OFiDCrypt/giddy-key-swaps/pull/new/solana-health-endpoint. Until merged, the game falls back to the public Solana RPC. The file uses CRLF line endings; keep them.

## Open items
1. **Live site unreachable for the owner (Dec 18, 17:00).** GitHub shows every deploy succeeded (last: build 42 from `site-beta`), and `CNAME` is unchanged. I could not open the domains from my workspace. Not yet diagnosed: ask for the exact browser message, whether `https://ofidcrypt.github.io/apps/giddys-blinko/` works, and the result on mobile data; check DNS and githubstatus.com.
2. Merge the Railway branch (above).
3. Trip Sheet / points-engine answers needed: point values and coin conversion; where the engine lives and what "up" means; what a sign-in returns; who issues counted rounds (`roundId` + `seed`); which unlocks the engine owns; the shared Classic theme questions; cards/NFT decisions (supply per rarity, claim server, guests, offline claims, auto-mint, wallet). Nothing touches a wallet or chain today.
4. Not verified: a real iPhone / home-screen app run of builds 33 to 42, tapping UPDATE on a phone, any iOS or Android build, real offline use on iOS, the Solana row going green, any win animation (wins have no close-up yet; the owner will design one and it should behave like the loss one).
5. Possible next steps: small OFFLINE pill beside the player's name; a matching Trip Sheet footer (32 px mark, 13 px bold name, 11 px muted version, gaps about 14.7 / 10.3 / 11.7 px); update the Account drawer mockup; the top bar shows the OFiDCrypt picture for everyone until real accounts exist.

## How to work on it
- Tests: `node --test` in the folder (291 pass, 0 fail at build 42). `tests/structure.test.js` requires every `src/` file to be listed in `index.html`. Test Phaser mock: `tests/phaserMock.js`.
- The simulation in `src/sim/` is bit-exact (replays are verified): never touch it. The shared points, leaderboard, storage and frame-bridge files stay untouched. Point values are placeholders.
- Push recipe: worktrees for `redesign` and `site-beta`; copy the project folder over `apps/giddys-blinko/` (leave out `node_modules`); restore the remote copies of `assets/cards/collections/layers/trip-sheet-graphite-holo.webp` and `...-graphite-logo.webp`; commit; push; read the tips back with `git ls-remote`.
- **If a deploy fails** at "Deploy to GitHub Pages": do NOT use "Re-run failed jobs" (it adds a second upload and fails again). Start a fresh run: Actions, Deploy static content to Pages, Run workflow, or `gh workflow run static.yml --ref site-beta`. Each run uploads about 700 MB.
- Workspace limits: no package installs (the owner is switching them on for the next chat); Google Fonts and the live domains are blocked from the workspace; screenshots show fallback fonts.
- The owner's dictation is often garbled: "phone container" = foam container/tray, "cour" = colour, "Wright" = right, "raises" = rares, "wait" = white, "cent/Center" = centre, "Reid me" = Read Me, "artefact" = artifact. They like visual (optical) spacing over equal numbers and want me to be one step ahead.
