# Giddy's Blinko: developer integration guide (1.0.0)

For the Kinnected developer, Trip Sheet, and the OFiDCrypt website/app rebuild. The game is a static web app: no server of its own, no secrets in it.
Live at https://GiddysBlinko.com (also GiddysBlinko.ca). Use `https://GiddysBlinko.com` as the origin when checking `postMessage` origins. Source: `apps/giddys-blinko/` in OFiDCrypt/ofidcrypt.github.io, branch `redesign` (`main` is the old Unity site: never overwrite it).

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
| `event` | `event` | every game event (round_started, ball_caught, round_ended ...); same object as `onEvent` (README "Events") |
| `leaderboard_request` | `id`, `query {metric:'points'\|'time', period:'all'\|'week'}` | the player opened the trophy |
| `action` | `name` ('profile' or 'leaderboard') | the player tapped that button |

### Messages your page sends to the game (`iframe.contentWindow.postMessage(msg, 'https://GiddysBlinko.com')`)
All have `target: 'giddys-blinko'`.

| `type` | fields | meaning |
| --- | --- | --- |
| `capabilities` | `leaderboard: true` | turns the trophy from "coming soon" into the real leaderboard |
| `leaderboard_rows` | `id` (from the request), `rows [{rank, name, value, isYou}]` | the answer; no answer in 6 s shows an empty board |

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
- Tests: `node --test` in the project folder (184 passing). `tests/host.test.js` locks the host contract.
- Not yet reflected in the shared spec docs: streak multiplier (2x-5x on balls), locked worlds, help guide, profile "coming soon", the iframe bridge. This file and the README are the current truth.

## 6. Card back colour themes (theme store)
The easel button on the home screen opens the theme store: card back colours in two collections, **Classic** and **Liquidity UI Partner Palette** (Trip Sheet's seven colour families). Tile ids are `collection/name`, for example `classic/royal-violet` or `trip-sheet/ocean` (full list: `assets/cards/collections/collections.json`).

**The host owns who has what; the game only shows it.** Nothing is bought or earned inside the game. `classic/original` (Blinko Original) is always open.
- Tell the game what the player owns: mount option `unlockedThemes: ['trip-sheet/ocean']` (`'all'` opens every tile) and `cardBackTheme: 'trip-sheet/ocean'` for the one in use. Change them later with `game.setThemes({ unlocked, selected })`, or from an iframe parent: `postMessage({ target: 'giddys-blinko', type: 'themes', unlocked: [...], selected: '...' }, origin)`. An open store redraws at once.
- The game tells the host through `onAction(name, { id, collection, name })` (or the iframe `action` message with `data`): `theme-selected` when the player picks an owned tile (save it, pass it back as `cardBackTheme` next time), `unlock-theme` when they tap a locked one (return `true` to show your own screen, for example Trip Sheet's theme store; otherwise the tile lifts, shakes and says "Coming soon").
- Not done yet: choosing a theme only records the choice and tells the host. The card pictures in the game do not repaint in the chosen colours yet.

See `docs/Theme-unlocks-handoff.md` for the proposal for the Trip Sheet / points engine side.
