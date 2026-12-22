# Giddy's Blinko and the points engine: what build 45 does (Dec 19, 2026)

Follows `BLINKO-ENGINE-PLAN.md` and `HOOKS.md` (OFiDCrypt/trip-sheet, branch `duet-notes`). The game files stay engine-free: everything that talks to the engine is one file, `src/engineHost.js`, loaded before `src/main.js`. Tests: `tests/engineHost.test.js` (a fake engine in memory) and the Account drawer tests in `tests/scene.test.js`.

## What the player sees
- **Guest:** the Account drawer has PLAY FOR POINTS (starts an engine account on this phone; nobody gets an account until they tap it), SIGN IN WITH TRIP SHEET (type the 6-character code) and SIGN IN WITH KINNECTED (still COMING SOON).
- **Signed in:** level and points from the engine, LINK TRIP SHEET (shows a code for 10 minutes), DELETE ACCOUNT (asks first, then deletes on the server and goes back to guest), the account's record (wins-losses, best time, best score) and cards in place of this device's. From 1,000 points an unlinked player also sees one line asking to link Trip Sheet, so a cleared phone does not lose the account. Cards show the larger of the account count and this device's count, also in the collection.
- **Rounds:** with an account the game plays server tickets (counted rounds); without one, practice rounds as before. Counted rounds are sent when they end (queued on the phone while offline). The server's answer sets the points; the drawer record catches up from `GET /v1/me`.
- **Unlocking** a locked character or card back asks first ("Unlock Ocean? This spends 5,000 points."), says how many more points are needed when short, and offers PLAY FOR POINTS to a guest. Choosing a card back or menu look is saved on the account.
- **Leaderboard** is the engine's, for guests too ("You are #n" is added when the player is below the rows sent). The Server row of the Pulse box asks the engine's `/health`.

## What the code does
- `GB.EngineHost.create({ client, onAction, storage, fetch, ui, url })` returns `{ options, attach(game), stop(), api }`. `src/main.js` mounts the game with `options` and calls `attach(game)`.
- Every call sends `X-App: blinko`, `X-Client: web|ios|android` and `Authorization: Bearer` when signed in. The access token lives in memory only; the player key, refresh token, tickets, issued ticket ids and outbox sit in one storage entry `giddys-blinko.engine.v1`. No key or token ever goes into a web address, a log line or the game.
- Sign-in on start: refresh token, else player key; `bad_player_key` forgets the key (guest); no connection keeps the key and retries when the phone is back online. A 401 `not_signed_in` refreshes once and retries.
- Outbox rules: sent once per round; 200 pays; 400, 404, 409, 410 and 422 drop the round (it will never count); 429 waits `retryAfter`; no connection or 5xx keeps it.
- New game hooks (stable from 1.x): `game.setProfile(profile)` (null = guest), profile fields `level, points, stats, cards, canLink, canDelete, nudge`, mount option `client`, `onAction('link-code')` and `onAction('delete-account')`. Not added to the iframe messages (the frame bridge file stays untouched).
- `GB.VERSION` stays 1.0.0: nothing in `src/sim/`, `src/levels/` or the scoring changed. `blinko.giddys.ca` is now in the live-sites list (the `?unlock=` test trick is ignored there).

## For team 2 (store apps, `mobile/`)
- Set the client by adding `client: 'ios'` (or `'android'`) to the mount options in the app copy of `src/main.js`, the way `build-www.js` already adds `updateCheck`, `hideSolana` and `onAction`. `src/main.js` keeps the exact text `level: 'level1' }` for that edit, and passes any `onAction` you add on to the engine host, which answers its own actions first (`sign-in`, `link-code`, `delete-account`, `unlock-*`) and hands everything else on.
- Capacitor Preferences: pass `storage` to `create` as an object with `getItem(key)` and `setItem(key, value)` that works synchronously (load the saved value before the game mounts). Without it the host uses `localStorage`.
- DELETE ACCOUNT is always shown for a signed-in player (the App Store needs it inside the app).

