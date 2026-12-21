# Note for the points, leaderboard and Trip Sheet agent: Giddy's Blinko as of build 38 (Dec 18, 2026)

Paste-ready message first, then the spec. Full detail lives in the repo under `apps/giddys-blinko/` (branch `redesign`; `site-beta` is staging; **`main` is the archive of the old site: never merge into it or save to it**): `INTEGRATION.md`, `docs/Points-and-plugin-handoff.md` (sections 8 to 11a list what we need back), `docs/Card-claims.md`, `docs/Rarities.md`, `README.md`.

## Message

Hi. Giddy's Blinko is now a drop-in game for Trip Sheet, Kinnected and the website. The game never talks to a points server itself: it raises events, and your side decides what they are worth. Point values in the game are placeholders. Please do not edit the game's own files for this; everything below is a hook you pass in.

What is new since you last looked (builds 29 to 38): an Account drawer (opened from the picture at the top left), a card collection with rarities, a corner card tray on the results, a Pulse box (Connection, GitHub, Server, Solana), a clean "can't load" screen with TRY AGAIN, and offline play after a first visit.

What we need from you, in order: (1) the point values and coin conversion, (2) where the points engine lives and what "up" means for it, (3) what a Trip Sheet / Kinnected sign-in returns, (4) who issues counted rounds (`roundId` + `seed`) before START, (5) which unlocks the engine owns (characters Buster and Rex, card back colours). The numbered questions are in `docs/Points-and-plugin-handoff.md` sections 8, 10 and 11.

## Spec: what you pass in, and what comes out

| Direction | Hook | Shape |
|---|---|---|
| in | `profile` | `{ id, name, avatarUrl, level?, points? }`. `level` and `points` are optional and engine-owned; the game never invents them. Without `profile` the player is a guest |
| in | `leaderboard(query)` | `query = { metric: 'points' \| 'time', period: 'all' \| 'week' }`; return rows `[{ rank, name, value, isYou }]` (promise allowed). A row with `isYou: true` gives "You are #n this week" in the Account drawer |
| in | `unlocked` / `game.setUnlocked([...])` | characters that are open (`'buster'`, `'rex'`; Giddy is always free; `'all'` opens everyone) |
| in | `unlockedThemes`, `cardBackTheme` / `game.setThemes({ unlocked, selected })` | card back colours the player owns and the one in use (ids like `trip-sheet/ocean`) |
| in | `nextRound: () => ({ roundId, seed })` or `game.setNextRound(...)` | a counted round, used once at START. No issued seed = a practice round (`round_started.data.practice` is true; do not count it) |
| in | `storage`, `platform` | optional saves (best time, record, cards) kept on your server; `platform.use('user')` / `use('db')` |
| in | `solanaRpc`, `serverUrl` | optional addresses for the Pulse box (never a keyed RPC address: the key would be public) |
| in | `game.setServerStatus('online' \| 'offline' \| null)` | tell the Pulse box about your server; `null` goes back to the game's own ping |
| in | `onLoadFail(info)` | `info = { reason: 'offline' \| 'slow' \| 'files', files }`; return `true` to show your own screen, otherwise the game shows TRY AGAIN |
| out | `onEvent(evt)` | every game event, `schema: 1`, unique `eventId`, running `seq`, with `roundId` and `seed`: `round_started`, `ball_caught`, `card_collected`, `round_ended` (carries a replayable log), `card_claim` (placeholder, nothing is sent) |
| out | `onAction(name, data)` | `'profile'`, `'leaderboard'`, `'settings'`; `'sign-in'` `{ provider: 'trip-sheet' \| 'kinnected' }`; `'unlock-character'` `{ id }`; `'theme-selected'` / `'unlock-theme'` `{ id, collection }`. Return `true` to show your own screen; return nothing and the game shows its own |

In an iframe the same things travel as `postMessage` (see `INTEGRATION.md` section 2). Counted rounds can be verified by replaying the log with `GB.Replay.verify`.

## Server side we already prepared (Railway, repo `giddy-key-swaps`)

- Branch `solana-health-endpoint` (not merged): adds `GET /api/solana-health` (asks the private Helius RPC, answers only `{ status: 'ok' | 'down' }`, cached 15 s) and allows the origins `giddysblinko.com`, `giddysblinko.ca` (with `www.`) and `ofidcrypt.com`. The Railway server's root `/` is what the Pulse box pings for "Server".
- Any new engine endpoint must allow those origins in its CORS list, or the game cannot read from it.

## Cards and NFTs: what exists, what does not

**Nothing in the game touches a wallet or a chain.** What is built is only the shape of what a claim server would receive, so the game never has to change when one exists. Full detail: `docs/Card-claims.md`, `docs/Rarities.md`, handoff section 10.

