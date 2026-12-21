# Giddy's Blinko as a plug-in: hand-off for the points engine, leaderboard, Trip Sheet and Kinnected teams

For whoever builds the shared points / level engine, the leaderboards and the Liquidity UI apps (Trip Sheet, Kinnected, the OFiDCrypt site). Written Dec 17, 2026, for game version 1.0.0.
Read with: `INTEGRATION.md` (exact messages and options), `README.md` (events, server checks, how themes and levels are made), `docs/Theme-unlocks-handoff.md` (card-back colour themes).

## 1. The one rule
**The game plays; the host decides.** Giddy's Blinko is a static web app with no server, no accounts and no secrets. It never talks to a points server. It reports what happened (events) and asks the host for things it does not own (who the player is, the rankings, what has been unlocked). Everything below is a hook the host can fill in or leave empty; the game still works alone with this device's own saves.

| The game owns | The host / points engine owns |
|---|---|
| Play, animation, sound, the replayable round log | Accounts and login, the real point values |
| Showing a leaderboard screen | The rankings themselves, anti-cheat, daily caps |
| Showing card-back colour tiles and lock state | Who has unlocked what, what it costs, the player's saved choice |
| Per-device saves (best time, cards, settings, records) | Optional: moving those saves to the account (see section 5) |

## 2. How to plug it in (pick one)
1. **iframe** (the likely Kinnected case, nothing to install): `https://GiddysBlinko.com/?embed&id=USER_ID&name=USER_NAME`. The game talks to the parent page with `postMessage`. Always check `e.origin` on both sides.
2. **Direct mount** (a page of your own): load the scripts in the folder and call `GiddysBlinko.mount(element, options)`. Returns `{ game, on, pause, resume, setThemes, destroy }`.
3. **Link only**: nothing to build.

The game can also sit inside Trip Sheet as a plug-in: Trip Sheet loads the folder `apps/giddys-blinko/` and mounts it into a slot, passing its own `platform`, `profile`, `leaderboard` and `onEvent` (section 5). Nothing in the game needs to change for that.

## 3. The stable hooks (will not be renamed in 1.x)
Everything else in the code is internal and may change.

| Hook | What it is for |
|---|---|
| `onEvent(evt)` or `game.on(fn)` | Every game event, to send to your server (section 4). iframe: `event` messages. Also a DOM `giddys-blinko` event on the mount element. |
| `profile { id, name, avatarUrl }` | Who is playing, shown on the home screen. A guest if left out. iframe: `?id=&name=` in the address (a label only, never proof). |
| `leaderboard(query) -> rows` | The real rankings. Without it the trophy shows this device's own best rounds (labelled local). iframe: reply to `leaderboard_request` with `leaderboard_rows`, and send `capabilities` first. |
| `onAction(name, data) -> true` | Taps on the home screen the host may want to handle itself: `profile`, `leaderboard`, `settings`, `theme-selected`, `unlock-theme`. Return `true` to show your own screen; return nothing and the game shows its own. |
| `storage {...}` | Optional methods that move saves to your server (section 5). |
| `platform` | The adapter for accounts / database / downloads (section 5). |
| `unlockedThemes`, `cardBackTheme`, `menuTheme`, `game.setThemes({unlocked,selected,menuTheme})` | Card-back colour unlocks (section 6); `menuTheme: 'legacy'` is the `blinko/legacy` menu look. |
| `unlocked`, `game.setUnlocked([...])`, iframe `unlocked`; `onAction('unlock-character', {id})` | Which characters are open now, and the tap on a locked one. Giddy is free; Buster and Rex start locked via `CONFIG.access.lockedCharacters` (section 6a). |
| `nextRound`, `game.setNextRound({roundId, seed})`, iframe `round` | The server's round for a counted game; rounds without one are practice (`round_started.data.practice`). |

## 4. Points and events
- **Events**: every one has `schema: 1`, a unique `eventId` (`roundId:seq`, safe to de-duplicate on), `roundId`, `type`, `tick`, `at`, `game {name, version, levelId, levelVersion, themeId}` and `data`. Types: `round_started`, `ball_spawned`, `ball_caught`, `ball_popped`, `chest_opening`, `chest_revealed`, `coin_collected`, `chest_bonus`, `sheep_shaking`, `sheep_hopped`, `bahbreh_hit`, `ball_saved`, `chest_respawned`, `round_ended`. Full field list: README, "Events".
- **What earns points inside a round** (`round_ended.points` = ball points + coin points + card points + time bonus):
  - bouncy balls (called EXPB), with a streak multiplier of 2x to 5x while a run lasts;
  - gold coins (CADG) and silver coins (GIDDY), each kind with its own value and a different rarity;
  - cards (their attack plus defense);
  - a time bonus on a win.