## Open items for the engine side (team 2)
1. **Time bonus:** still the placeholder (10 points per second under 60 seconds, wins only). The game pays it today and keeps it. When the engine decides, any change to it is a change to the scoring in `src/config.js`, so `GB.VERSION` must go up first and the engine must pin the new version; until then nothing changes.
   Text for `OPEN-ITEMS.md`: "Blinko: the win time bonus (10 per second under 60) is a placeholder; the engine decides it; when it changes, bump `GB.VERSION` and pin it before any build ships (team 1 keeps 1.0.0 until told)."
2. **Catalog answer shape:** the host looks for each item's `price` anywhere in the `GET /v1/catalog` answer (a list of `{ id, price }` or a map of id to price). If the real shape differs, the unlock question still works but says "This spends points." without the number.
3. **`me.apps`:** the nudge stops when `me.apps.some(a => a.app === 'trip-sheet')` (confirmed by team 2).
4. **Tickets that were handed out but never finished** (the player closed the game mid-round): they stay "unused" on the engine until they expire, and the phone will not use them again. If the engine's limit of 5 unused tickets counts them, a player could briefly get fewer new ones. Does it?
5. **Not tested against the real engine.** The game was tested against a fake engine and in a browser with the engine's addresses faked. The first real run needs a phone on `site-beta` and `blinko-panel` live (until then the record and cards stay this device's).

