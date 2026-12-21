# Giddy's Blinko: developer integration guide (1.0.0)

For the Kinnected developer, Trip Sheet, and the OFiDCrypt website/app rebuild. The game is a static web app: no server of its own, no secrets in it.
Live at https://GiddysBlinko.com (also GiddysBlinko.ca). Use `https://GiddysBlinko.com` as the origin when checking `postMessage` origins. Source: `apps/giddys-blinko/` in OFiDCrypt/ofidcrypt.github.io, branch `redesign` (`main` is the archive of the old site: never merge into it or save to it; unreleased work stays on side branches).

## 1. Pick how to plug it in

| You have | Use | Effort |
| --- | --- | --- |
| A page or app that can show a URL | **iframe** (section 2) | one line, plus optional listener |
| A page of your own that loads our scripts | **`GiddysBlinko.mount`** (README "Embedding in another app") | a few lines |
| Nothing yet | link to https://GiddysBlinko.com | none |

## 2. iframe (the likely Kinnected case)

```html
<iframe src="https://GiddysBlinko.com/?embed&id=USER_ID&name=USER_NAME" allow="autoplay" style="border:0;width:100%;height:100%"></iframe>
```

- `?embed` makes the page background transparent. `id` separates saves per player on a device; `name` is shown on the home screen and leaderboard.
- The address can be edited by the player, so treat `id` and `name` as labels, never proof (section 4).

### Messages the game sends to your page (`window.parent.postMessage`)
All have `source: 'giddys-blinko'`.

| `type` | extra fields | meaning |
| --- | --- | --- |
| `ready` | | the game started; reply with `capabilities` if you offer a leaderboard |
| `event` | `event` | every game event (round_started, ball_caught, card_claim, round_ended ...); same object as `onEvent` (README "Events"). `card_claim` is a placeholder for a future server (nothing is sent; see `docs/Card-claims.md`) |
| `leaderboard_request` | `id`, `query {metric:'points'\|'time', period:'all'\|'week'}` | the player opened the trophy |
| `action` | `name`, `data` | the player tapped a home-screen button (`profile`, `leaderboard`, `settings`), picked or tapped a locked card back (`theme-selected`, `unlock-theme`), or tapped a locked character (`unlock-character`, `data.id`) |

### Messages your page sends to the game (`iframe.contentWindow.postMessage(msg, 'https://GiddysBlinko.com')`)
All have `target: 'giddys-blinko'`.

| `type` | fields | meaning |
| --- | --- | --- |
| `capabilities` | `leaderboard: true` | turns the trophy from "coming soon" into the real leaderboard |
| `leaderboard_rows` | `id` (from the request), `rows [{rank, name, value, isYou}]` | the answer; no answer in 6 s shows an empty board |
| `themes` | `unlocked [...]`, `selected` | the card back colours the player owns and the one in use (section 6) |
| `unlocked` | `unlocked ['buster','rex']` (or `['all']`) | the characters that are open now; send again whenever it changes (section 7) |
| `round` | `roundId`, `seed` | the server's round for the next START (one use); without one the round is a practice round (section 7) |

The game believes only messages from its parent window. Check `e.origin` on your side too.

### Minimal host listener
```js
addEventListener('message', e => {
  if (e.origin !== 'https://GiddysBlinko.com') return;
  const m = e.data;
  if (!m || m.source !== 'giddys-blinko') return;
  const reply = msg => e.source.postMessage({ target: 'giddys-blinko', ...msg }, e.origin);
  if (m.type === 'ready') reply({ type: 'capabilities', leaderboard: true });
  if (m.type === 'event') sendToYourServer(m.event);
  if (m.type === 'leaderboard_request') fetchRows(m.query).then(rows => reply({ type: 'leaderboard_rows', id: m.id, rows }));
});
```