- **All point values in the game are placeholders** (`src/config.js`: `scoring`, `coin.kinds`, `card.kinds`, `streak`). The engine should own the real numbers.
  Please confirm: the project notes say EXPB 10, GIDDY 50, CADG 100, but the game's current placeholder for a gold coin is 500. Tell us the numbers and they go in one place.
- **Coin names**: CADG, GIDDY and EXPB are labels for the coin assets, so the engine can reference them later. In the game they are called gold coins, silver coins and bouncy balls.
- **Never trust a score a phone reports.** The round log is replayable on a server with the same code: `GB.Replay.verify(level, evt.data.replay, evt.data)` (loads with `require('./src/sim/node.js')`, no Phaser needed). It rejects a wrong level or version and any claimed result that differs from the replay. Also: de-duplicate on `eventId`, issue the round and seed from the server, cap points per day and per account, reject impossible times. Details: README, "Checking a round on the server".
- **Identity comes from your login, not the address.** Have your server decide whose round it is.

## 5. Accounts, saves and the platform adapter
The game touches its host only through `src/core/platform.js` (same idea as Trip Sheet's `kcPlat`). A host passes `platform` with:
- `use('user')` -> `{ id() }` who is signed in (null = guest)
- `use('db')` -> `{ doc(path) -> {get,set,delete}, collection(path) -> {doc(id)} }`
- `use('downloads')` -> `{ save({filename, data}) }`

With it the game keeps saves per account on the device first, then copies them to `data/users/<id>/game/<name>` (cards, settings, results, record, per-character records, best time) and retries from an outbox when offline. Without it everything stays in this browser's `localStorage`.
Alternatively pass `storage` with any of: `getBestTime/setBestTime`, `getCards/addCard`, `getSettings/setSettings`, `getResults/addResult`, `getRecord/addRecord`, `getChar/addCharRound`; anything left out stays on the device.
Kinnected has its own user IDs that are not tied to Trip Sheet, so pass whichever ID system the host app uses as `profile.id`; the game does not care what it looks like.

## 6. Themes: the two meanings
1. **Character worlds** (Giddy, Buster, Rex): files in `src/themes/<id>.js` plus art in `assets/themes/<id>/`. A new character is a new theme file; no code changes. A theme can be `locked: true` ("Coming soon") until the host opens it (mount option `unlocked: ['rex']`, or `?unlock=rex` for testing).
2. **Card-back colour themes** (the easel / theme store): ids are `collection/name`, for example `classic/royal-violet` or `trip-sheet/ocean` (list in `assets/cards/collections/collections.json`).
   - The host says what is owned: `unlockedThemes: [...]` (`'all'` opens every tile) and `cardBackTheme` at mount, or `game.setThemes({ unlocked, selected })` later, or an iframe `themes` message. An open store redraws at once and every card back in the game repaints in the chosen colour.
   - The game reports: `onAction('theme-selected', {id, collection, name})` (save it and pass it back next time) and `onAction('unlock-theme', {id, ...})` (return `true` to show your own screen, e.g. Trip Sheet's theme store, otherwise the tile shakes and says "Coming soon").
   - Nothing is bought or earned inside the game. `classic/original` is always open.
   - Full proposal and open questions: `docs/Theme-unlocks-handoff.md`.

## 6a. Characters, practice rounds and stable ids (built Dec 17, 2026)
- **Stable ids:** `giddy`, `buster`, `rex`; card backs `collection/name` (`trip-sheet/ocean`). Not renamed in 1.x.
- **Free:** only Giddy once the engine is live. Buster and Rex are locked for now (`CONFIG.access.lockedCharacters = ['buster', 'rex']` in `src/config.js`); the host opens them with `unlocked`.
- **Unlocking while the game is open:** `game.setUnlocked(['buster'])` (or `'all'`; leaving an id out locks it again), the iframe `unlocked` message, or the mount option `unlocked`. A tap on a locked character calls `onAction('unlock-character', { id })`; return `true` to show your own screen.
- **`?unlock=` in the address** works only on localhost and test addresses, never on GiddysBlinko.com / .ca.
- **Seeds:** the server issues `{ roundId, seed }` ahead of START (`game.setNextRound`, iframe `round`, or the `nextRound` option). Used once; the game plays that seed so the round can be replayed. No issued seed means a practice round (`practice: true` in `round_started`), which the server should not count.
- Details: `INTEGRATION.md` section 7.

## 7. Leaderboard contract
- Query the game sends: `{ metric: 'points' | 'time', period: 'all' | 'week' }`.
- Rows you return: `[{ rank, name, value, isYou }]`. No answer in 6 seconds shows an empty board.
- Until the host provides `leaderboard` (mount) or sends `capabilities { leaderboard: true }` (iframe) the game shows this device's own best rounds, clearly marked as local.
- The engine decides how rounds become rankings; the verified `round_ended` events are the input.

## 8. Decisions we need from the points engine side
1. Real point values and the coin conversion (section 4).
2. Is the engine one service for all Liquidity UI apps, with Kinnected sending its own user ID? Where does it live (the Railway server is available)?
3. Do points unlock colour themes (thousands of points were mentioned)? If so, the engine holds the balance and tells the game what is unlocked through `unlockedThemes`; the game never subtracts anything.
4. Does one unlock open both the Trip Sheet colour and the Blinko card back? Do Trip Sheet and Blinko share the same ids (`trip-sheet/ocean`)?
5. Where is the player's chosen card back saved so it follows them across devices?
6. Daily caps, and how the server hands out a round before START (the game side is built: section 6a).
7. Is "Liquidity UI Partner Palette" the first of several partner collections (one tab and id prefix each)?

## 9. Where things live
Source of truth: GitHub `OFiDCrypt/ofidcrypt.github.io`, folder `apps/giddys-blinko/`, branches `redesign` (work) and `site-beta` (staging). **`main` is the archive of the old site: never merge into it or save to it.** Unreleased work stays on side branches; nothing goes live without Madden's exact "Publish NNN". Live at GiddysBlinko.com and GiddysBlinko.ca. Tests: `node --test` in the folder.

## 10. Cards and the blockchain (not built yet)

Nothing in the game touches a wallet or a chain. It only fixes the shape of what a server would receive. Full detail: `docs/Card-claims.md`.

- **What the game does today:** when a round ends with at least one card caught, it raises one `card_claim` event (`bridge.emit('card_claim', tick, claim)`; also an `event` message in the iframe). Nothing is sent anywhere.
- **The claim** carries `claimId` (account + level + seed + ticks, so a resend cannot claim twice), `account`, the `replay`, the `claimedResult` and `cards[]` (`kind`, `rarity`, `serial: null`, `mint: null`, `status: 'pending'`).
- **What the server side would do:** replay the round with `GB.Replay.verify` before handing out anything; de-duplicate by `claimId`; refuse guests; fill in `serial` (this copy's number within a fixed supply) and `mint` (the Solana mint address); move `status` from `pending` to `claimed` to `minted`.
- **Card kinds are permanent ids** (`bahbreh`, `armoured`, `laine`) and rarities live in one table (`docs/Rarities.md`), so supply can be set per rarity later without changing the game.
- **Points values and card points are placeholders**, as above.

Questions for the engine team:
1. Supply per rarity?
2. Who runs the claim server (Railway, with the points engine)?
3. Can guests claim, or only signed-in accounts?
4. How does a claim wait while the player is offline?
5. Is a card minted automatically, or only when the player asks?

## 11. The Account drawer: what it needs from the account side (built Dec 18, 2026)
The profile picture on the home screen opens an Account drawer (`src/view/accountScreen.js`). It already shows what the game can know on its own (this device's best time, record and best score, cards found, the chosen card back, which characters are open). Everything else it takes from the host, so these are the account details Trip Sheet / the engine would need to give it:

| Needed | How it arrives | What the drawer does with it |
|---|---|---|
| Who is playing | `profile: { id, name, avatarUrl }` (iframe: `?id=&name=`) | Signed in or guest; the name |
| Level and points | `profile.level`, `profile.points` (new, optional). The engine owns these numbers | Level ribbon and the points total. Hidden when absent |
| Sign in | The game calls `onAction('sign-in', { provider: 'trip-sheet' \| 'kinnected' })`; return `true` to show your own sign-in | Two buttons for guests. Without a host they say COMING SOON |
| Rankings | `leaderboard(query)`; a row with `isYou: true` gives "You are #n this week" | Shortcut to the leaderboard |
| Unlocked characters and card backs | `unlocked`, `unlockedThemes`, `cardBackTheme` (see sections 6 and 6a) | Open / Locked, and the card back name |
| Saved progress | `platform.use('user')` and `use('db')` (section 5) | Best time, record and cards follow the account |

Questions for the Trip Sheet side: which sign-in does a Trip Sheet account use, and what does it return? Are points and level one number each, or a balance plus a lifetime total? Does a Kinnected player get the same profile shape? Should the drawer show anything else (a handle, a wallet address, a join date)? The mockup is the artifact "Giddy's Blinko account drawer".



### 11a. Pulse box: what we need to call the Server "up"

The Account drawer has a Pulse box (Connection, GitHub, Server, Solana). Connection, GitHub and Solana the game checks itself. The **Server** row pings the Railway server's address (`CONFIG.pulse.serverUrl`; any answer counts as up). A host can overrule it with `game.setServerStatus('online' | 'offline')`. If the points engine lives somewhere else, or "up" should mean more than "answers" (for example the last save or leaderboard request worked), tell us the health-check address and we will point the game at it.