- **Cards today:** three kinds with permanent ids (`bahbreh`, `armoured`, `laine`) and three rarities (common, uncommon, rare; one table, `CONFIG.card.rarities`). Drop chance is each card's `weight`. Cards are kept per device (or per account through `platform` / `storage`). Point values on cards are placeholders.
- **The claim:** when a round ends with at least one card caught, the game raises one `card_claim` event (`GB.CardClaim.build`). It carries `claimId` (account + level + seed + ticks, so the same round can never claim twice), `account` (`guest` when signed out), the `replay` (seed and drop log), `claimedResult`, and `cards[]` with `kind`, `rarity`, `serial: null`, `mint: null`, `status: 'pending'`. **Nothing is sent anywhere**; a host may listen for the event.
- **What the server side would do (our proposal, not built):** replay the round with `GB.Replay.verify` and compare it with `claimedResult`; de-duplicate by `claimId`; refuse guests; fill in `serial` (this copy's number within a fixed supply for its rarity) and `mint` (the Solana mint address); move `status` from `pending` to `claimed` to `minted`.
- **Solana side:** the owner is a Solana specialist who has minted NFTs before and has Solana node and NPM projects and plug-ins that can be reused, so the minting service can be built from those rather than from scratch. Which NFT standard to use (for example a regular or a compressed NFT) is **not decided**; the engine side should pick it. The Railway server already holds the private RPC (`RPC_URL`, Helius), so minting would run there, never in the browser. The game already reports Solana health through the Pulse box (`/api/solana-health` on the branch `solana-health-endpoint`).
- **Open questions (need an answer before anything is minted):**
  1. Supply per rarity?
  2. Who runs the claim server (Railway, with the points engine)?
  3. Can guests claim, or only signed-in accounts?
  4. How does a claim wait while the player is offline? (The game now works offline after a first visit, so a claim can be raised offline and must be re-sent later; `claimId` makes a resend safe.)
  5. Is a card minted automatically, or only when the player asks?
  6. Does a minted card change the card's art or add anything on the card back, and who holds the wallet (the player's own, or a custodial one)?
- **Rules we are keeping:** card kinds and rarity ids never change once released; the phone never decides a card is minted; the server alone sets `serial` and `mint`.

## Proposal: one shared Classic Blinko theme for Trip Sheet and Blinko

The Trip Sheet side said it is willing to consider this. Nothing below is built on the Trip Sheet side; the Blinko side already works this way, so it costs Trip Sheet only a mapping. Existing detail: `docs/Theme-unlocks-handoff.md`, `INTEGRATION.md` section 6.

1. **Shared ids, one meaning in both apps.** Tile ids are `collection/name`. Classic: `classic/original` (always open), `classic/royal-violet`, `classic/lagoon`, `classic/sunset`, `classic/emerald`, `classic/candy`, `classic/rose-gold`, `classic/aurora`, `classic/solar`. Partner Palette (Trip Sheet's own seven colours): `trip-sheet/original`, `ocean`, `emerald`, `rose`, `violet`, `ember`, `graphite`. Menu look: `blinko/legacy`. Ids are permanent. The full list and the art are in `assets/cards/collections/collections.json` (each card back is three layers: base, hexagons, logo).
2. **Blinko Legacy as the Classic look (menu theme).** Deep purple panels `#1a0f33`, text `#d8d0ee`, gold outlines `#f5c542`, pink accent `#d81b9a`, round pill buttons, gold person and trophy icons in the drawer headers. Trip Sheet can adopt the same tokens for a "Classic Blinko" skin, or keep its own Gold look and only share the card backs.
3. **Who owns what.** Trip Sheet / the engine owns which ids a player has and what the player chose; the game only shows them and reports taps. To the game: `unlockedThemes`, `cardBackTheme`, `menuTheme` or `game.setThemes({ unlocked, selected, menuTheme })`. From the game: `onAction('theme-selected', { id })` and `onAction('unlock-theme', { id })`.
4. **Decisions for Trip Sheet** (these are the open questions from `Theme-unlocks-handoff.md`): does one unlock open both the Trip Sheet colour and the Blinko card back; can Blinko play earn unlocks (the engine would hold the balance); should the Classic collection also appear inside Trip Sheet; where does the chosen theme live so it follows the player; is the Partner Palette the first of several partner collections (one tab and id prefix each)?
5. **Shared footer brand line (visual match).** Every Blinko drawer ends with CLOSE, then a brand line: a 32 px rounded "LQ" mark (fill `#2d2a20`, stroke `#c9a24a`, letters `#e8c767`), then "Giddy's Blinko" 13 px bold and "v1.0.0 · build N" 11 px, both left-aligned beside the mark in the same muted lilac `#d8d0ee`, then "© 2026 OFiDCrypt". Gaps: CLOSE to mark 14.7 px, mark to © 10.3 px, © to the bottom 11.7 px. The spacing is tuned by eye (the text block sits slightly low so the margins look equal). Trip Sheet's footer is slightly larger today; this is the size to copy.

## What stays the same

Point values are placeholders. The shared points, leaderboard, storage and frame-bridge files stay untouched. The game owns play, animation and the event stream; the engine owns scores, levels, unlocks and the leaderboard.