## 3. Direct mount (own page)
Options: `theme, themes, level, assetBase, seed, storage, platform, splash, profile {id,name,avatarUrl}, leaderboard(query)->rows, onAction(name,data)->true to handle, onEvent(evt), unlockedThemes, cardBackTheme`. Returns `{ game, on, pause, resume, destroy }`. Events also fire as DOM `giddys-blinko` events on the mount element.
`storage` is optional and may hold any of: `getBestTime/setBestTime`, `getCards/addCard`, `getSettings/setSettings`, `getResults/addResult`, and the win / loss record `getRecord()` -> `{ wins, losses, bestStreak }` / `addRecord({ won, bestStreak })`. Anything you leave out is kept on the device.
Stable hooks (will not be renamed in 1.x): `profile`, `leaderboard`, `onAction`, `onEvent`, `storage`, `platform`, plus event `schema: 1`. Everything else is internal.

## 4. Who owns what (points and trust)
- **The game owns:** play, animation, the event stream, a replayable log in `round_ended.replay`.
- **The server owns:** the real point values, accounts, leaderboards, anti-cheat. Every point number in the game is a placeholder.
- Never trust a score a phone reports. Replay it on the server: `GB.Replay.verify(level, evt.data.replay, evt.data)` (README "Checking a round on the server"). Also: de-duplicate by `eventId`, issue rounds/seeds server-side, cap per day, reject impossible times.
- Account identity comes from your login, not the URL: have your server decide who a round belongs to.

## 5. Status
- Leaderboards and accounts: "coming soon" notice until a host sends `capabilities` (iframe) or passes `leaderboard` (mount).
- All three characters (Giddy, Buster, Rex) are playable. A theme can still be locked ("Coming soon") with `locked: true`.
- Per-character records: the host's `storage` may also supply `getChar(themeId)` and `addCharRound({ themeId, won, points, elapsed })`; without them this device's own are used (synced under `chars`).
- Tests: `node --test` in the project folder (214 passing). `tests/host.test.js` locks the host contract.
- Not yet reflected in the shared spec docs: streak multiplier (2x-5x on balls), locked worlds, help guide, profile "coming soon", the iframe bridge. This file and the README are the current truth.