## Build 47: every app an equal plug-in (EQUAL-APPS.md, Blinko section)
- **Leaderboard switch** (first button in the signed-in Account card): "SHOW ME ON LEADERBOARDS: OFF/ON". Turning it on asks for a display name (up to 20 characters, no real name or contact details) and sends `PATCH /v1/me { onLeaderboards: true, name }`; turning it off sends only `{ onLeaderboards: false }`. While it is on, CHANGE MY NAME appears. A refused name (400/422) says "That name cannot be used". The state is read from `me.profile.onLeaderboards`. Players start off every board.
- **Prices and owned** come from `GET /v1/catalog` (`items[].price`, `owned`, `aliases`, `points`). Locked card backs print their price under the padlock (Trip Sheet's Original gold: 5,000 pts). Free or owned items are open. Item kinds other than `character`, `card-back` and `menu` are skipped. An old id follows `aliases` (`trip-sheet/gold` becomes `trip-sheet/original`) before the unlock call. A 200 `alreadyOwned` answer, or an item the catalog already shows as owned, is a success. A 402 shows the price and the player's points.
- **Held rounds:** a 202 `{ held: true }` answer drops the round from the outbox (the engine keeps it) and the player is told once a visit "This round is saved. Its points arrive after the next update."
- **Link wording:** LINK ANOTHER APP; the nudge stops once `me.apps` holds any app other than `blinko`.
- **Tickets:** a started ticket counts as spent on the phone (never handed out twice). When the engine gives back no tickets and nothing waits to be sent (for example the 65-ticket daily limit), the Account card says "No counted rounds left for today."
- `me.owned` (`{ kind: [ids] }`) is read as well as `unlocked` and `unlockedThemes`. Not built: the optional drop-in panel and the share card. `GB.VERSION` is unchanged (1.0.0); the hero cards (1.1.0) are on hold.

## Build 48: hero cards (1.1.0) and the sync note
- **`GB.VERSION` is 1.1.0.** Eight cards now drop from chests (the five hero cards added), so the same seed can drop a different card than in 1.0.0. The engine refuses or holds 1.1.0 rounds until it pins this version: build 48 must not go to `site-beta` until the engine side is live (Madden's yes for both).
- **Files the engine pins for 1.1.0** (the list in the engine's Blinko replay loader, from this build, as they are): `config.js`, `levels/level1.js`, `core/validate.js`, `sim/util.js`, `sim/rng.js`, `sim/stepper.js`, `sim/ball.js`, `sim/coin.js`, `sim/card.js`, `sim/collectibles.js`, `sim/hero.js`, `sim/ground.js`, `sim/platform.js`, `sim/spinningBar.js`, `sim/spikeHazard.js`, `sim/chest.js`, `sim/streak.js`, `sim/sheep.js`, `sim/bahteh.js`, `sim/ballCollisions.js`, `sim/rewards.js`, `sim/scoring.js`, `sim/difficulty.js`, `sim/world.js`, `sim/replay.js`. Only `config.js` and `core/validate.js` differ from 1.0.0; nothing in `src/sim/` changed.
- **Card points** in the game (power + defense) match the engine catalog: hero-giddy 2000, hero-buster 1650, hero-rex 1500, hero-grampa 950, hero-tokin-junior 825. The engine pays from its own values, so these only have to agree for the claimed total to check.
- **Sync note:** the host passes `accounts: true`; the profile gains `syncedAt`, `offline` and `pending`. The last synced profile is kept in the engine entry (`lastProfile`) and shown, marked offline, until the engine answers; a forgotten key clears it.

## Build 52: two fixes
- **Stuck on the loading screen after an update (TRY AGAIN, on giddys.ca and ofidcrypt.com):** the offline worker (`sw.js`) could hand a new page an old file. Two ways: the host's own browser cache (GitHub Pages keeps files 10 minutes) answered the worker's read, and on a slow signal the worker fell back to its saved copy after 4 seconds, file by file. The game needs every file from one build, so old and new files together stopped it drawing, and TRY AGAIN reloaded into the same mix. Now every read asks the server whether the file changed (`cache: 'no-cache'`), a page that opened from the network gets all its files from the network (waits up to 12 s on a weak signal), and a page that opened from the saved copy keeps using the saved copy. Offline still works. The first update that carries this change is still loaded by the old worker, so a stuck phone may need one reload (or close and reopen) after build 52 lands.
- **Card back colour not showing until a game starts:** when the account's chosen theme arrived while the game was still loading, the scene start tried to switch to it before its pictures were fetched and silently stayed on Blinko Original. It now fetches what is missing (`GB.CardBack.change`) and switches when the pictures arrive.

## Build 53: home screen tidy-up, LOCKED with price, themed engine dialogs

- The three dots under the character are in the same order as the characters: Giddy (left), Buster (middle), Rex (right).
- The top-right buttons now stack in a column: Help, Settings, Theme, Leaderboard (top to bottom).
- Locked characters say LOCKED (not "Coming soon"). When the host knows the price (from the engine catalog, `setCharacterPrices`), a gold pill such as `15,000 pts` sits above the word.
- A locked tap always plays the rattle sound and shakes the picture; the host (engine) is told 450 ms later so the shake is seen first. Same for the Account drawer characters and the theme store tiles.
- Tapping the profile picture plays the same click as the other buttons.
- The engine's own dialogs (PLAY FOR POINTS, link codes, unlock confirm) take their colours from the current menu look via `mount().tokens()`, so they follow the card back theme (e.g. Trip Sheet gold). Without tokens they keep the old Blinko purple and gold.
- New host hooks on the mount handle: `setCharacterPrices(map)` and `tokens()`. `GB.EngineHost.domUi` is exported for tests.
- Exit grip (builds 53 to 56): while a round is being played, a slim gold grip sits at the left end of the sky line (`src/view/exitButton.js`), the same size as the sky handle on the right. Press and slide it along the line to the right handle: that asks "Leave this round?" (Keep playing / Leave round). Sliding itself never pauses the round; the box is the only pause. A plain tap on the grip is still an ordinary tap in the sky (a ball drops) and gives no feedback on the grip; it only shows "Slide to the right to exit" in the same place and writing as "Tap the sky to drop a ball", at most once every 25 s and three times per page load, and not while the sky line is across that spot. Leaving fades back to the home screen and sends no result and no new event (the engine ticket for that round stays unfinished like any abandoned round), so nothing changes for the points engine.

## Build 54: exit button moved

The exit button first sat under the timer, on top of the card tray where caught cards land. It now stands on the left under the points, clear of the timer and the tray (checked at four screen shapes).

## Build 55: exit as a metallic slider

The exit control is a slim gold grip on the left end of the sky line: slide it all the way right to leave. See the "Exit grip" line above. "Tap the sky to drop a ball" now moves just above (or below) the sky line when the player drags the line onto it.


## Build 56: sky line limits and the hint

- "Tap the sky to drop a ball" no longer moves. When the sky line is dragged across it the message fades out, and it fades back when the line has passed (a message that has been dismissed stays gone).
- The highest the sky line can go is now `CONFIG.view.sky.min` = 101 (was 70): just under the card tray (which ends 95 below the top) with the same 6-unit gap the scoreboard has above it. Below a notch it is that plus the notch height.

## Build 57: an unlocked theme applies, and the unlock plays in the drawer

- **Why an unlocked Trip Sheet theme did not apply:** `engineHost.js` `chosen()` sent `PATCH /v1/me` and never updated its own `me`, so every later `apply(me)` (after the unlock's catalog reload, after each counted round, the cap note) put the old card back back. Now `chosen()` updates `me` at once, keeps the pick in `state.choice` (saved on the phone) until the engine has it, sends it again with the next rounds if the save failed, and paints from the engine's answer. `apply()` lays an unsaved pick over any fresh engine copy.
- **An unlock puts the card back on:** the bridge remembers what the player asked to unlock (`unlock-theme` / `unlock-character`, for 2 minutes). When the host's list then opens that card back, `setThemes()` selects it and reports `theme-selected` (so the engine saves it) even though the host sent the account's old pick with it. Only that asked-for item does this; lists at sign-in or from another phone change nothing.
- **The unlock moment, shared:** `src/view/unlockFx.js` (`GB.UnlockFx.play`, `GB.UnlockFx.burst`) is one module for every collectable: the padlock swells and fades, the item comes toward the player, then slams back with a shake, a thud and the sparks of the theme store's pop. It plays on the tile in the theme store drawer, on the character's picture in the profile drawer, or on the home portrait (`bridge.onUnlocked` -> `themeStore.celebrate` / `account.celebrate` / `menu.celebrate`). Screens hold back redraws while it plays. Other apps can lift the module as it is: it needs only Phaser tweens and a Motion check.
- **The engine's dialogs fade** in and out (the drawers' shade time, `GB.Drawer.SPEC.SHADE_MS`, CSS ease, the card growing in from 0.96), instead of appearing at once.
- **Small screens** (Madden's iPhone, inside the X app): new shared `GB.ui.fit(scene, text, maxW, { mode })` in `src/view/ui.js`. Every drawer button (`OverlayScreen.chip`) uses mode `scroll`: a label wider than its button slides slowly back and forth inside it, 14 units in from each edge, resting at each end (cut with an ellipsis when Motion effects are off). Leaderboard names are cut to the room left of the score. The Characters card puts a locked character's price on its own line under "Locked". The home screen top bar shows only the profile picture (the name ran over the Giddy's logo); the name stays in the Account drawer.
- No change to `src/sim/`, drops, scoring or GB.VERSION (still 1.1.0); nothing for the engine to pin.

## Build 58: the "Leave this round?" box follows the theme

- The exit slider's box (build 55-56, `src/view/exitButton.js`, behaviour unchanged) is painted from the colours in use each time it opens: shade, panel, title, text and two pill buttons (outline KEEP PLAYING, filled LEAVE ROUND), the same as the account's own dialogs. Both now take their colours from one shared `GB.Tokens.dialog(tokens)` / `GB.Tokens.dialogFor(scene)` in `src/core/tokens.js` (moved there from `engineHost.js`'s `palette()`), so Blinko Legacy, the Liquidity Gold look and every card back theme recolour them alike.

## Build 62: card art on one frame (side branch `blinko-cards-frame`)

- On Madden's "Swap all eight in" (Dec 22 03:05 UTC): the eight card faces (`assets/cards/bahbreh.png`, `armoured.png`, `laine.png`, `assets/cards/heroes/*.png`) are the site's rebuilt set from ofidcrypt.github.io `card-armoured-fix` 2184607 (`media/giddys/collectibles/`), all on one pixel-exact 750 x 1050 frame; the Challengers keep their shield badge. The site channel confirmed this set final (03:08 UTC); published as build 62 on Madden's "Publish 62" (03:11 UTC Dec 22). Saved as PNG under the same names, so no path changes; each file is about half its old size.
- Armoured Bahbreh's holographic panel now sits where every other card's does: `holoY` 924 to 888 in `CONFIG.card.kinds` (a view setting only, read by holoStrip, cardBook and cardViewer; not part of drops, scoring or the engine's replay).

## Build 63: home screen locked character and Giddy's trim (side branch `blinko-home-locked`)

- On Madden's ask (Dec 22 03:43 UTC): a locked character on the home screen no longer shows the word LOCKED under its name (the dimmed portrait with its padlock already says it). The price pill sits a little lower (`PRICE_Y` 388 to 396 in `src/view/menuOverlay.js`) and pops on a tap the way LOCKED did (scale 1.25 back to 1, Back.easeOut), with the portrait's shake and rattle unchanged. The menu looks (Legacy, Liquidity, card back themes) do not draw this part, so one change covers them all.
- Giddy's in-round sprite (`assets/themes/giddy/hero_sheet.png` and the fallback `hero.png`) had a light rim left from the white background it was cut from. Each outline pixel now takes the colour of the solid fur just inside it; the shape (alpha) is untouched. Same size and frames, so no code change.

## Build 64: points window parity with Trip Sheet, and the copyable account id (side branch `blinko-points-window`)

Team 2's note (on Madden's word, pasted by him Dec 22 04:21 UTC): Blinko keeps its own fun Account drawer, plus the three things Trip Sheet's Giddy's points window has. And Madden's "Add tap-to-copy" (04:25 UTC). All in Blinko's own drawer styles (chips, muted lines, the engine's themed dialogs), so every theme recolours them.

1. **All Giddy's apps board.** With the points module plugged in (`bridge.hasBoards`: accounts and a host leaderboard), the leaderboard screen has a third chip row, Blinko / All Giddy's apps. The query gains `board` (`'blinko'` or `'giddys'`); `engineHost.leaderboard` calls `/v1/leaderboards/{board}`. The combined board has points only: Top time is greyed out while it is picked and points are asked for. The Account drawer's "You are #n this week" stays on the Blinko board.
2. **Linked apps.** `profile.linkedApps` (engineHost, from `me.apps`): each app once (a phone and a computer are two ways into one app), named from `GET /v1/apps` (asked once, public), the app id until the names arrive. The Account card shows "Linked: Giddy's Blinko · Trip Sheet" under LINK ANOTHER APP. No unlinking (Trip Sheet's window has none either).
3. **Share my rank.** `profile.canShareRank` shows SHARE MY RANK on the Account card; the tap is the host action `share-rank`. engineHost reads `GET /v1/me/share-card?board=blinko&period=week` (only name, level, rank, points, board, period), draws the 1200 x 630 picture with `GB.ShareArt` (`src/core/shareArt.js`, Trip Sheet's layout: level ribbon, rank or "Level n" when there is no rank, board, period, name, points, GiddysBlinko.com) in the colours in use, shows it in the themed dialog (`ui.share`, CLOSE / SHARE), then `navigator.share` with the picture where the browser allows it, else the line alone, else it copies the line (or shows it).
4. **Copy the account id.** Settings' "Account ending XXXX" card (signed in) says "Tap to copy the full account ID." A tap copies the full public engine player id (`profile.id`, never a key or token) with the shared `GB.ui.copyText`; the card's title reads "Account ID copied" for 1.6 s (the drawers' COMING SOON time), or shows the id where the browser refuses to copy.

## Ask Giddy help chat (side branch `blinko-ask-giddy`, not live)

On Madden's "Build the chat panel" (Dec 22 04:42 UTC), then his "Class them separately but same feature just make sure we stay organized" (04:53), "Add a [chat] with giddy tile too on help menu it uses the exact same drawer" (04:57) and "2 places to trigger same style ... small ? specific to the section later and the other full site giddys chat" (04:58).

One feature, one shared core, one presentation per place:

| File | What it is |
| --- | --- |
| `src/chat/chatCore.js` | The shared core (`globalThis.GiddyChatCore`, also `GB.ChatCore`): no game parts, no page. `Conversation` (greeting, question, thinking line, answer, one question at a time, `onChange`), `ask()` (team 2's `POST /api/chat`), the visit id, https-only links, the words, the off and failed lines. Used by the game and by the website. |
| `src/view/chatScreen.js` | The game's presentation: `GB.ChatScreen`, a screen of the left side drawer (the drawers' own chips, cards and theme tokens). Giddy's lines on the left in a card with the line colour, the player's on the right filled with the accent, a link as a chip under its line, ASK A QUESTION at the end. The question box is the account dialogs' box (`GB.EngineHost.domUi` `prompt` with `question: true, max: 500`: left-aligned regular text, spell-checked). |
| `liquidity/chat/site-panel.js` (site folder, the site channel's) | The website's presentation, built by the site channel on the same core: a panel that slides up out of the lower nav in Trip Sheet's style, `mount({ anchor, page })` -> `{ open(), close(), isOpen() }`. It loads the core with `import "/apps/giddys-blinko/src/chat/chatCore.js"` (the core sets `globalThis.GiddyChatCore`), then `new GiddyChatCore.Conversation({ url, onChange })`. |

- **Two ways in, one drawer:** ASK GIDDY under "?" on the home sync note (`topic: 'sync-note'`) and the Help menu's "Chat with Giddy" tile on every Help page (`topic: 'giddys'`, with the drawer's arrow back to Help). Both call `openDrawerScreen('chat', ...)`, which opens the one `scene.chat` (made the first time, so the conversation stays). `ChatScreen.topic` is kept but not used yet: later the small "?" can become help for its own section while the Help tile stays the full Giddy's chat.
- **While the route is switched off** (team 2's `WEB_CHAT_ENABLED`, off today): a 404/403/503, an answer that says disabled, or no answer while online gives "Chat isn't switched on yet. Check back soon." Offline it says to check the connection. Nothing breaks; no points or account data is sent.
- **Removable:** `CONFIG.chat.enabled = false`, or leaving the two files out of `index.html`, removes ASK GIDDY and the Help tile.
- No change to `src/sim/`, drops, scoring or GB.VERSION (still 1.1.0).

## Linking with Trip Sheet in one tap (side branch `blinko-link-apps`, team 2, not live)

On the engine's link tokens (points-engine main: `POST /v1/link/token`, `/v1/link/preview`, `/v1/link/redeem` with `confirm`, `/v1/me/apps`, `DELETE /v1/me/apps/:id`).
- **In:** Trip Sheet's "Link Giddy's Blinko" opens `https://blinko.giddys.ca/#link=<token>` or, with Blinko in its drawer, sends `{ target: 'giddys-blinko', type: 'link', token }` over the frame bridge. `src/core/linkHash.js` is the first script on the page: it takes `#link=` out of the address and history at once and keeps the token in memory only. `src/linkFlow.js` shows the account the token joins beside this game's own (name, Account ending XXXX, apps, points) and joins only on LINK ACCOUNTS, plus MOVE N POINTS when both have points; Cancel changes nothing. A guest gets an empty account first. Used, expired, claimed and wrong-app links get plain words.
- **Out:** LINK ANOTHER APP opens the Link apps window: every way into the account with UNLINK (not this game), LINK TRIP SHEET (a link token for Trip Sheet, opened at `CONFIG.links.tripSheet` with `#link=`), and SHOW A SIGN-IN CODE (the old 6-character code, which now only signs a new phone or an app with no points in). Its COPY button is read out as "Code copied".
- **Frame bridge:** only parents on `CONFIG.frameHosts` are believed, and the game posts only to that parent's origin (from `location.ancestorOrigins`, else the first allowed message, such as `hello`), never to `'*'`. Before the host is known only `ready` goes out, to the exact listed origins.
- **Installed apps:** a web page can't tell whether an app is installed. LINK TRIP SHEET opens Trip Sheet's web address; a phone opens a store app there only once the app claims that address (App Link / Universal Link). Blinko's own store app doesn't claim blinko.giddys.ca yet: that needs a `mobile/` pull request (intent filter with autoVerify, Associated Domains), `assetlinks.json` and `apple-app-site-association` on blinko.giddys.ca (signing certificate fingerprint and Team ID from Madden), an `appUrlOpen` listener that passes the token to `GB.LinkHash.offer`, and a new app build.
- Tests: tests/linking.test.js (reader, allowed hosts, wrong origin, crafted link, expired, reused, claimed, wrong app, Unlink, Link Trip Sheet).
