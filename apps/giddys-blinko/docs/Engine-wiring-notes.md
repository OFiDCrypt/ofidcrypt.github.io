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