## 6. Card back colour themes (theme store)
The easel button on the home screen opens the theme store: card back colours in two collections, **Classic** and **Liquidity UI Partner Palette** (Trip Sheet's seven colour families). Tile ids are `collection/name`, for example `classic/royal-violet` or `trip-sheet/ocean` (full list: `assets/cards/collections/collections.json`).

**The host owns who has what; the game only shows it.** Nothing is bought or earned inside the game. `classic/original` (Blinko Original) is always open.
- Tell the game what the player owns: mount option `unlockedThemes: ['trip-sheet/ocean']` (`'all'` opens every tile) and `cardBackTheme: 'trip-sheet/ocean'` for the one in use. Change them later with `game.setThemes({ unlocked, selected })`, or from an iframe parent: `postMessage({ target: 'giddys-blinko', type: 'themes', unlocked: [...], selected: '...' }, origin)`. Blinko's own menu look, **Blinko Legacy** (id `blinko/legacy`, the BLINKO tab; always available for now), is set with the mount option `menuTheme: 'legacy'` (the default for now is `'legacy'`; pass `'liquidity'` for the core Gold look), or later with `menuTheme` in `game.setThemes({ menuTheme })` / the `themes` message. An open store redraws at once.
- The game tells the host through `onAction(name, { id, collection, name })` (or the iframe `action` message with `data`): `theme-selected` when the player picks an owned tile (save it, pass it back as `cardBackTheme` next time; for the menu look the data also has `kind: 'menu'` and `selected: true|false`, and you pass it back as `menuTheme`), `unlock-theme` when they tap a locked one (return `true` to show your own screen, for example Trip Sheet's theme store; otherwise the tile lifts, shakes and says "Coming soon").
- Choosing a theme repaints every card back in the game (falling card, collection, viewer, end-screen pile) in the chosen colour straight away.

See `docs/Theme-unlocks-handoff.md` for the proposal for the Trip Sheet / points engine side, and `docs/Points-and-plugin-handoff.md` for points, leaderboard and plug-in hooks.

## 7. Characters, practice rounds and stable ids
- **Stable ids (will not be renamed in 1.x):** characters `giddy`, `buster`, `rex`; card backs `collection/name` such as `classic/royal-violet` and `trip-sheet/ocean` (the same ids Trip Sheet uses).
- **Who is free:** Giddy always. `CONFIG.access.lockedCharacters` (in `src/config.js`) lists the characters that start locked; it is `['buster', 'rex']` for now (Buster and Rex start locked; set `[]` to open them). The host then opens them with the mount option `unlocked: ['buster']`, `game.setUnlocked([...])` at any time (`'all'` opens everyone, leaving one out locks it again), or the iframe `unlocked` message.
- **A tap on a locked character** (or START on it) calls `onAction('unlock-character', { id })`. Return `true` to show your own screen (a store, a price); otherwise the portrait shakes and says "Coming soon".
- **`?unlock=all` / `?unlock=rex` in the address** only works on localhost and test addresses (site-beta and so on). It is ignored on GiddysBlinko.com and .ca (`CONFIG.access.productionHosts`). The host's own `unlocked` list always counts.
- **Counted rounds:** the server issues `{ roundId, seed }` and hands it over before the player presses START: `game.setNextRound({ roundId, seed })`, the iframe `round` message, or the mount option `nextRound: () => ({ roundId, seed })` (asked at START). It is used once and the game then plays that exact seed, so the server can replay it with `Replay.verify`. A round with no issued seed is a **practice round**: the phone picks its own seed and `round_started.data.practice` is `true`, so the server should not count it. `roundId` and `seed` ride on every event as before.

## 8. The points engine host (`src/engineHost.js`, build 45)
The standalone page connects the game to the points engine through one file; other hosts can do the same or keep their own. It uses only the hooks above plus three new ones: `game.setProfile(profile)` (the engine's `profile`, with `stats`, `cards`, `canLink`, `canDelete`, `nudge`; null = guest), `onAction('link-code')` and `onAction('delete-account')` (shown as LINK TRIP SHEET and DELETE ACCOUNT when the profile allows), and the mount option `client` (`web` | `ios` | `android`). See `docs/Engine-wiring-notes.md`.

## 9. Hero cards and the sync note (build 48, version 1.1.0)
- **Cards are data.** `CONFIG.card.kinds` now holds eight cards in two collections (`CONFIG.card.collections`): Challengers (`bahbreh`, `armoured`, `laine`) and Heroes (`hero-giddy`, `hero-buster`, `hero-rex`, `hero-grampa`, `hero-tokin-junior`). Card ids are stable and match the points engine catalog. A chest picks a card by `weight` (5 common, 2 uncommon, 1 rare per card), so adding cards changed the drops: that is why `GB.VERSION` is 1.1.0, and the engine must pin 1.1.0 before counted rounds of this build pay.
- **Sync note (shared with Trip Sheet):** mount option `accounts: true` says the host offers accounts. Profile fields `offline` (with `syncedAt`, ms) and `pending` (counted rounds not yet confirmed) tell the home screen to show "Last synced 4:20 PM" or "Points pending"; a guest sees "This phone only". The words live in `CONFIG.syncNote`; the logic is `src/core/syncNote.js` (`GB.SyncNote.describe`), which knows nothing about Blinko, so another app can take it as it is.

## 10. Footer card and account line (build 49)
- The NEW VERSION banner is gone: the update check shows on the drawers' footer card (`src/view/footerCard.js`, `GB.FooterCard`, Trip Sheet's footer card), whose arrows reload the game. `updateCheck: false` also hides the arrows.
- With `accounts: true`, Settings shows the account line: "Account ending XXXX" (last 4 of `profile.id`) and whether it is synced (`GB.SyncNote.account(profile)`). Pass only the public id; keys and tokens never reach the game.
