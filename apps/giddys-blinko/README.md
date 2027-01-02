# Giddy's Blinko

A 2D tap game in plain HTML, CSS and JavaScript on Phaser. No build step. Tap the sky zone to drop a ball; the character at the bottom slides left and right on its own. Catch 30 balls to win; lose after 15 are popped by spiked blocks or the Armoured Bahbreh (both numbers move during a round, see "Swings, streaks and saves" below). Crates release a burst of balls (they count too), coins, a card or a sheep. The two numbers are placeholders in `CONFIG.rules`; `CONFIG.difficulty` makes the bars spin faster and sheep likelier as the catch count rises.

Run the tests with `npm test` (Node 18 or newer, no packages to install).

## World builder crane opens on release, for iPhone (build 148)

- Tokin (Dec 30): "The button doesn't open the browser for testers on an iPhone currently"; "It's the crane button here".
- `src/view/ui.js` `IconButton` takes `onRelease`: the button acts when the finger lifts over it after a press that began on it (a slide off cancels), with the click sound still on touch-down. Only the crane (`src/view/menuTopBar.js`) uses it. Phaser runs touch-down inside the browser's touchstart, and iPhone (Safari, its in-app views, the iOS web view) only lets a page open a new tab from a finished tap, so the builder's new tab was dropped. The other icon buttons still act on touch-down. Tests: `tests/iconButtonRelease.test.js`.

## Level builder: loads fast behind a loading screen, picture previews of every look (build 147)

- Tokin (Dec 30): "add a loading screen as it takes 8-18 seconds to load", "add asset preview to the world builder and don't collapse the theme styles hub default", "include all proposed designs". Details in builder/README.md.
- The builder asked for the game's 131 files one after another (8 to 20 s on a phone); now all at once, run in order, behind a holo-pass loading screen. Swap looks opens by default with a picture of every look: 16 spinners, 64 spikes, 16 shelves, plus the Emerald and Deep sea themes.

## Plinko: drop a ball from anywhere above the pegs (build 146)

- Tokin (Dec 30): "Can we have balls dropped from anywhere in the above space same as Blinko?"
- `plinko/js/physics.js` `drop(x, cup, y)`: the ball starts where the space above the pegs was tapped, anywhere from the top of the board (`dropTop`) to just above the pegs (`dropBottom`), as Blinko drops its ball where its sky was tapped. Without `y` it starts on the old line (`dropY`), so a single test drop and replays are as before.
- No cup is out of reach: the guide steers a ball toward its cup on every peg (bigger steps when the cup is far), aims it straight at the cup after the last row, and hops it off a cup's rim toward its own. Checked over 1,160 drops from all over the space, the far corners to the far cups included: every ball in its own cup. Counted rounds still land in the engine's cups.
- The board's drop line sits just above the pegs, with a faint glow over the whole space above them while there are balls to drop; the line under the title reads "Tap anywhere above the pegs to drop". (Blinko's own drop code lives in the game's Phaser scene, so the board, a page of its own, follows the same rule rather than sharing the code.)

## Plinko: balls bounce off each other, and a win test for rounds that don't count (build 145)

- Tokin (Dec 28: "2 colliding balls in plinko needs to bounce off each other and recalculate the appropriate path", "If they touch each other it's impossible to cross", "I can't simulate end of round I haven't won yet"; Dec 30: "Rebuild").
- `plinko/js/physics.js` `collideBalls()`: touching balls are pushed apart along the line between their centres (twice a step, so they never overlap or pass through) and bounce. A ball that already landed stays put and another can rest on it in the cup. Each ball then forgets its last peg so the next peg steers it to its own cup again; below the pegs it is re-aimed in the bounce. A single ball's path is unchanged, and the cup is still decided before the drop (by the engine in a counted round), so prizes and odds don't change.
- Win test: `plinko/?win=card` (or gold, rare, good, powerup, 10) makes every ball of a round that doesn't count land in a cup that gives that prize; in the game `?plinko=1&win=card`. Never in a counted round; the board says so in its small print.
- The 500 and 50 point cups wait for the points engine's Plinko table (settings.plinko), which decides counted rounds; the board's table is matched to it once that is in.

## Design in one paragraph

The rules live in a **simulation** (`src/sim/`) that has no Phaser and no browser code. A **view** (`src/view/`) draws it. Because the simulation is deterministic (fixed time step, seeded random numbers, no device-dependent maths), a round is fully decided by `(level, seed, list of drops)`. A server can load the same simulation in Node, replay that, and check the result a phone claims before awarding points.

## Folder layout

| Path | Purpose |
| --- | --- |
| `index.html` | Standalone page and script load order |
| `src/config.js` | Rules, physics tuning, layout numbers, fixed step |
| `src/levels/level1.js` | Where platforms, bars, spikes, chests and backup chest spots sit (versioned) |
| `src/themes/` | One file per character (`buster`, `rex`, `giddy`) plus `default`: colours, title and the image for each named slot (versioned) |
| `src/sim/scoring.js` | Points: balls, coins, cards and the time bonus (pure, so the server gets the same answer) |
| `src/sim/difficulty.js` | How hard the round is at a given catch count (pure) |
| `src/core/` | `validate` (checks themes and levels), `platform` (the host adapter), `storage` (best time, cards, settings and this device's rounds, kept per account), `localLeaderboard`, `motion` (the motion switch) |
| `src/sim/` | `World` (the rules), entity classes (`Sheep` walkers, `Bahteh` hopper, `Chest`, ...), `Rng`, `FixedStepper`, `rewards`, `Replay`. **No Phaser.** |
| `src/view/` | Drawing only, one class per file: `WorldView` (scenery, balls, coins, chests), `HeroView` (the character sprite, turntable, shadow), `HeroAnimator` (which clip she plays), `HeroShadow`, `LoseOutro` (the zoom after losing), `Backdrop`, `Hud` (the counters, timer and points), `ScoreFx` (the animated numbers on the HUD), `LifeFx` (heart and skull), `StreakTracker`, `MenuOverlay`, `CardBook`, `Banner`, `Effects` (general one-shots: glow, confetti, flips, shake, smoke), `ui.js` (sharp text, `Button` and the shared button styles), `TextureFactory` (placeholders) |
| `src/scenes/gameScene.js` | Menu / play / end screens and the frame loop |
| `src/host.js` | `GiddysBlinko.mount()`: the API other apps use |
| `tests/` | Unit and scene tests (`node --test`) |
| `docs/` | Design and handoff notes: `Rarities.md` (the rarity table), `Card-claims.md` (the server placeholder), `Points-and-plugin-handoff.md`, `Theme-unlocks-handoff.md`, and the user guides |
| `tools/blinko-rules.js` | **The rules sheet**: every game rule in plain sentences with its numbers, built from `src/config.js`. Ask Giddy answers from it (through `giddy-facts.json`, `rules`) and the guides are filled from it, so the three never disagree |
| `tools/giddy-facts.js` | Writes `giddy-facts.json` (Ask Giddy's game facts, served at blinko.giddys.ca/giddy-facts.json): run with each build |
| `tools/guides.js`, `guides/` | The players' guides in Trip Sheet's format: `Blinko-One-Minute-Card.html` and `Blinko-Five-Minute-Quick-Start.html`, light and dark (`?mode=`), made from the rules sheet. `python3 tools/guides-pdf.py` prints the PDFs (needs WeasyPrint). Run `node tools/guides.js` with each build; `tests/guides.test.js` fails when a page is out of date |
| `assets/` | `shared/items` (ball, chest), `shared/coins`, `shared/shadow.png`: used by every theme. `cards/` and `sheep/`: collectable cards and the sheep. `themes/<id>/`: one folder per character. `audio/music` and `audio/sfx`: reserved for later (each has a README). Art every theme shares is listed once in `GB.sharedImages` (`src/config.js`); a theme only names its own art |

For developers connecting this to another app: see **INTEGRATION.md** (who owns what, messages, checklist).

## Plug it in: iframe quick start (Kinnected, any website)

The easiest way: show the game's address in an iframe. No game code on the host's side.

```html
<iframe id="game" src="https://blinko.giddys.ca/?embed&id=USER_ID&name=USER_NAME" allow="autoplay"></iframe>
```

- `id` keeps that player's saves apart; `name` is shown on the home screen and leaderboard. Anyone can edit an address, so a server must never trust it as proof: it checks scores from the replayable events (see "Checking a round on the server").
- Everything else is optional. To receive events and show a real leaderboard, add this listener to the host page:

```js
addEventListener('message', e => {
  const m = e.data;
  if (!m || m.source !== 'giddys-blinko') return;
  if (m.type === 'ready') e.source.postMessage({ target: 'giddys-blinko', type: 'capabilities', leaderboard: true }, '*');
  if (m.type === 'event') sendToYourServer(m.event);             // same objects as onEvent below
  if (m.type === 'leaderboard_request') {                         // m.query = { metric: 'points'|'time', period: 'all'|'week' }
    fetchRows(m.query).then(rows =>                               // rows = [{ rank, name, value, isYou }]
      e.source.postMessage({ target: 'giddys-blinko', type: 'leaderboard_rows', id: m.id, rows }, '*'));
  }
});
```

Until the host sends `capabilities`, the trophy shows "coming soon". Messages out of the game: `ready`, `event`, `leaderboard_request`, `action` (`profile` / `leaderboard` taps). Only messages from the parent page are believed; if the host does not answer a request within 6 seconds the leaderboard is simply empty. The code is `src/core/frameBridge.js`, locked by tests in `tests/host.test.js`.

Stable hooks for a page that calls `GiddysBlinko.mount` directly: `profile`, `leaderboard`, `onAction`, `onEvent`, `storage`, `platform`. Everything else is internal.

## Embedding in another app (Trip Sheet, Kinnected, the website)

```html
<div id="slot" style="width:360px;height:640px"></div>
<script src="/apps/giddys-blinko/vendor/phaser/phaser.min.js"></script>  <!-- the copy kept in this folder -->
<!-- then every script from index.html in the same order, except src/main.js -->
<script>
  const game = GiddysBlinko.mount(document.getElementById('slot'), {
    theme: 'buster',                     // name or a theme object to start on
    themes: ['buster', 'rex', 'giddy'],  // characters on the select screen (swipe or tap the arrows)
    level: 'level1',                     // name or a level object
    assetBase: '/apps/giddys-blinko/',   // folder that contains assets/
    onEvent: evt => sendToYourBackend(evt),
    // storage: { getBestTime() {...}, setBestTime(seconds) {...} },  // keep best time on your server
    // seed: 123,                         // fixed seed, for testing only
  });
  // game.on(fn) adds a listener; game.destroy() removes the game.
</script>
```

The game never talks to a points server. The host decides what to do with each event. Events are also dispatched on the mount element as a `giddys-blinko` DOM event (`event.detail` is the same object).

## Events

Every event has: `schema`, `eventId` (unique: `roundId:seq`, safe to use for de-duplication), `roundId`, `seq`, `type`, `tick`, `at` (ms), `game` (`name`, `version`, `levelId`, `levelVersion`, `themeId`) and `data`.

| `type` | `data` |
| --- | --- |
| `round_started` | `seed`, `levelId`, `levelVersion`, `themeId`, `ballName` (`ball`, `bulb` or `glove`) |
| `ball_spawned` | `ballId`, `source` (`player` or `chest`), `x`, `y` |
| `ball_caught` | `ballId`, `caught`, `streak` (run length), `multiplier` (1, or 2 to 5 while a streak pays more, see `CONFIG.streak.tiers`), `points` (what this ball paid) |
| `ball_popped` | `ballId`, `lost` |
| `chest_opening` | `chestId`, `shaking` (true when a sheep is inside) |
| `chest_revealed` | `chestId`, `outcome` |
| `coin_collected` | `coinId`, `kind`, `symbol` (CADG gold or GIDDY silver), `points` (that kind's value) |
| `chest_bonus` | `chestId`, `toWin` (negative), `lives`, `ballsToWin`, `maxLost` (the new targets) |
| `sheep_shaking` | `sheepId`, `seconds` (a Bahteh starts vibrating before it hops) |
| `sheep_hopped` | `sheepId` (a Bahteh leaves the ground: to another platform, or straight up and down) |
| `bahbreh_hit` | `ballId`, `sheepId`, `toWin`, `lives` (negative), `ballsToWin`, `maxLost` (the first touch on each regular Bahbreh) |
| `ball_saved` | `ballId`, `by` (`iron`: an Armoured Bahbreh flung the ball away instead of popping it; `chest`: the ball bounced up off a chest with a sheep in it) |
| `chest_respawned` | `chestId` (an opened chest returns after `CONFIG.chest.respawnSeconds`) |
| `card_claim` | the placeholder a server would receive after a round with cards: `claimId`, a `replay`, the `claimedResult` and `cards[]` (`kind`, `rarity`, `serial: null`, `mint: null`, `status: 'pending'`). Nothing is sent anywhere; see `docs/Card-claims.md` |
| `round_ended` | `status` (`won`/`lost`), `caught`, `lost`, `ballsToWin`, `maxLost` (the final targets after swings), `coins`, `coinPoints`, `timeBonus`, `points`, `ticks`, `elapsed`, `replay` |

## Checking a round on the server

Never trust a score a phone reports. Send the `round_ended` event to your server and replay it:

```js
const GB = require('./src/sim/node.js');          // loads the simulation, no Phaser
const level = GB.levels.level1;                   // use the level and version the replay names

const check = GB.Replay.verify(level, evt.data.replay, evt.data);
if (!check.ok) reject(check.errors);              // otherwise award points for check.result
```

`verify` rejects malformed logs, the wrong level or game version, and any claimed `status`, `caught`, `lost`, `coins`, `ticks` or `points` that differs from the replay. The server should also:

- store `eventId`s and ignore repeats (a retried request must not pay twice);
- issue the round (and ideally the seed) itself, and reject rounds it did not issue or that were already used;
- cap points per day and per account;
- reject results faster than a plausible minimum time.

## Rules that keep the simulation replayable

The tests enforce these:

1. Everything under `src/sim/` runs on fixed steps of `CONFIG.step`. Never use wall-clock time there.
2. Use `world.rng` for randomness. No `Math.random`, `Date.now` or `performance.now` in `src/sim/`.
3. No `Math.sin`, `cos`, `atan2`, `hypot`, `pow` or `exp` in `src/sim/` (browsers can differ in the last digits). Use `GB.detSin`, `GB.detCos` and `GB.len`.
4. No Phaser, `window`, `document` or storage access in `src/sim/`, `config.js`, levels or themes.
5. Changing physics numbers or a level changes how rounds play out. Bump `GB.VERSION` (and the level's `version`) so old replays are rejected instead of silently failing.

## Make a new theme

1. Copy `src/themes/default.js` to `src/themes/<name>.js` and change the key and `id`.
2. Point each slot in `images` at a file in `assets/`. A slot left `null` gets a plain placeholder.
3. Add the script tag in `index.html` (after `default.js`) and pass `theme: '<name>'` to `mount`.

Slots: `background`, `skyZone`, `ground`, `hero`, `avatar` (menu portrait), `heroBase` (optional disc under the hero that turns as it moves, used by Rex), `ball`, `bar`, `platform` (the horizontal shelves), `spike`, `coinCadg`, `coinGiddy`, `chest`. Each theme names its dropping item with `ballName` and the results screen's name for them with `ballPlural` (Giddy `Bouncy balls`, Rex `Bulbs`, Buster `Gloves`): Giddy `ball`, Rex `bulb`, Buster `glove` (files `ball.png`, `bulb.png`, `glove.png`; the HUD and hint use the name). Theme art lives in `assets/themes/<id>/`; replace a file with the real art under the same name. Platform images have a 20 px glow margin around the shelf (see `CONFIG.art`).

## Cards, stage and rolling coins

- **Cards:** a chest can drop a collectable card (`CONFIG.card.kinds`: the Challengers Bahbreh, Armoured Bahbreh and King Laine, and since 1.1.0 the Heroes Giddy, Buster, Rex, Grampa and Tokin Junior). It falls face down, its back glistening like the card collection's backs, the hero collects it, and it flips face up at the top right. Each card scores its own `points` (its Power, as a placeholder) and fires `card_collected`. Art is in `assets/cards/`; `cardBack` is an optional theme slot for a custom back.
- **Card collection:** the main menu has a CARDS button (shows how many different cards are owned). The collection screen shows owned cards with a count and unowned ones face down; tap an owned card to see it large. Cards are saved the moment they are caught, even if the round is lost. Default storage is the browser (`gb_cards`); a host can pass `storage.getCards()` / `storage.addCard(id)` to keep them on a server. What cards are *for* is undecided; today each one scores its points.
- **Sheep:** a chest can release a sheep (Bahbreh, or the Armoured Bahbreh). It walks back and forth on its platform, jumps at random and spins in the air; balls bounce off Bahbreh like a moving hurdle, and Armoured Bahbreh pops any ball that touches it (counts as lost, like a spike; `ball_popped` has `by: 'spike' | 'iron'`). At most `CONFIG.sheep.max` at once, each leaves after `lifeSeconds`. Art: `assets/sheep/` (placeholder discs cropped from the cards; send cut-outs). Events: `sheep_spawned`, `sheep_left`.
- **Stage:** optional `stage` image drawn along the bottom behind the hero (Buster's boxing ring, Rex's mine rail); `theme.stageHeight` sets its height.
- **Coins roll:** coins roll along the ground like wheels, turning at the rate they travel, then settle (`CONFIG.coin.rollFriction`).

## Points

Every ball caught, from the sky or from a crate, is a **bouncy ball** (EXPB, the multicolour ball) worth `CONFIG.scoring.ballPoints` (10). Coins pay their own points in `CONFIG.coin.kinds`: gold coin (CADG) 500 and silver coin (GIDDY) 50, with gold the rare one. Each coin a crate gives is rolled on its own, so a crate can give gold and silver together. The gold chance (`CONFIG.coin.mix`, default 15%, kept between 5% and 40%) rises when the player is behind (more popped than caught, as a share of the targets) and falls when they are ahead, which is the lever for tuning the win/loss ratio (`World.goldChance()`). A caught card adds its attack (power) and defense **added together** (`CONFIG.card.kinds[].points`, computed from `power + defense`): Bahbreh 825, Armoured Bahbreh 1650, King Laine 2000, the biggest prizes in the game (a gold coin is 500). Card points are the total of the cards' values. A win also pays a time bonus (`CONFIG.scoring.timeBonus`). `summary().points` = ball points + coin points + card points + time bonus; the server's `Replay.verify` rejects a different claimed `points`. All values are placeholders.

## Difficulty

`CONFIG.difficulty` holds `[start, end]` pairs: `barSpeed` (how fast the spinning bars turn) and `sheepWeight` (how much likelier a crate is to release a sheep). `GB.Difficulty.at(world)` (`src/sim/difficulty.js`) blends them by `caught / ballsToWin`, so the round gets harder as it goes. It is a pure function of the round so far, so the server replay agrees. Settings can pick a preset later by swapping these numbers; nothing else changes. Crates give `balls` (a burst of `CONFIG.chest.ballCount`), `coins`, `card` or `sheep`, each with a weight in `CONFIG.chest.outcomes`.

## Smooth motion

The simulation runs at a fixed 120 steps per second; drawing blends between the last two steps (`WorldView.sync(alpha)`), so motion stays smooth on 60, 90 and 120 Hz screens instead of stuttering when a frame lands between steps.

## Sharp rendering

The canvas is drawn at the device pixel ratio (up to 3x). Keep source art at least 3x its on-screen size; the coin art is 192 px for a 30 px coin. Themes are checked by `GiddysBlinko.validate.theme()` when mounted.

## Make a new level

Copy `src/levels/level1.js`, change the numbers and the `id`, add it to `index.html`, and pass `level: '<name>'`. Levels are checked by `GiddysBlinko.validate.level()`.

## Add a chest reward (for example an enemy)

1. Add `{ id, weight }` to `chest.outcomes` in `src/config.js`.
2. Add `{ label, apply(world, chest) }` under that name in `src/sim/rewards.js`. Use only `world.rng` for randomness.
3. If it needs its own sprite or animation, handle it in `src/view/worldView.js` (a character move goes in `src/view/heroAnimator.js`).
4. Add a test in `tests/world.test.js`.

## Animated hero (0.4.0)

A theme can add `animations.hero`: one sprite sheet of equal square frames (`path`, `frameWidth`, `frameHeight`, `displaySize`, `yOffset`, `hand`) plus named `clips` (`start`, `end`, `fps`, `repeat`). `HeroAnimator` picks the clip:
- `idle`: standing facing forward, blinking and glancing in a loop (between rounds, and while the game-over screen is up). `move`: side-on walk pose while she slides (flipped for left). `reach`: arm and ball raised while a ball falls toward her (flipped when the ball is on her other side); it also holds as the win pose.
- Pose pacing lives in `CONFIG.pose`: how early she starts reaching (`reachAbove`), how long the arm stays up after the ball (`reachLingerMs`) and how far a ball must cross over before she switches arms (`flipDeadZone`).
- `turnOut` / `turnIn` (optional): turning round through the front when she changes direction, so left and right is not an instant flip.
- Giddy's sheet is `assets/themes/giddy/hero_sheet.png` (74 frames, 256 px, 8 per row), made from the supplied video. The still `hero.png` stays as the fallback and for menus.
- To animate Buster or Rex, give each an `animations.hero` block with its own sheet. Themes without one keep the still picture. New moves (a new `HeroAnimator` rule plus a clip) can be tried one at a time.

## Round endings

- **Lose, animated (default):** the action pauses, the camera zooms in on her (facing forward) and stays there while the game-over overlay (`GameOverOverlay`: title, points, short stats) fades in over her. One tap fades the overlay, zooms the camera back out and fades in the full results panel (the plain summary); the next tap goes to the menu. `CONFIG.gameOver.summaryAfterZoom = false` skips the summary. With no taps the zoomed screen moves on to the results by itself after `autoSummarySeconds` (4), and the results show "Back to menu in Ns" underneath and return to the menu after `autoMenuSeconds` (10). A tap skips any wait. The countdown also shows after a win.
- **Lose, plain:** with "End game animation" switched off in Settings, losing goes straight to the full results panel (`Banner`) with no zoom.
- **Win:** she holds the ball up while rainbow (EXPB colour) confetti falls (`Effects.confetti`).
- **Shadow:** every character shares `assets/shared/shadow.png`; a theme can override it with its own `images.shadow`.

## Home screen, settings, profile and leaderboard

- The home screen has a slim top bar (`MenuTopBar`): the player's picture and name on the left (a guest silhouette and "Guest" until an account is connected), a leaderboard button and a settings gear on the right.
- **Settings** (`SettingsScreen`): a list of switches. For now one: *End game animation*. Add a switch with one line in `ROWS` plus a default in `CONFIG.settingsDefaults`. Saved through the host's `storage.getSettings / setSettings`, or the browser if the host gives none.
- **Leaderboard** (`LeaderboardScreen`): tabs *Top points* and *Top time*, a filter *All time* / *This week*, and up to 8 rows with rank, picture, name and value; the player's own row is highlighted. The host supplies the rankings with `leaderboard: ({ metric: 'points' | 'time', period: 'all' | 'week' }) => rows` (rows are `{ rank, name, value, isYou }`, fastest time first for `time`; a Promise is fine). Without it the screen shows this device's own best rounds (`GB.localLeaderboard`, from the last 50 rounds saved in local storage; Top time counts wins only), labelled as such, so a guest still sees their progress. Loading, empty and error states are built in. The rankings themselves must come from a server that replays rounds (see *Checking a round on the server*).
- **Profile:** until an account system exists it opens a short notice (`NoticeScreen`). A host app can take them over: pass `profile: { id, name, avatarUrl }` and `onAction: (name) => true` (`name` is `'profile'` or `'leaderboard'`); returning `true` means the host is showing its own screen and the game stays out of the way. The leaderboard itself belongs on the server; the game only needs to ask the host to open it.
- Buttons and round icon buttons come from `src/view/ui.js`, so every screen matches.

Home screen (0.6.6): the round HUD (balls, lost, time, points) is hidden on the home screen so the last game's numbers never show; it returns when a round starts.

Results screen (0.7.0): `Banner.show()` takes a results object (`title`, `subtitle`, `sections` with `heading` and `rows`, `total`). The scene builds it in `GameScene.buildResult()`: one COINS category (gold coins, silver coins, bouncy balls, each in its own colour with its coin icon), then CARDS, BONUS, and the TOTAL underneath. The panel edge uses the character's menu colour.

## Architecture borrowed from Trip Sheet (0.8.0)

| Trip Sheet | Here | What it does |
| --- | --- | --- |
| Platform adapter (`kcPlat`) | `src/core/platform.js` (`GB.HostPlatform`), `mount(el, { platform })` | The only place the game touches its host: `use('user')`, `use('db')`, `use('downloads')`. A host passes its own adapter; the default is this browser. |
| Accounts on one device (`kcAcct`) | `src/core/storage.js`, `GB.Storage.create({ account })` | Each signed-in player's cards, best time and settings are kept apart. A guest uses the original keys. |
| Phone copy (local first, then sync) | same file: `push`, `flush`, `pending` | Saves land on the device first, then go to the host database; failures wait in an outbox. A view-only refusal is not retried. |
| Motion switch | `src/core/motion.js` | One switch ("Motion effects" in Settings, or the phone's reduce-motion) makes every tween finish at once and skips zoom, confetti and splash animation. |
| Splash, then start screen | `src/view/splash.js`, `CONFIG.splash` | LIQUIDITY / UX GAMES intro (LQ tile), then sponsor slides, over the game while it loads. Tap skips. `mount(el, { splash: false })` turns it off; `sponsors: [{ name, image }]` adds sponsors. Its Jost font comes from the game's own files (`assets/fonts/jost.css`, OFL licence in `assets/fonts/OFL.txt`), never Google Fonts (Jan 2 2027). |
| Shared helpers, numbered sections, plug-in modules | existing folders (`core`, `sim`, `view`) | Same rule: a helper lives in `core` only if two or more parts need it. |

Not borrowed yet (nothing to borrow until the Trip Sheet side exists): reading progress back from the host database on a new device, and the earned colour themes.

## Closing it properly (0.8.1)

`mount()` returns `{ game, on, pause, resume, destroy }`. A host that shows the game in a slide (for example Trip Sheet's Simple-mode profile) calls `pause()` when the slide leaves the screen, `resume()` when it returns, and `destroy()` when it is removed. `destroy()` stops the game, the intro and the online-retry listener, and is safe to call twice. Pass `splash: false` for an embedded slide, so the Liquidity intro only plays on the standalone page.

## Squeeze-out (balls and sheep)

A ball can be pinched between two sheep, or between a sheep, a shelf and a side wall. `World.squeezeFromSheep()` handles it: a ball under a sheep is slid sideways (never down into the shelf), pushes are re-checked against shelves and walls, and a ball still pinched after three tries is lifted straight up above the sheep. It runs after the ball-to-ball pass too, so a crate burst cannot shove a ball into a sheep or shelf. `tests/squeeze.test.js` crowds every shelf with sheep and checks 12 seeds for balls inside a sheep or shelf, or wedged for 1.5 s. Level 1 is now version 3 because this changes how rounds play out. A sheep sends a ball at most `CONFIG.sheep.knockMax` (340 px/s), slides a ball it lands on out sideways only as far as needed, and lifts a ball that stays pinned for a third of a second just clear of the sheep (no more teleporting).

## Sound (0.9.0)

`src/view/sound.js` makes every sound with the browser's Web Audio, so there are no sound files to load, swap or license. It is view-only: the rules never depend on it. Phones keep audio locked until the first touch, so `GB.Sound.unlock()` runs on the first tap.

| Sound | When | Notes |
| --- | --- | --- |
| Coin | a coin is collected | "Cha-ching" like a till: a metallic clack then a bright bell. Coins within 0.8 s of each other climb a pentatonic ladder (bells only, no more clacks) and roll over to the bottom after two octaves. Gold rings longer and brighter than silver. |
| Bouncy ball | a ball is caught | Bright two-step chime with a sparkle, a little higher for each quick catch in a row. |
| Pop | a ball is popped | Falling pluck and a puff of air. |
| Card | a card is collected | Rising four-note shimmer. |
| Sheep | a tap on a sheep (it hops), and on its own every 14 to 26 s | A nasal "meh-eh-eh" bleat, deeper for Armoured Bahbreh, a slightly different pitch per sheep. A sheep answers at most every 1.2 s, any two bleats are 0.45 s apart (so multi-touch cannot make a wall of noise), and the idle bleat waits 5 s after any other. |
| Chest, good | a chest gives balls, coins or a card | A magical harp sweep and twinkle. |
| Chest, bad guy | a chest releases a sheep | A silly low "dun-dun-DUUUN" with a crash. |
| Menu | button taps, swiping characters, a card turning in the card book | Tick, swish and paper flip. Follows the one Sound effects switch. |
| Round over | win or lose | A rising fanfare, or a gentle comical "wah wah wah". |
| Sky tap | a ball is dropped | A soft, quiet blip. |

Settings (Settings screen, saved with the other settings): `soundEffects` (on/off: the one switch for every effect; turning it on or off also sets `menuSounds` and `sheepSounds`), `volume` (LOW 0.3, MED 0.65, HIGH 1). A host can pass its own values through `getSettings`. To change a sound, edit its method in `sound.js`; to add one, add a method and call it from `WorldView.onEvent`.

## Clean-up pass (0.9.0)

- **Stretched character fixed (probably the cause):** `Effects.squash` re-read the sprite's current size each time. A catch that cut the previous squash short, most often a crate's 10 balls in a row, started from an already squashed size and the character slowly stretched out of shape. It now always squashes from the resting size (`tests/squash.test.js`).
- **Duplicates:** the art every theme shares (coins, cards, sheep, chest) is listed once in `GB.sharedImages`; `Card` and the coin-separation rule moved out of `coin.js` into `card.js` and `collectibles.js`; `index.html` description now says 30 to win and 10 lost.
- **Assets regrouped:** see the table above. Unused assets: none. Unused code: none found (checked every global and every class method).
- **Reserved for music:** `assets/audio/music/`, `CONFIG.music` (off), and an optional `music` slot on a theme (validated, null for now).

## Plug-in and modularity check (0.9.0)

Checked by reading the code and by tests (134 pass):

- **Art is swappable by data.** The only files that name an image path are `src/themes/*.js` and `GB.sharedImages` in `src/config.js`. A new character or world is a new theme file; `tests/scene.test.js` builds a brand-new "Neon" theme from data alone, swaps two images by changing paths, and plays a round with no code change. Slots left `null` get placeholders, so a half-finished theme still runs.
- **Rules are data.** Win/lose targets, points, difficulty, gold chance, chest odds, sheep and physics numbers are all in `src/config.js`; levels are `src/levels/*.js`.
- **The simulation stays separate.** `src/sim` never touches Phaser or the browser and avoids device-dependent maths (checked by `tests/structure.test.js`), so a server replays rounds exactly.
- **Host plug-in surface unchanged:** `mount(element, {theme, themes, level, assetBase, seed, storage, profile, platform, splash, sponsors, onAction, leaderboard, onEvent})` returns `{game, on, pause, resume, destroy}`. Points, accounts and leaderboards reach the host only through events, `platform` and `storage`, as in Trip Sheet's `kcPlat`.
- **Known gaps (nothing lost, but not swappable yet):** sound effects are made in code (`sound.js`), so a theme cannot swap them yet. Recorded files are reserved in `assets/audio/sfx/` but not wired. The Settings rows are a fixed list in `settingsScreen.js`, and a new art slot needs adding to the `SLOTS` list in `validate.js` and a placeholder in `textureFactory.js` (card faces are the exception since build 48: their slots come from `CONFIG.card.kinds`).

## Phaser is kept in this folder (Dec 16, 2026)

Phaser 3.80.1 is stored in `vendor/phaser/phaser.min.js`, with its MIT licence in `vendor/phaser/LICENSE.md`, instead of loading from cdnjs. The game then loads even when that site is down, and no outside site sees a player's IP address. The file is the unchanged `dist/phaser.min.js` from the official npm package `phaser@3.80.1` (package integrity checked against the npm registry). Phaser is the game's only library and is used only by `src/view/` and the scene; `src/sim/` stays Phaser-free. To upgrade, replace both files with the same files from a newer official release and run the tests.

## Rotation and portrait lock (Dec 16, 2026)

`src/core/viewport.js` fixes the game staying small after rotating to landscape and back: a phone reports its new size a moment after it turns, so the game now measures again on every resize and several times just after a rotation, and whenever its own box changes size. The game is portrait only: it asks the phone to lock to portrait (Android allows this only in full screen or an installed app; iPhone never does). Where that is refused, a touch screen held sideways shows "Turn your phone upright to play" and the game waits underneath, then carries on and re-measures when turned back. Computers and mouse screens are never blocked. The host's `pause()`/`resume()` and this hold use separate flags so they cannot undo each other.

## Version 1.0.0 (Dec 16, 2026)

Plug-in: new `src/core/frameBridge.js` (iframe messages, identity from the address) and the quick start above.


- **Final tidy (code layout):** shared helpers are now used everywhere instead of copies. `GB.clamp` replaces the hand-written min/max clamps (core, view and the hopping sheep), `GB.Motion.on(scene)` replaces the repeated motion checks, `GB.ui.text` supplies the sans-serif font so styles no longer repeat it, `GB.Swipe` (`src/core/swipe.js`) is the one swipe-versus-tap detector for the character select and the help guide, and `Hud.label()` builds the counter's name once. Long functions were split into named steps: `mount` (`resolveSetup`, `measure`, `watchScreen`), `GameScene.create` (`buildArt`, `buildSound`, `buildRound`, `buildScreens`), the menu constructor (`buildPortrait`, `buildButtons`, `buildBest`) and the results layout (`drawThumbs`, `drawRows`). Leaderboards stay plug-in: the screen only asks `bridge.fetchLeaderboard`, which uses the host's `leaderboard` function or this device's rounds (`core/localLeaderboard.js`), and `CONFIG.player.comingSoon` decides whether the screen is offered.

- **Portrait taps:** the character portrait reacts only to a real tap (finger down and up in the same place, under 10 px of movement, on the same character). A swipe that starts on it just scrolls the characters. A tap on a locked character shakes it with "Coming soon"; a tap on an open character pulses the START button twice (`MenuOverlay.pulseStart`; nothing with Motion effects off).

- **Player picture and name:** the home screen shows the OFiDCrypt picture (`assets/shared/ofidcrypt.png`) and the name OFiDCrypt in place of the grey guest figure (`CONFIG.player`; a host that passes a profile name keeps its own name). While `CONFIG.player.comingSoon` is true, a tap on the picture or the trophy shows "Accounts and leaderboards are coming soon to Liquidity apps and games." A host that handles the tap itself (`onAction`) or supplies real rankings (`leaderboard`) is unaffected. Set `comingSoon` to false to bring back the device's own best rounds screen.

First full release. `GB.VERSION` and `package.json` are 1.0.0; level1 is at version 15 (the spikes now start at a random spot each round; see below).

- **Coming-soon characters:** a theme with `locked: true` (`src/themes/`; none is locked right now, Buster and Rex are open). On the character select they are still swipeable, so players can see them, but the portrait is dimmed with a cream outline padlock on a round badge (the same padlock style as Trip Sheet's locked colour themes: rounded body, arched shackle, keyhole dot; drawn in code as `ui/lock`). The blurb reads "Coming soon". A tap on the portrait, or on START (also dimmed), shakes the portrait, badge and START (left 7, right 6, left 4, right 3, back, over 0.4 s: the Trip Sheet shake) with a rattle sound and a "Coming soon" pop. `GameScene.startRound` also refuses a locked theme. To lock a character again, add `locked: true` to its theme file; to unlock one, delete that line.
- **Help guide (?):** a question-mark button at the top of the home screen (left of the trophy) opens `HelpScreen` (`src/view/helpScreen.js`): four pages (How to play, Watch out, Streaks!, Points) turned with a sideways swipe (there are no arrow buttons), with dots, pictures from the current world, a gentle bob, staggered slide-in and glowing streak tiles. The numbers (balls to win, lives, streak steps, points) are read from `CONFIG`, so the guide follows any tuning. BACK returns to the home screen. Page dots (here and on the character select) are drawn pictures of a dot and a ring made at 128 px and shrunk (`GB.ui.dots`, textures `ui/dot-solid` and `ui/dot-ring`), not the dot text characters, which came from different fonts on iPhone and Android and showed at different sizes. On the Streaks page the two ball pictures burn with the same flickering flame as in the game (`HelpScreen.flames`, colours from `CONFIG.streak.fire`). Title, content and dots sit a little high (`TITLE_Y`, `TOP`, `FOOT_Y`, `DOTS_Y` at the top of the file) so the dots have even room above the BACK button. With Motion effects off the pages just appear.

## Swings, streaks and saves (0.10.0, Dec 16, 2026)

Level 1 is now **version 4**: these change how a round plays out, so older replays no longer match.

- **Giddy is the character shown on load** (`src/main.js`); the select screen still swipes through Buster, Rex and Giddy.
- **Gold coin (CADG) is worth 500** (was 100); silver (GIDDY) stays 50. In the score area a gold coin shows a gold **+500** that grows like a "Pow!" and settles; a silver coin shows a plain silver **+50** that does not grow. Points are added to the total as before (`ScoreFx.points`).
- **Chest swing:** when a chest opens, a heart floats up and fades, while a glowing bouncy ball (EXPB) swells to normal size and is sucked into the Balls target number with a fade of glow and a puff of magic sparkles (`LifeFx.gain`, `Effects.sparkle`), with a "1-up" jingle (`Sound.lifeUp`), and the round moves in the player's favour: `CONFIG.rules.chestSwing` = `{ toWin: 1, lives: 1 }`, so 30 to win becomes 29 and 15 lives becomes 16. A chest that gives **coins** helps twice as much (`CONFIG.rules.coinChestSwing` = `{ toWin: 2, lives: 2 }`: 28 and 12). A Bahbreh touch costs one step and a Bahteh touch two. Opening many chests keeps helping.
- **Sheep chests:** when a ball opens a chest with a sheep in it, the ball is bounced up off the lid (so it is not dropped onto the sheep; event `ball_saved` with `by: 'chest'`), the chest shakes for `CONFIG.chest.sheepRevealDelay` (0.9 s; the sheep is trying to get out) with rattling sounds, then bursts open in a cartoon puff of smoke (`Effects.shake`, `Effects.smoke`) and the sheep appears. A chest with a sheep gives no chest bonus.
- **Bahbreh swing:** the first touch on a regular (small) Bahbreh, after a chest has released it, costs the player: `CONFIG.rules.bahbrehSwing` = `{ toWin: 1, lives: 1 }` means one more ball to win and one life fewer. This happens **once per spawned sheep** (`World.hitBahbreh`, event `bahbreh_hit`); later touches just bounce. The view shows a skull (not a heart, so it cannot be mistaken for an extra life) that squeezes in, swells and splits from the bottom along a Z-shaped crack, the halves swinging open, falling and fading (`LifeFx.loss`), with a cracking sound (`Sound.lifeLoss`). The icons are drawn in code into small canvas textures (`LifeFx.ensureIcons`). A sheep can never end a round by itself: lives never drop to the ones already used, and the target never drops to what is already caught (`World.shiftRules`). The live numbers are `world.ballsToWin` and `world.maxLost`; the HUD, the difficulty curve, the gold-coin assist and the round summary all use them instead of `CONFIG.rules`.
- **Chest spots and the backup spot (level1 version 7):** a chest that burst open comes back after 10 s at its own spot. If that time is up and the spot is blocked (a walking Bahbreh of any kind is on that platform, so never two on one platform, or another chest is there), it appears on the first free **backup spot** (`level.spareChests`; level1 has one on the lower-left shelf) instead. If every spot is taken it waits. It still tries its own spot first next time (`Chest.home`). The `chest_respawned` event carries `spare: true/false`.
- **Sheep categories:** every sheep kind has a `category` in `CONFIG.sheep.kinds`. **Walkers** (Bahbreh, Armoured Bahbreh; `src/sim/sheep.js`) walk and jump on their platform. **Hoppers** (the **Bahteh**; `src/sim/bahteh.js`, which extends the walker body so balls bounce off it the same way) float a little above their platform and glide along it, then at random moments stop and **sway and crouch** (event `sheep_shaking`, with the chest's rattle sound) and **hop** (event `sheep_hopped`): in an arc to another platform that no other sheep is on (60% of the time, `platformHop`; it lands clear of a closed chest, and `hopToChestPlatforms: false` keeps it off chest platforms altogether), otherwise straight up and down by `upDownPx` (never into the sky zone). It has no wings. Tuning is all in its config line (`walk`, `hover`, `bob`, `glideMs`, `shakeMs`, `hopSpeed`, `platformHop`, `upDownPx`). The backup chest spot releases a Bahteh (`releases: 'bahteh'` on the spot); a Bahteh is never drawn from the random mix (`weight: 0`). The first touch costs once, like a Bahbreh. It uses the Bahbreh picture, with a soft blue glow behind it (`kind.glow`), until it has art of its own. Before a hop it sways smoothly side to side while crouching a little, as if about to spring (`WorldView.windUp`); chests keep their own sharper rattle. While it is on (or hopping to) a platform, no chest respawns there.
- **Bars and spikes are brushed metal:** light steel with a bright top edge and rivets (bars), and a steel star with a glowing red hub (spikes), drawn in code from `CONFIG.art.metal` so they stand out on every dark world. Supply `images.bar` / `images.spike` in a theme to use your own art instead.
- **Card rarity flare:** how a card shows when collected depends on its rarity (`CONFIG.card.rarity`; drawn by `Effects.cardReveal`, with `Sound.cardFlare`). Common: a quiet white COMMON tag. Uncommon: a bigger card (1.2x), pearl-blue UNCOMMON tag, a pearl-blue aura behind it and a sparkle burst, plus a two-note shimmer. Rare: the biggest card (1.55x), a gold pop-in RARE tag, a pulsing rainbow aura, a large sparkle burst, a rain of confetti, a rising fanfare, and it stays longest. The card book colours each rarity label the same way and shows a big tag over the large card.
- **Card rarity:** every card kind has a `rarity` in `CONFIG.card.kinds`: Bahbreh **Common**, Armoured Bahbreh **Uncommon**, King Laine **Rare**. It shows in the card book (grid and detail) and on the reveal when a card is collected. It goes with the drop weight (5 : 2 : 1 of the cards a chest drops). Points are power plus defense: 825, 1,650 and 2,000.
- **Balance (level1 version 8):** the gold-coin catch-up is kept (`CONFIG.coin.mix.assist`, so a player who is behind sees more gold) but capped: `goldMax` is now 25% (was 40%). Cards drop half as often (chest outcome weight 0.5 instead of 1, about 1 chest in 17). Chest swing is one step, two for a chest that gives coins (rounds were too easy to win at two for every chest). All three are single numbers in `src/config.js` to retune.
- **HUD:** the Balls and Lost counters are spread along the top, the timer is top right, and points sit underneath on the left. The number after the slash in each counter (balls to win, lives allowed) is bigger, green when the round has moved in the player's favour and red when against, and a "-1" / "+1" pops to the right of it (`ScoreFx.deltas`) together with the heart or skull effect. The counters glide smoothly through colours as the round goes (`CONFIG.hud`, blended by `GB.Color.ramp`): Lost goes green, amber at 40% of the lives used, red at 70%; Balls goes from the normal colour, amber at 40% of the target, green at 80%. The left-hand number flashes and pops when it goes up: green for a ball caught, red for a life lost (`ScoreFx.flash`). A target number shows how far the round has been swung from its start value: tinted green for each step in the player's favour, red against, full colour at `hud.swingSteps` (3) steps, and back to the normal colour when the swing is undone (so 29 turns normal again if a sheep puts it back to 30).
- **Armoured Bahbreh save:** a touch used to always pop the ball. Now `CONFIG.sheep.saveChance` (35%) of touches fling the ball high (`saveLaunch` 420 px/s) and it is safe from the sheep for `saveSeconds` (0.5 s), shown as a blue "Saved!". The roll uses the round's seeded random numbers, so replays still agree.
- **Streak (counted by the rules, level1 version 14):** catching balls close together (gap at most `CONFIG.streak.gapSeconds`, 1 s) counts a streak (`src/sim/streak.js`, owned by the World so replays agree). From `CONFIG.streak.min` (8) in a row a "STREAK xN" banner shows with "2x POINTS" under it, bigger with every ball (`ScoreFx.streak`). **The multiple climbs with the run** (`CONFIG.streak.tiers`): 2x from the 8th catch, 3x from the 12th, 4x from the 16th, 5x from the 20th, applied to each ball's 10 points (balls only; coins and cards are not multiplied). A pause longer than the gap ends it. A 14-run pays 4 balls at 2x and 3 at 3x: +40 +60 = 100 extra instead of the old flat 70. The World keeps `bestStreak` and `ballsByMultiplier` (balls caught per multiple); the results screen has a STREAK section: "Best: N in a row" and one line per multiple ("2x streak balls × 4 = 80"; the multiple is cyan like the in-game "2x POINTS" and grows a little with each step, the words and points are the streak's yellow, and the quantity is plain white), so each point can be traced. The ball rows under COINS list only the balls caught at 1x.
- **Card viewer (`src/view/cardViewer.js`, opened by a tap on an owned card in the collection):** the card's back waits (with its light show) under a finger hint and a 5 second countdown (`COUNTDOWN`); a swipe either way, a tap or the end of the countdown turns it over. The small face shows its name and points with a two-finger spread hint. Spread two fingers (live: the card follows the fingers, then settles; the mouse wheel or a double tap also work) and it grows smoothly to fill the screen with nothing drawn over it; pinch back in to shrink it. In full screen a swipe left or right turns the card over (face / back), and a swipe up flies it off the top of the screen back to the collection. The hint finger is the same hand as Trip Sheet's hints (`src/view/hand.js`, one SVG path drawn to a canvas texture, with spreading tap rings). Two-finger gestures need `input.activePointers: 3` in the Phaser config (`src/host.js`). The full-size back is `assets/cards/back_full.png` (750 x 1050).
- **Card viewer extras (all in `cardViewer.js` / `cardBack.js`):** while the viewer is open the collection screen behind it is blurred (Phaser `postFX` blur on the collection layer, eased in over 0.38 s, a little stronger at full screen, plus a dark shade; the same recipe as Trip Sheet's `.kcc-bd` backdrop: 0.45 black and a 2 px blur). A fast flick (at least 90 px and faster than 1.4 px per ms, Trip Sheet's profile-picture rule) spins the card like a coin: five turns slowing down (cubic-bezier .12 .62 .32 1 over 1.7 s), face and back alternating each half turn and darker when edge-on, and it always lands with the face (the character) showing, with a sparkle burst. A slower swipe is a plain turn. Whenever the back is showing it glistens (`GB.CardBack.glisten`): Trip Sheet's profile-tile sheen, a soft gold band (rgb 255,240,190, a 115 degree slant) gliding corner to corner over 4.4 s and resting a third of each cycle, with the hexagons flaring under it and a few small sparkles. With Motion effects off there is no blur, spin or glisten.
- **Names, so the game can live inside another app (Trip Sheet, Kinnected) without clashes:** the game's internal namespace is the global `GBlinko` (it used to be the short `GB`, which a host page could easily own already); the one public global is `GiddysBlinko`. It adds no CSS classes, ids or styles to the host page (it draws on a canvas inside the element you give `mount`), its textures live in its own Phaser instance (keys such as `cardback/...` and `ui/hand` cannot meet the host's), and its DOM event is `giddys-blinko`. New code should follow the same rule: put it on `GBlinko`, and if it ever needs DOM, prefix every class and id with `gbk-`.
- **Card back (`src/view/cardBack.js`):** the back is three supplied layers in `assets/cards/`: `back_base.png` (dark card, gold edge), `back_holo.png` (hexagon field) and `back_logo.png` (the Giddy's logo); `back.png` is the finished look used for the card book and the small pictures. Before a card turns over, `GB.CardBack.attach(scene, image).play({mode})` draws a light show onto a per-card canvas: **build** (corner reveal, `CONFIG.card.backShowMs`) starts dark, a prism-coloured sheen sweeps corner to corner lighting the hexagons, the logo fades in behind it with its own glint, and sparkles ride the sheen; **glint** (end screen, while the first card grows) sweeps the sheen across the finished back. Gold sparkles burst as it turns (`turn()`), and `release()` throws the canvas away. If the art or canvas is missing it does nothing and the plain back shows. To change the look, replace the three PNGs (same size, transparent where empty).
- **Icons (tab, shortcut, installed app):** the Giddy's Blinko circle logo, copied from the original game's `TemplateData` (`assets/icons/favicon.ico`, `apple-touch-icon.png` 180 x 180; `favicon-32.png`, `icon-192.png` and `icon-512.png` are resized from its 1280 x 1280 original). `index.html` links them and `manifest.webmanifest` names the app "Giddy's Blinko" with the 192 and 512 icons, so Add to Home Screen / a shortcut no longer falls back to the OFiDCrypt icon in the site root. Replace the files (same names and sizes) to change the logo.
- **Two placement rules on the home screen (`MenuOverlay.fit` / `centre`, `GB.View`):** a browser tab (no notch or home indicator) and a full-screen or installed app (notch or home indicator reported) place the same menu differently, because only the installed app has the whole tall screen. In a browser tab the logo is lowered, never raised, about half way to the middle of the strip between the top bar and the sky line as it sits on the MED Tap area setting (`CONFIG.menu.logoZone` = 140; the player's own Tap area choice never moves the logo) (on a short window it used to ride high; the full distance looked a touch low). In a full-screen or installed app the BEST TIME / RECORD / BEST SCORE block is raised, never lowered, to the middle of the space between the CARDS button and the hint line ("Swipe to choose a character"). The other mode is unchanged in each case.
- **Cards onto the pile (end screen):** when you tap (or the countdown ends) on the card screen, each card in turn pulses towards the camera in a burst of sparkles, then pushes off with acceleration, shrinking in perspective, onto a small pile of card backs in the empty space at the lower right under the results panel (`CONFIG.showcase.pile`: `scale`, `pulseMs`, `pushMs`, `stagger`, `exitMs`; `CardShowcase.finish`, `sendToPile`, `pilePos`). The results come back with the pile still there and their own animations carry on. When the results go back to the menu the pile pushes off to the right (`pileExit`, called from `GameScene.fadeToMenu`). With Motion effects off the cards just fade onto the pile. The pile is removed by `cancel()` (leaving the end screen).
- **Card points slam:** when the collected card flips, its points slam down from the top of the screen onto the spot under its name, in the rarity's colour (`pts` in `CONFIG.card.rarity`: common white, uncommon blueish platinum pearl, rare gold (all read from the rarity table, `docs/Rarities.md`); the name uses the same colour), then glide over to the score as a coloured "+points" (`GB.Effects.pointsSlam`, `ScoreFx.points({color,size})`). The rarer the card the bigger the number, the higher it starts and the harder the screen shakes as it lands (`slam: { size, from, shake, dropMs }`; common does not shake). The landing thump is `Sound.slam(true, weight)`.
- **Card reveal (collected in a round):** the card hangs below the timer, its top edge `CONFIG.card.reveal.top` (56) under the top of the score bar whatever its size, so it never covers the clock; a card the player did not own before wears a gold NEW! badge. Sound: the small reveal during a round plays just the flip shimmer (`Sound.card`, a little louder than before). The fanfare, `Sound.cardFlare(rarity, isNew)`, is saved for the end-of-game card screen (`CardShowcase.reveal`) and is a wooden xylophone (`Sound.xylo`: a ringing bar with overtones at 3x and 6x and a mallet click): common = a three-note run, uncommon = a seven-note run and a two-note finish, rare = an eleven-note run, a four-note chord, a warm swell and a long glitter. A new card also gets applause (`Sound.applause`) after the run, longer for a rarer card (on its first reveal there only). Whether a card is new is worked out in `GameScene.onWorldEvent` before it is saved and kept off `evt.data`, so the event a host receives is unchanged.
- **Spikes start at a random spot (level1 version 15):** a spike with `randomStart: true` in the level starts every round somewhere along its path (any x between the edge margins, heading either way, drawn from the round's seeded random numbers, so a replay agrees) and then moves in the same back-and-forth pattern as before. Both level1 spikes use it. Spikes without it keep their fixed start.
- **Card screen line pace:** the lines that rise and drop away before the first card grows move quicker in a short panel (`CardShowcase.pace`: normal at a panel height of `CONFIG.showcase.paceTall` 390 and above, up to 2.5 times as fast at `paceShort` 200 and below) so the growing card never runs into them.
- **Streak sound:** `Sound.streakStart(level)` (`src/view/sound.js`), made in code like the other effects: a whoosh as the flame catches, a campfire crackle of tiny random ticks, a low roar and a bright two-note chime. It plays at the start of a streak (level 0, 2x) and again at each new multiple (levels 1 to 3 for 3x, 4x, 5x: lower, longer, more crackle). It follows the Sound effects switch and the volume. The start of a streak also kicks off with a happy screen shake, a wobble of the text and a gold ring with sparks (`ScoreFx.streakStart`, `CONFIG.streak.banner.startShake*`).
- **Streak fire:** while a streak runs, every ball on screen gets a flickering fiery aura (a wide halo, hotter colour at each multiple, and a yellow core) that fades in as the streak starts and fades out when it ends (`WorldView.stepFire` / `fireGlow`, tuned in `CONFIG.streak.fire`).
- **Final counters:** the round can end on the very step that changes a counter, before the HUD was redrawn, so it used to freeze one short (14/15). `finishRound` now redraws once more with `end` = 'won' or 'lost' (`Hud.update({ end })`): the full 15/15 (loss) shows both numbers red, the full 30/30 (win) both green.
- **Lost-ball effect:** a ball popped by a spike or the Armoured Bahbreh flashes red and swells, a soft red glow blooms where it was, a red ring shoots out from the ball's edge and shards fly outward from its rim (`Effects.pop`, tuned in `CONFIG.pop`). The first pop of a run also gives a soft 100 ms screen shake; a pop shakes when the previous pop was at least `shakeQuietMs` (1.8 s) ago, and in a long fast chain there is still one shake every `shakeEveryMs` (3 s) at most, so a string of pops stays calm. With Motion effects off only the red flash and glow remain.
- **Ball chime ladder:** quick catches climb a happy ladder and roll over to the bottom after two octaves, instead of staying on the top note; a pause of `Sound.BALL_GAP` (0.7 s) starts again low.
- **Portrait only and rotation fix:** see the previous section.

## Screen shapes (View, Dec 16, 2026)

The picture adapts to any screen without stretching anything. The playfield is always 360 x 640 and stays anchored to the bottom. On a taller phone the picture grows taller instead, and the extra room is added at the top.

- `src/core/view.js` (`GB.View`) works out the extra height (`extra`, capped by `CONFIG.view.maxExtra`, 260). Wide screens get 0 and keep side bars.
- The backdrop repeats a mirrored copy of the picture above the playfield, so there is no empty band.
- The sky tap area reaches up into that extra room. Balls can be dropped higher there, but the rules and the replay limit are the same on every device (`world.drop` uses `view.maxExtra`).
- Full-screen shades use `GB.ui.coverRect`. Menu, card book and settings are lifted to the middle with `View.shift()`.
- The old iPhone safe-area padding on the page was the cause of the gap at the top (and the offset splash). It is removed. The page and `#game` now fill the whole screen.
- The score bar (`Hud.place()`) starts at `View.top()`, just under the phone's notch (`View.inset`, measured from the browser's safe-area value in host.js). Balls, Lost and the timer each get a fixed slot sized for their widest value, with equal gaps between them, so nothing overlaps on any screen. The "Tap the sky" message fades out over 0.4 s.
- Personal best: the timer glows gold, softly and slowly, in the last 10 s before the best winning time (`CONFIG.hud.bestGlow`, `Hud.setBest/startGlow/stopGlow`). A new best slides "New Best Time!" in from the right edge, right-aligned under the clock (`ScoreFx.newBest`, `CONFIG.hud.bestNotice`).
- The "2x POINTS" line is its own text centred under the streak in a cool colour (`CONFIG.hud.streakBonus`), so only the streak grows. In the card reveal the name hangs from the rarity tag with equal 3-unit gaps (card to tag, tag to name) and the whole thing is kept 8 units inside the screen edge.
- Card showcase (`view/cardShowcase.js`, `CONFIG.showcase`): when cards were collected the results hold 3 s with the cards shown small under the balls and coins (a tap skips the wait), then a glowing line drags up and hides the balls and coins while the first card grows and flips; each different card zooms in and slams down (shake, ring, its rarity label and flare). Swipe left or right to browse, tap to go back to the results. The "Back to menu" countdown waits while the cards are shown. The CARDS section of the results is `{ heading, headingValue, thumbs }` (Banner draws the small cards and lists them in `banner.thumbs`).\n- The intro (`Splash`) now waits for the game behind it (`bridge.whenReady`, resolved at the end of `GameScene.create`) before it fades out, with a small pulsing LOADING if the phone is slow. That was the cause of the plain purple screen that sometimes showed after the intro: the pictures were still loading. It gives up waiting after 20 s.
- The home screen shows BEST TIME, RECORD and BEST SCORE in three columns: a small label over a bigger gold number with a slow glow (`CONFIG.menu`). Best score = the highest points of any round on this device (`HostBridge.bestScore()`). RECORD is wins-losses ("12–8"); the win percentage joins the label ("RECORD · 60%") after `CONFIG.menu.recordMinRounds` (5) finished rounds, so one early loss does not read 0%. It is counted separately from the last-50 results (`storage.getRecord()` / `storage.addRecord({ won, bestStreak })`, key `gb_record`, per account), so it never forgets old rounds; a host that keeps its own storage can supply those two methods to hold the record on a server, otherwise this device's own record is used. Each finished round's stored result now also carries `bestStreak`. In a round the points glow gold from 85% of the best score, and a new best score slides "New Best Score!" in on the points line, right after the points. If both are earned they play one after the other (time first), each sliding in, holding and sliding out.
- Card showcase extras: a card the player did not have before this round slams "NEW CARD!" in from the camera above it (for the first card, while the back is still showing, before the flip). The card screen has its own 10 s "Continuing in" countdown (`CONFIG.showcase.autoContinueSeconds`); swiping restarts it.
- Settings: one Sound effects switch (it also sets `menuSounds` and `sheepSounds`), and "End game animation" (was "Animated game over").
- Level 1 is now version 13 because the drop limit changed.

## Where the effects live (code pass, 0.10.0)

Animations are grouped by what they are about, so each has one obvious home:

| What | File | Entry points |
| --- | --- | --- |
| General one-shots (glow, absorb into the hand, pop, squash, shake, smoke, card flip, confetti, floating text) | `src/view/effects.js` | `Effects.*` |
| Score animations on the HUD: points pop (its size and pop follow the value, `CONFIG.hud.pointsPop`), +1/-1 beside the counters, streak banner | `src/view/scoreFx.js` | `hud.fx.points()`, `.deltas()`, `.streak()` |
| Life animations: heart and glowing ball (gain), skull cracks apart (loss), icons drawn in code | `src/view/lifeFx.js` | `LifeFx.gain()`, `LifeFx.loss()` |
| Streak counting and bonus (no drawing) | `src/sim/streak.js` | `StreakTracker`, used by `World.catchBall` |
| Sounds (all made in code) | `src/view/sound.js` | `scene.sfx.*` |
| Which event triggers which effect and sound | `src/view/worldView.js` | `onBallEvent`, `onCollectEvent`, `onChestEvent`, `onSheepEvent`, `onLifeEvent`, via the `EVENT_HANDLERS` table |
| Colours of the score counters and +1/-1 | `src/config.js` | `CONFIG.hud` |

The simulation (`src/sim/`) never touches any of these: it only emits events. To add an effect, handle its event in the matching `on...Event` group (or add a group and a line in `EVENT_HANDLERS`), and put the drawing in the file for its category.

## Show side tabs

- Settings > "Show side tabs" cycles OFF / LEFT / RIGHT / BOTH (`settings.showTabs` 0 to 3, default 0 = off). A tab that is not shown is neither drawn nor touchable while its drawer is closed (`Drawers.tabHidden`); a drawer that is open keeps its tab, and the buttons at the top of the home screen still open every drawer.

## Tap area (sky) on tall screens
- The tap-to-drop area is its normal 160 units plus at most 40 of a tall screen's extra height (`CONFIG.view.sky.autoExtra`), so a full-screen phone is not mostly sky. A normal or browser-sized screen is unchanged.
- The player can drag the handle on the line while playing, or pick AUTO / SMALL / MED / LARGE in Settings ("Tap area"). The height is saved on the device (`settings.skyZone`, 0 = automatic). The shortest allowed is `CONFIG.view.sky.min`.
- It only changes where taps are accepted (the view), never the simulation, so replays and scores are unaffected.
- Things that animate in the sky (the streak text, "+points", the card preview, the hint) are placed relative to the top of the score bar (`GB.View.top()` / `hud.dy`), not at a fixed height.

## Buster's animation, unlocking, and card viewer updates

- **Buster's animated hero:** `assets/themes/buster/hero_sheet.png` (256-pixel frames, 8 per row, 77 frames) is cut from the supplied video with the white background removed, one shared scale and a fixed feet line, so he stands about 1.6 times Giddy's height (1.35 times his first size, so his head clears the spinning bars) (`animations.hero` in `src/themes/buster.js`: displaySize 99, yOffset -20, `hand` at the raised glove). Clips: idle (breathing, played forward then back), move (side-on walk, five frames cross-faded at the seam so it loops), reach (glove goes up and holds), turnOut/turnIn (the same turn played in each direction). His still `hero.png` stays as the fallback. The glove he catches is the plain purple one (`assets/themes/buster/glove.png`).
- **Unlocking a "coming soon" character:** the game itself earns and spends nothing, so unlocking is the host's call. Pass `unlocked: ['buster']` to `mount`, or add `?unlock=buster` (or `?unlock=all`) to the address to test. This works on any theme that has `locked: true` (Buster and Rex are open for now).
- **Card viewer:** tapping a tile dips it like a pressed button and the card grows out of it to the middle of the screen; swiping up or down sends the card off the screen (small or full screen); a flick has to be harder (170 px, 2.6 px/ms) to make the coin spin; the back's light show now melts into the glisten instead of switching, and the glisten also runs on the back at full screen.
- **Card viewer, second round:** the back's light show now starts while the card is still turning and growing out of its tile, so it no longer jumps from lit to dark when it lands (that jump was the visible "mask" transition); the sheen runs along the other diagonal to match the card art; a lone card lifts out of the pile (its tile is hidden until it returns) while a stack stays; on the small card a swipe up, swipe down or tap puts the card back on its tile and turns it face up, while full screen still flies it off the top or bottom; the spin looks at the speed of the last ~100 ms of the flick as well as the average (phones report touches at different rates) and needs a little less for a swipe to the left.
- **Card back logo:** the logo no longer goes white during the light show (its glint was adding the whole logo on top of itself; now only the glint is added).
- **Logo steady under the glisten:** the glisten band no longer washes the GIDDY letters out to white as it crosses them (the logo is laid back over the band at 80%, so it keeps its cream and only gleams a little). The sheen direction is the same as in the earlier build (top right to bottom left).
- **Sheen angle and edge:** the sheen's lines run bottom right to top left like the strips on the art, turned 8 degrees clockwise from the card's corner-to-corner diagonal, and it travels from the bottom up. It stays inside the thin gold edge, so the rim and the dark lip outside it always show the plain card.
- **Opening turn made visible:** the backdrop blur now starts once the card has turned over (it was blurring the screen during the turn and glazing it over), the card lifts a little as it turns, and with a stack the pile underneath dims during the turn so the turn reads against it.
- **Sheen tweaks:** the sheen's lines are turned 18 degrees clockwise from the card's corner-to-corner diagonal, and the glint that slid left to right across the logo during the light show is gone.
- **Opening turn, smoother:** the card turns and grows out showing the finished (lit) back, with nothing flashing over it; the light show was starting from dark during the turn, which made the turn look like a blank dark card with a bright flash. A sheen passes over the back once it has landed, then the glisten carries on. The turn eases in and out.

### Card viewer: later touch-ups
- The sheen that passes over the card as it lands no longer blanks the card (the "hexagons doubled" step inside the sheen was removed).
- The screen behind a card is now only dimmed (no blur or defocus), so nothing behind it is distorted. The card edge (lip and gold rim) stays on through the zoom.
- Five quiet seconds with the face showing: a small card goes back to its place; a full-screen card sweeps off the top. Any touch restarts the five seconds.
- The temporary `?testcards` test aid has been removed.
- **Per-character records:** tapping an open character's portrait still pulses START, and now also swaps the three numbers at the bottom (best time, win-loss record, best score) to THAT character's own, in the character's `menuButton` colour instead of gold, for `CONFIG.menu.charStatsMs` (4.5 s), then back to the all-time ones (at once if you swipe to another character). They are kept in their own storage key (`gb_chars`: `{ [themeId]: { wins, losses, bestScore, bestTime } }`, the fastest time counts wins only), apart from the last-50 results, via `getChar(themeId)` / `addCharRound({ themeId, won, points, elapsed })` on the storage (a host can supply both; otherwise this device's own are used, synced like the other saves under `chars`). The round events already carry `themeId`, so a host or Trip Sheet can also rebuild them server side.
- **Card flip in the round:** the card that turns over in the top right when a card is collected plays the same `flip` sound as the collection (`sfx.flip(true)`: a game sound, so the menu-sounds switch does not silence it; the main sound switch does).
- **Slam back onto the pile:** a card that flew off a full-screen view (a swipe up or down, or the 5 s idle) comes back to its place in the collection as a slam: a big copy rushes in from the camera and lands flat with a thud (`sfx.slam`), a small shake and sparkles, and the tile gives one bounce (`CardViewer.slamBack`).
- **Holographic panel light pass:** each small card in the collection gets its own very faint light pass over its holographic panel (`src/view/holoStrip.js`): a pink, blue and green band travels at about 60 degrees from the top left corner down towards the bottom right (every pass starts at the panel's left edge), the flecks under it flare softly and a few tiny stars twinkle on its front (4.4 s cycle, each card on its own beat). The same pass also runs on the card in the viewer once it is turned face up, and on the full screen card. Where the panel sits on the 750 x 1050 art is `holoY` on each card kind in `CONFIG.card.kinds`.
- Tapping an unlocked character's portrait now plays a short two-note "yes" (`sfx.affirm`) as the START button pulses.
- The screen behind a card is now only dimmed (no blur or defocus), so nothing behind it is distorted. The card edge (lip and gold rim) stays on through the zoom.
- The full-screen glare now starts straight away (within about a quarter of a second) instead of resting first. Dead blur code and unused helpers were removed.

### Rex's animation
Rex and his wooden turntable are one animated picture (`assets/themes/rex/hero_sheet.webp`, 94 cells of 224 x 368 (12 per row, 2688 x 2944), cut from the turntable videos). The turntable turns one way while Rex walks side-on on it holding his bulb (the walk loops, flipped for the other direction like Giddy and Buster), and he faces the camera with the bulb lifted when a bulb is falling.  He turns through the front at each end. His total height sits between Giddy's and Buster's. 

## Card back collections

Finished card backs live in `assets/cards/collections/` (750 x 1050 PNG, list in `collections.json`).

- **Giddy's Blinko Classic collection**: Blinko Original, Royal violet, Lagoon, Sunset, Emerald, Candy, Rose gold, Aurora, Solar. The logo is lower contrast on Rose gold.
- **Partner collection 1: Trip Sheet**: Original gold, Bronze, Ocean, Emerald, Rose, Violet, Ember, Graphite (the colour families of Trip Sheet's Theme store; Bronze, added Dec 21 2026, is the engine's `trip-sheet/bronze`, where Trip Sheet's old Gold now leads). Original gold uses a dark logo. Bronze is Original gold's layers recoloured deeper and darker (hue 29, lightness x0.72, saturation x0.66 in HSL) with the cream logo the darker backs share. Ember's back was made deeper and darker the same day (hue 28 to 18, lightness x0.72) so it no longer looks like Classic Solar; its id and menu colours are unchanged.

They are not wired into the game yet; the game still uses `assets/cards/back.png`. The source layers are 428 x 600, so the 750 x 1050 files are scaled up and no sharper than the layers.

### Theme store (easel button)

The easel button in the home screen's top bar (right of the ?) opens the theme store (`src/view/themeStoreScreen.js`): three tabs, **CLASSIC**, **PARTNER** (the Liquidity UI Partner Palette, Trip Sheet's colours) and **BLINKO** (menu looks: Blinko Legacy, id `blinko/legacy`, always available for now; in use by default, tap it to go back to the core Gold look, tap again to return), each a grid of card back preview tiles taken from `CONFIG.themeStore` (`src/config.js`, small previews in `assets/cards/collections/thumbs/`). Blinko Original is always open and shows "IN USE". Every other tile has a padlock until the host unlocks it: a tap lifts the tile toward the player, grows it and shakes it with the "not yet" rattle (with Motion effects off, just the sound). What the player owns comes from the host (`unlockedThemes`, `cardBackTheme`, `game.setThemes()`, or an iframe `themes` message) and the game reports `theme-selected` and `unlock-theme` through `onAction`; see INTEGRATION.md section 6 and `docs/Theme-unlocks-handoff.md`. When the host unlocks a tile the player asked for, it goes straight into use and the unlock plays on it: the padlock pops, the tile comes forward and slams back with a shake and sparks (`src/view/unlockFx.js`, the one unlock every collectable uses: characters play it on their picture too). Choosing a theme only records the choice for now: the card pictures do not repaint yet.

Rex's sheet is a WebP (quality 92, alpha kept lossless) so it is about 2.3 MB instead of 10.3 MB with no visible loss at the game-over zoom. The sheets were also cleaned of leftover white background (slivers between his arm and body, gaps between the legs; Buster's gap between the legs) and of the whitish rim around the fur; eye whites, glasses glints, Buster's shirt and sneakers and the gold cuffs are untouched. Phaser loads WebP like PNG on every current phone browser.

### Cards: not found yet, and the CARDS badge

- **Not found yet:** tapping a dark, not-yet-collected card in the Card collection plays the same "not yet" rattle and side-to-side shake as a locked character, and its "Not found yet" words lift a little and drop back (`CardBook.rejectCard`). With Motion effects off only the sound plays.
- **CARDS badge:** when the player returns to the home screen after a round that collected cards, the CARDS button pulses with a shimmer sound and a badge pops on its corner: `+N` (N = cards collected in that game) and a pink `NEW!` in front when at least one was a card they did not own before (`MenuOverlay.flashCards`, fed by `scene.cardGain`). The badge stays until they leave the home screen.
- The Theme store's "Coming soon" words also lift straight up and drop back when a locked tile is tapped; they sit halfway between the last row of tiles and BACK, and the tiles start as far below the caption as the caption is below the tabs.
- **CARDS is a slide button** (`GB.SlideButton` in `src/view/ui.js`): a round knob with the card icon sits at the left end of the gold track. Since build 51 a tap anywhere on the button opens the card collection: the knob runs to the end by itself (0.26 s), rolling and pushing the words as a drag does, then the latch clicks and the door opens as before. Dragging the knob to the right end (past four fifths) still works; let go early and it springs back. The card icon rolls like a wheel as the knob travels (turning exactly as far as it moves) and the words slide away under the knob. The words are clipped by the button's own gold edge, so they slide under the rim. A touch on the knob dips it slightly with a faint tick. A touch that slides along the button is not a tap and opens nothing. A swipe that starts anywhere on the CARDS button never changes the character (`MenuOverlay.swipeStart` ignores it).  A soft diagonal light pass crosses the knob every 3.4 s (needs a canvas; off with Motion effects). The knob returns to the start each time the home screen shows.
- **Card back themes are live.** Choosing a theme in the Theme store (or the host calling `game.setThemes({ selected })`) repaints every card back: the falling cards, the collection, the viewer and the end screen. Each theme has three recoloured layers (`assets/cards/collections/layers/<collection>-<id>-base|holo|logo.webp`, 428 x 600, made with the same recipe as the HD backs), its HD back (`collections/<collection>/<collection>-<id>.png`) and its 214 x 300 tile (the store picture). Only the chosen theme is kept in memory; the choice is loaded at start-up or on demand (`GB.CardBack.change`). Blinko Original uses the original art.
- **Opening the collection:** a latch click sounds when the knob reaches the end (`sfx.latch`), a picture of the whole home screen (scenery included) becomes a door that squeezes towards its left hinge and uncovers the collection, which waits still underneath; closing the collection swings the same door shut again, the exact reverse (`MenuOverlay.captureDoor / swingOpen / swingShut`). The picture never changes while it swings. The door's thickness is a thin lip in the theme's `colors.ground` (deep purple for Giddy), faded out when the door is shut. **Sky handle:** the handle on the line between the sky and play areas is a thin, quiet purple strip (`view.sky.gripColor`) that slides in from the right edge when a round starts and slides back out when it ends.
- **Rainbow under the finger:** while one finger is on the large card back in the card viewer (small or full screen), a rainbow slides over the hexagons with it and the ones near it light up; it drifts back when the finger lifts (`CardViewer.followLight()` calls `follow(x, y)` on `GB.CardBack.glisten`; tune it with `FOLLOW` in `cardBack.js`). The colours come from the chosen card back theme, so a violet back stays violet. Swipes, taps, flicks and the turn are unchanged. If the 5 second countdown ends while a finger is down, the card turns over when the finger lifts. Untouched, the glisten draws exactly what it did before. With Motion effects off there is no rainbow.
- **Card tilt (`src/view/cardTilt.js`):** in the card viewer the card leans in 3D under one finger, on both sides, small and full screen. The back gets the rainbow, the face a soft shine and colours on its holographic panel. The card stays the same picture: only how it is drawn changes, and when it is flat Phaser draws it as before. It is all done by the graphics chip (a grid of small pieces and one small shader, `GBFoil`); the canvas version of the rainbow in `cardBack.js` is now only the fallback without WebGL. Tune it with `TILT` (`cardTilt.js`) and `FOLLOW` (`cardBack.js`). A finger down longer than `PLAY_MS` (0.9 s) is playing, not swiping: lifting it lets the card settle instead of turning or closing it.
- **CARDS knob stays locked:** after the click the knob stays at the right end while the door opens, is still there as it closes, and slides back once it is shut (`SlideButton.lock()` / `unlock()`).
- **Menu screens** now open in side drawers (see "Drawers" at the end). A theme store tab or a help page still glides its pieces in from its own side (`OverlayScreen.sweep()`).
- **One 3D flip for every card:** a card turns over in perspective, in one movement, in three places: the corner reveal during play (`Effects.cardReveal`, 320 ms), the first card of the end-of-game showcase (`CardShowcase.flip`, 580 ms) and a turn in the card viewer (`CardViewer.flip`, 360 ms, following the swipe's direction). All three call `GB.CardTilt` `turnOver({ ms, half, done, dir, settle })`; change `ms` in each place for its speed. Light shows, sparkles, badges, the points slam, the flight to the pile, the flick spin and the still previews are as they were. Without WebGL or with Motion effects off the earlier flat flip runs.
- **New-card notices in the collection:** the CARDS button's badge carries over to the cards themselves: "NEW! +1" on a card the player did not have, "+2" for more copies (`CardBook.badge()`). It counts everything since the collection was last opened (`Storage.addUnseenCard`, key `gb_cards_unseen`, on this device only; `Bridge.takeUnseenCards()` reads it and marks it seen). It goes when the card is tapped or the collection is left. Rarity words in the collection and the card viewer use the `pts` colours, so Common is light blue there too.
- **Rex's start:** on the home screen Rex stands level, front-on and blinking (he used to walk on the spot). When a round starts he slides off still facing front and turns into his walk at the first rope, so there is no half-finished walk or early turn at the start. It is a theme setting (`frontStart: true` in `src/themes/rex.js`); other characters are unchanged.
- **Coming back from landscape:** the "Turn your phone upright" card now fades in, and when the phone is upright again it keeps covering the game for about half a second while the picture re-measures, then fades out (so you never see the half-fitted game).
- **Turning an iPhone shortcut app (portrait, landscape, portrait):** the app can report its new size and safe-area insets more than a second late, which left the picture and the touch map out of line. Now: follow-up measurements run for 3.6 s after a turn and when the app comes back to the front (`pageshow`, `visibilitychange`); in an installed app the game box is sized from `innerWidth/innerHeight` instead of waiting on `100dvh`; the page is scrolled back to the top; and every touch re-reads the canvas position first (the first touch after a change does a full re-measure), so taps always land where things are drawn. If the camera was held by the lose close-up when the screen changed, it is framed again when the menu returns (`layoutLate`).
- **First flip fix:** the card viewer lays a copy of the old picture over the card while the new glisten takes over (about 1.6 s). A flip, zoom or exit during that time was hidden behind the copy, so the card only seemed to fade. `CardViewer.clearGhost()` now removes the copy before the card moves.

### Link preview covers

`assets/share/giddys-blinko-share.png` (1200 x 630) is the link preview picture named in the `og:image` / `twitter:image` tags in `index.html` (address `https://blinko.giddys.ca/assets/share/...`); `giddys-blinko-share-story.png` (1080 x 1920) is the vertical version for stories. After changing the picture, social apps need their preview cache refreshed once.

## Characters, practice rounds and stable ids (Dec 17, 2026)
`CONFIG.access.lockedCharacters` (default `['buster', 'rex']`: Buster and Rex start locked for now; empty it to open them) starts those characters locked. The host opens them with the mount option `unlocked`, `game.setUnlocked([...])` or the iframe `unlocked` message, and a tap on a locked character calls `onAction('unlock-character', { id })`. `?unlock=` in the address is ignored on `CONFIG.access.productionHosts` (blinko.giddys.ca). A host-issued round (`game.setNextRound({ roundId, seed })`, the iframe `round` message or the `nextRound` option) plays that seed once; any other round is a practice round and `round_started` carries `practice: true`. Tests: `tests/access.test.js`. See `INTEGRATION.md` section 7.

## Drawers: one window for every menu (Dec 17, 2026)
From the Liquidity UI core note (section 7). Every menu opens in a side drawer; Giddy's Blinko is the first app built to it. The code is `src/view/drawer.js` (`GB.Drawer`, one per side, and `GB.Drawers`, which holds both), `src/core/tokens.js` (the colours) and `src/view/overlayScreen.js` (the base every menu screen extends).

- **Sides:** the right drawer holds Settings only. The left drawer holds everything else: Help, Theme store, Leaderboard and the Profile/coming-soon notice. One screen per side, one drawer open at a time (opening one closes the other). The existing buttons on the home screen open the same drawers.
- **Pull tabs:** a 7 x 150 px strip in `--gz` on each drawer's inner edge, vertically centred; tap it to open, or drag it and the drawer follows the finger (far, or a flick, opens it; a little lets it fall back). It moves with the drawer, and tapping it again closes the drawer. Look: rounded 6 px on the two corners away from the screen edge, with a 1 px ring of `--gzt` at 55%. It is 45% opaque while its drawer is closed and fades (0.3 s, `ease`; instant with Motion effects off) to solid while its own drawer is open or being dragged; only that side's tab changes, and one side's tab stays when the other side's drawer opens. It is hidden during a live round (and while the card collection is open), so it cannot be hit by accident. Each tab's touch area is a separate invisible object painted at fill alpha exactly 0 (never 0.001), so there is one visible strip per edge. During the CARDS door the picture that swings already has both tabs in it (nothing blinks), the live tabs step aside for the swing and come back when it ends. The left tab opens the left screen you used last (Help the first time); the right tab opens Settings.
- **The window:** full height, width `min(420 px, 88 % of the screen)`, background `--card`, text `--ink`, a 2 px `--line` border on the inner edge only. Header (stays put): the screen's round icon and the title (17 px bold) from the screen-side edge, no close button (BACK, the shade, Escape and dragging close it), notch padding, a 2 px divider. Body (the only part that scrolls, clipped to its window): 12 px padding, drag to scroll or the mouse wheel; each drawer keeps its scroll position until the game reloads. Footer: a 2 px divider and one full-width BACK button in `--acc` with `--accInk` text, padded for the home indicator.
- **Motion:** 0.4 s on `cubic-bezier(.2, .8, .2, 1)` (left from -100 %, right from +100 %), closing is the same distance, time and curve back; the shade (black at 55 %) fades 0.34 s on `ease` and follows a drag. A closed drawer is hidden (and its pieces dropped), so it cannot be tapped while away. Swipe to close: the drawer follows the finger exactly toward its own edge; on release it closes past min(120 px, 25 % of its width) or on a flick of more than 30 px at over 0.5 px per ms, otherwise it springs back on the same curve. Up-and-down drags scroll and never start a swipe; a touch that starts on a button, switch or tile still scrolls the body, or swipes the drawer shut, if the finger drags (build 50): controls act on release, and only when the finger stayed within 10 screen pixels (`OverlayScreen.onTap`), so a tile is never pressed by the start of a scroll. Tapping the shade, BACK or Escape closes it. With Motion effects off (or the phone's reduce-motion) every open and close is instant.
- **Game behind:** the home screen stays where it is under the shade. While a drawer is open the game is paused (the scenery stops), nothing behind it takes a tap or a swipe, and the character select cannot be swiped by a finger on a pull tab.
- **Colours:** `GB.Tokens.current(scene)` gives `--bg --card --ink --mut --line --tan --acc --accInk --bad --good --gz --gzt --gzs` as `#rrggbb`. Gold is the default and is exactly the core note's light and dark palette (dark when the phone is in dark mode). A `trip-sheet/<family>` card back (Ocean, Emerald, Rose, Violet, Ember, Graphite) overlays Gold with that family's colours (dark mode uses the note's formulas; light mode uses the note's exact Classic table of Dec 18, 2026: bg/card/tan at 84/88/78% lightness of the family hue, line #2b2b2b, muted hsl(h 25% 30%), the family's light accent with white text). Any other card back keeps Gold. The play area and each character's own colours are unchanged.
- **Making a screen:** extend `GB.OverlayScreen` (pass `side: 'right'` for a right-hand one), give it a `title`, and return the pieces from `build()` placed from (0, 0) with `this.cw` as the width. Helpers: `say()` (text in the core font), `label()` (the 11 px caps label), `card()` (2 px `--line`, radius 12), `message()` (bold first line, then the detail), `chip()` (a button from the tokens). Call `render()` to draw again (the scroll position stays) and `sweep()` for the glide a page makes when it turns. Set `this.contentH` if you know the height (otherwise it is measured). `GB.Drawers` in `GameScene` (`scene.drawers.left`, `.right`) does the rest.
- **Drawer header:** each drawer shows its screen's own round icon (the picture from the home screen's button, gear, ? , easel or trophy, 36 units, without the round plate) to the left of the title, with 8 units above and below it (the gap the home screen leaves above its icons), so the header is 52 units deep. A screen gives its icon with `get icon()`; none means no icon.
- **Studio stamp:** every drawer, in every theme, shows `CONFIG.stamp` ("© 2026 OFiDCrypt", 12 px regular, `--mut`, like the copyright line in Trip Sheet's menu footer) centred under the BACK button; the footer is 22 units deeper for it. Set `stamp: ''` to hide it.
- **Pop on choosing:** choosing a tile in the Theme store's Classic or Blinko tab plays a short pop: a flash over the tile and a ring of gold and white sparks that fly outward and stop inside the tile's own edge (`ThemeStoreScreen.burst`). Not in the Partner tab, not when a look is switched off, and not with Motion effects off.
- **Help guide:** sideways swipes in the body turn its pages (there are no arrow buttons), so the body does not swipe shut: in Help the drawer closes by dragging the header or the pull tab, BACK, the shade or Escape (`swipeToClose = false` on a screen).
- **Upright card:** the "Turn your phone upright" card uses the Gold palette in light or dark to match the phone, Arial, a bold first line and then the detail.
- Not built yet (the core note lists them): the drawer as a labelled dialog with focus moving in and back, and the device/app Back button closing it (Escape works). Both need a host hook; ask if you want them.
- **Blinko Legacy (menu theme):** the game's original menu look is kept as a theme: deep purple panels (`#1a0f33`), white text, `#d8d0ee` notes, gold (`#f5c542`) outlines, round pill buttons in the character's own `menuButton` colour. Its theme id is `blinko/legacy`: a tile on the **BLINKO** tab of the Theme store (always available for now; tap to use it, tap again to go back; remembered on the device in the settings as `menuTheme`; the game tells the host with `onAction('theme-selected', { id: 'blinko/legacy', kind: 'menu', selected: true|false })`). The host can also set it with the mount option `menuTheme: 'legacy'`, `game.setThemes({ menuTheme })`, an iframe `themes` message with `menuTheme`, or `CONFIG.menuTheme`; a test address can use `?menu=legacy`. The default for now is `'legacy'` (set in `CONFIG.menuTheme`), so the game opens in the original purple look; the tile (or `menuTheme: 'liquidity'` from a host) switches to the core Gold look, and a choice the player makes is remembered over the default. It is defined in `GB.Tokens.legacy` and the chips/BACK button switch to pill shapes with it. The pictures in the Theme store and the Help guide are unchanged either way.

## Suspense card reveal (builds 30 and 31, Dec 18, 2026)

`CONFIG.card.revealMode` is `'suspense'` (the default) or `'instant'` (build 29: every card flips face up at the catch). In suspense mode:

- **Common cards** flip under the timer at the catch, then shrink into the corner tray. **Uncommon and rare cards** ("held", the `held` column of the rarity table) hang face down under the timer with a gold-to-pearl edge, then shrink into the tray without turning over. Held cards' points stay out of the live points until the end reveal (`gameScene.heldCardPoints`). Both kinds look the same face down, so the player does not know which it was.
- **The corner tray** (`view/cardChips.js`, `view/cardTray.js`) is off the screen when a round starts and slides in when the first card is caught (`revealTray`). It holds the last four cards (a "+n" counts older ones), stays fixed in the corner through the game-over close-up (`pin`, with `CORNER` as the gap above and to the right), and at the end glides into the results' own tray (`dockInto`). The glide waits (up to 3.6 s) for a card still being revealed. On landing it gathers cards of one kind into a stack (`gather`): a swap goes at the same moment, nothing slides under a card in its way.
- **The first results** show the tray; **the card showcase** sweeps the tray to the top third and each card is drawn up out of its slot (held cards hang face down, trembling for `suspenseMs`, then turn over and slam). The **second results** slam the empty tray down and turn the cards over from left to right, each getting its rarity frame (`CONFIG.card.frame`, filled from the rarity table).
- **NEW CARD!** for a first-time card is spelled on letter tiles in a foam strip that replaces the tray for a moment (`view/newCardStrip.js`; `CONFIG.showcase.newCardStrip: false` brings back the plain text slam).
- **"New Best Time!" / "New Best Score!"** sit on their own line under Points and come out of, and back into, the tray while it is on the screen (`ScoreFx.nextBest`).
- **The rarity table** is `CONFIG.card.rarities` (see `docs/Rarities.md`): colours, frames, glow, sparkles, suspense time and whether a rarity is held, in one place.
- **Card claims:** at the end of a round with cards the game emits a `card_claim` event (a placeholder for a future server; nothing is sent). See `docs/Card-claims.md`.
- **Test tools** (`CONFIG.debug.testCrate`, off for launch): a TEST CARD crate and an ALL NEW switch (also `?newcards=1`) on test sites only, never on the live domains in `CONFIG.access.productionHosts`. A round that used them will not pass replay verification.
- **Points pop-ups** grow with their value (`CONFIG.hud.pointsPop`): small and plain under 100, the gold-coin pop from 100, a bigger pop from 1000.

## Account drawer (build 33, Dec 18, 2026)
The profile picture on the home screen opens `AccountScreen` (`src/view/accountScreen.js`) in the left drawer, replacing the "Coming soon" notice. A guest sees two sign-in buttons (`onAction('sign-in', { provider })`, COMING SOON without a host), what an account adds, and this device's record. A signed-in player (`profile.id`) sees the profile, with the level ribbon and points when the host passes `profile.level` and `profile.points`. Both see the leaderboard shortcut ("You are #n this week" when the host's rankings include them), cards found with a button for the collection, the chosen card back with a button for the theme store, and the characters (open or locked). The game never makes up levels or points. See `docs/Points-and-plugin-handoff.md` section 7 for what the account side needs to provide.


**Drawer footer and back arrow (build 33).** Every drawer ends with a CLOSE button, then the LQ mark with "Giddy's Blinko" and "v1.0.0 · build N" beside it (left-aligned lines), then the © OFiDCrypt stamp (`Drawer`, `brandName`/`brandVer`; Settings no longer has its own brand line). A screen opened from another screen of the same drawer (Account > Leaderboard or Theme store: `openDrawerScreen(name, { from: 'profile' })`) gets a left arrow at the right end of the header that goes back to it (`Drawer.setReturn`). A single card on the results now slides across to its slot like several cards do, and after a loss the corner tray glides to the results straight from its raised spot.

## When the game cannot load (build 34, Dec 18, 2026)

If the game cannot finish loading (no signal, a slow connection, or a picture that never arrives) it no longer starts half-built. After the Liquidity intro it shows a screen with the reason (YOU'RE OFFLINE / TAKING TOO LONG / CAN'T REACH THE GAME), the names of up to three files that failed, and a **TRY AGAIN** button that reloads the page. When the signal comes back by itself the page retries on its own. The limit is `CONFIG.loadTimeoutMs` (25 s from mount). The intro no longer lifts after a fixed wait; it lifts only when the home screen is really drawn.

Code: `src/view/loadError.js` (`GB.LoadError.describe / show / watch`), `loaderror` handling in `GameScene.preload/create`, `bridge.whenFailed / markFailed`, and the mount option `onLoadFail(info)` (return `true` to show your own screen; `info = { reason: 'offline'|'slow'|'files', files }`). Not covered yet: working offline after a first visit (a service worker could keep the game on the phone).

## Offline play and status (build 35, Dec 18, 2026)

- **Offline play:** `sw.js` (a service worker, registered by `src/main.js` on the standalone page only) keeps the game's own files on the phone after the first visit. Online it asks the network first, so a new build arrives at once; with no signal, or after 4 s of silence, it uses the saved copy. Nothing from other sites is kept. The saved copy is named after the build (`giddys-blinko-build-N`); **bump `CACHE` in `sw.js` together with `GB.BUILD`** (`tests/offline.test.js` fails if they differ). Old builds' copies are deleted on the next visit. Checked in a desktop browser: after one visit (about 140 files kept), a reload with the network off opens the game.
- **Pulse box (Account drawer, at the bottom, build 36):** four live rows with a coloured dot: **Connection** (Online / Offline, follows the phone's online and offline events), **GitHub** (Reachable / Cannot be reached: a small file of the game, `manifest.webmanifest`, is fetched fresh with `?ping=`, which `sw.js` sends straight to the network), **Server** (the Giddy price/redeem server on Railway, `CONFIG.pulse.serverUrl` or the mount option `serverUrl`; it is pinged with `mode: 'no-cors'`, so it shows Connected whenever the server answers at all, whatever its CORS list says; a host can overrule it with `game.setServerStatus('online' | 'offline')`) and **Solana** (Healthy / Cannot be reached: the game asks the Railway server's `/api/solana-health` first, which calls `getHealth` on your private Helius RPC and answers only `{ status }`; if the server cannot be reached it falls back to the public RPC's `getHealth`; set your own with the mount option `solanaRpc`, default the public mainnet-beta one, which may rate-limit). With no signal nothing is fetched. Checks run when the drawer opens, again every 20 s while it stays open, and when the phone comes back online. Settings: `CONFIG.pulse`. Code: `src/core/pulse.js`, `AccountScreen.pulseRows/pulseCard`. Nothing here is needed to play; it only reports.

## Deploying (notes)

Every push to `main` or `site-beta` runs the Pages deploy (`.github/workflows/static.yml`). If a deploy fails at its last step ("No artifacts named github-pages found" or "Multiple artifacts named github-pages"), do **not** use "Re-run failed jobs": it uploads a second copy of the site into the same run and fails again. Start a fresh run instead: Actions, Deploy static content to Pages, Run workflow, pick the branch (or `gh workflow run static.yml --ref site-beta`). Each run uploads about 700 MB; old uploads expire after a day.

**Solana RPC and keys.** The game's browser code must never hold a keyed RPC address (a Helius URL with the key in it): anyone could read it. The default is the public mainnet-beta endpoint. The better route, when you want your own RPC, is a small endpoint on the Railway server (for example `GET /api/solana-health`, calling `getHealth` with the private `RPC_URL`) and pointing the game at it; or a Helius key restricted to your site addresses. The Railway server's CORS list currently allows `ofidcrypt.github.io` and `www.ofidcrypt.com` but not GiddysBlinko.com / .ca or `ofidcrypt.com`: add them before the game (or Kinnected there) reads anything from it.

Build 38: the `/api/solana-health` endpoint and the added origins (GiddysBlinko.com / .ca, ofidcrypt.com) are in the `giddy-key-swaps` repo on the branch `solana-health-endpoint`, not yet merged into `main`. Until it is deployed on Railway the game falls back to the public RPC, so nothing breaks.

## Update check (build 40, Dec 18, 2026)

So a Home Screen shortcut never has to be removed and re-added: `src/core/update.js` reads `GB.BUILD` out of the live `src/config.js` (fetched with `?ping=`, which `sw.js` sends straight to the network), and if it is newer than the running build a small **NEW VERSION / UPDATE** banner appears at the bottom; UPDATE reloads onto the new build. It checks when the game opens, when it comes back to the front, when the phone is back online and every 5 minutes (`CONFIG.update.everyMs`). It never shows during a round (`PLAY` or `OUTRO`); it appears on the next check after. A host that updates the game itself can pass the mount option `updateCheck: false`. Name and icon changes still need a re-added shortcut (the phone keeps those from when it was made).

### App Store (not built yet)
Plan: wrap the game with Capacitor (the game's files go inside the app). iOS needs Apple's build tools, which only run on macOS; from Windows or Linux a cloud Mac build service (for example Capawesome Cloud, Capgo Build, or GitHub Actions' macOS runners) builds, signs and uploads to TestFlight. An Apple Developer Program membership is needed. Apple's guideline 4.2 rejects apps that are just a website in a frame, so the app should bundle the game's files, work offline, and add something native (for example Game Center leaderboards). Full plan, steps, risks and decisions: `docs/App-Store-plan.md`; the scaffold is in `mobile/`.

## Points engine (build 45)
`src/engineHost.js` connects the standalone page to the points engine: accounts, counted rounds, unlocks and the real leaderboard. What it does and what is still open: `docs/Engine-wiring-notes.md`.

## Hero cards and the sync note (build 48, version 1.1.0, Dec 19, 2026)
- **Hero cards:** five new cards from the Heroes collection (art approved by Tokin; `assets/cards/heroes/`, taken from git, OFiDCrypt/trip-sheet `duet-notes` `media/hero-cards-2026-12-19/`). Ids, rarity, power and defense follow the engine catalog (BLINKO-ENGINE-PLAN.md section 7): Giddy rare 1000/1000, Buster uncommon 750/900, Rex uncommon 850/650, Grampa common 500/450, Tokin Junior common 375/450, `holoY` 888 for all. The numbers, the 5 : 2 : 1 weights and the engine's unlock prices (5,000, 10,000, 15,000) were team 2's proposals; Tokin confirmed them on Dec 19 (23:31 UTC). A chest now picks among eight cards, so `GB.VERSION` went to 1.1.0 (the engine must pin it; see `docs/Engine-wiring-notes.md`).
- **Card collection pages:** one page per collection (`CONFIG.card.collections`), turned by a sideways swipe, with the Help guide's page dots; the page name and its count sit under the title. It opens on the page with a new card, else the first. A card now opens on a tap only (down and up in the same place), so a swipe that starts on a card turns the page instead. `GB.cardPages()` groups the cards.
- **Card face slots come from the cards:** `validate.js` builds its list of image slots from `CONFIG.card.kinds`, so a new card series is data only (a row in `kinds` and `collections`, its art in `GB.sharedImages`).
- **Home numbers and the sync note:** BEST TIME, RECORD and BEST SCORE (and the Account drawer's record) come from one place, `bridge.homeStats()`: the account's figures when the host passes `profile.stats`, otherwise this phone's own; the two are never added together. A short line under them, in the labels' style, says whose numbers they are: "This phone only" (a guest, or no points module), "Last synced 4:20 PM" (signed in, offline, showing the account as last synced) or "Points pending" (counted rounds not yet confirmed); nothing when online with nothing waiting. A tapped character's own records are always this phone's, so they show "This phone only". The words are `CONFIG.syncNote` (the same as Trip Sheet's); the logic is `src/core/syncNote.js`, which knows nothing about Blinko.
- **The "?" button:** `GB.ui.infoButton` copies Trip Sheet's `.rvq` button (a 26 px ring with a 2 px `--line` border and a heavy "?" in `--ink`; here 18 px) and takes its colours from the chosen card back theme (dark) or Blinko Legacy. It opens the notice drawer with the explanation; a guest whose host offers accounts (mount option `accounts: true`) also gets CREATE ACCOUNT OR SIGN IN, which opens the Account drawer. The notice drawer takes an optional `action` button for this.
- **Engine host:** passes `accounts: true`, keeps the last synced profile on the phone (`lastProfile`) and shows it marked offline until the engine answers, adds `pending` (rounds in the outbox), marks the profile offline on the browser's `offline` event and refreshes it on `online`.

## Footer card and account line (build 49, Dec 19, 2026)
- **Footer card:** every drawer's footer now has Trip Sheet's footer card (`.drbl.drblc` in Trip Sheet build 659), shared as `GB.FooterCard` (`src/view/footerCard.js`): one rounded card with a 1.5 px `--line` border, the LQ badge, "Giddy's Blinko" over "v1.1.0 · build 49" in `--mut`, and Trip Sheet's two-arrow button on the right in `--acc` (gold in Blinko Legacy). Trip Sheet's OFiDCrypt and Claude logo line is left out; the copyright stamp stays under the card. Words in `CONFIG.footer`.
- **Update check in the card:** the floating NEW VERSION / UPDATE pill is gone. When the update check finds a newer build (same rule as before: on open, on coming back, online, every few minutes, never during a round), every footer card's second line says "New version · build N" in the accent colour. The arrows turn once and reload the page, which loads the newest build (as Trip Sheet's). With `updateCheck: false` (the store apps) there are no arrows. `bridge.setUpdateReady(build)`, `bridge.reloadGame()`, `bridge.updatesOn`.
- **Account line in Settings:** under the switches, when the host offers accounts, a card in the drawers' short-bold-first-line style says which points account is on this phone and whether it is synced, like Trip Sheet's "This device" row: "Account ending 7F3A" (the last 4 characters of the engine's public account id, the same short form as Trip Sheet; never the player key or a token), then "Signed in and synced.", "Offline. This is the account as last synced 4:20 PM. ..." and "Points pending." as they apply; a guest sees "No account yet". Words in `CONFIG.syncNote.account`; logic in `GB.SyncNote.account`. Without a points module Settings is as before.

## Smooth drawers (build 50, Dec 20, 2026)
Both drawers (left: Account, leaderboard, theme store, help; right: Settings) now drag and scroll like Trip Sheet's (its shared `kcPanelDrag` and its natively scrolling lists). What made them stutter, and what changed, all in `src/view/drawer.js` (one piece for both drawers):
- **No jump when a drag starts.** A drag is told apart from a tap after 8 px (6 px on a pull tab). The drawer, the list or the tab used to jump by those pixels at that moment; now the drag starts from where the finger is then, as Trip Sheet's does.
- **Lists keep scrolling after the finger lifts.** A list used to stop dead the moment the finger lifted. Now it keeps the finger's speed over the last 0.1 s and slows down at iOS's normal rate (0.998 per ms), stops at either end, and a touch stops it (`Drawer.fling`, `stepFling`, run every frame from `Drawers.update(ms)`).
- **A swipe can start anywhere in the drawer**, on a button or tile too, as in Trip Sheet. Before, a touch that began on a control could only scroll, so most of the theme store and Account could not be swiped shut. A control still acts only on a tap that stays put. Help keeps its own sideways page turns in its body.
- **A pull tab dragged out and brought back to the edge** now closes its drawer instead of leaving it marked open.
- Unchanged: release timing and easing mirror opening (0.4 s on cubic-bezier(.2, .8, .2, 1), shorter for a shorter distance), the page behind stays locked (`touch-action: none`, no page scroll).

## CARDS opens on a tap (build 51, Dec 20, 2026)
Tokin: "People don't like and can't reach it" / "Same animation just tap not slide". `GB.SlideButton.tapOpen()`: a tap anywhere on the CARDS button (track, words or knob; on release, only if the finger stayed within 10 screen pixels) slides the knob to the end by itself, then `slideOpen()` runs as before (latch, door, knob locked while the collection is open). Dragging still works. The "nudge" hint on a tap is gone. A swipe that starts on the button still never changes the character (`covers()`).

## Offline polish (build 88, Dec 23, 2026)

Tokin's ask: clearer offline screens. All in the points host and three small hooks; no engine values, sim, levels or scoring changed (GB.VERSION stays).

- **Pending points:** the outbox's rounds carry the points they earned on the phone (`profile.pendingPoints`), so the sync note reads "1,240 points pending" and its ? says how many rounds wait and that the server checks them (daily limit). `GB.SyncNote` takes the new field optionally; an app that does not pass it keeps "Points pending".
- **Sync summary:** when rounds played offline are sent (back online, or the next visit), a "Syncing" dialog turns into a short summary in the same card: rounds sent and points added, any held, not counted or still waiting, and the points now. In a round it waits for the home screen (`game.whenHome(fn)`, the scene's `whenHome`/`runHomeQueue`). The held-round note goes through `whenHome` too. The dialog layer gained `progress()`.
- **Locked items offline:** a tap on a locked character or card back never offers a new account when the phone has one: "You're offline" (or "Can't reach your account" when the signal is on but the engine is not answering), with the price and the points from the last sync. A guest with no signal is told an account needs a connection.
- **Offline visit:** what the account owns, the prices and the catalog are kept with the last synced profile (`lastOpen`, `lastCatalog`), so an owned character no longer shows a padlock offline.
- **Leaderboard:** each board's last answer is kept (`boards`); offline it shows marked "Offline · Last synced 4:20 PM" with a line that places may have changed. A board never loaded on the phone still says it is offline.
- Tests: tests/engineHost.test.js (7 new) and tests/scene.test.js (whenHome).

## Bouncy emote cards: a first look (build 111)

Tokin's call (Dec 27): "Looks only for now". The card book gets a last page, **Bouncy emotes**, with six of the hundred Series 1 cards shown face up and marked "Coming soon" (one per rarity, plus a second Rare). Tap one to see it large; its line names the material, emotion and series.

- Nothing to collect yet: the cards are not in `CONFIG.card.kinds`, so chests never drop them, CARDS does not count them and nothing reaches the points engine. Earning them, packs, equipping one as your ball, power-ups and Plinko all wait on the points side.
- Data: `CONFIG.card.emotes` in `src/config.js` (`enabled`, the six cards, label colours that match each card's rarity border). Art: `assets/cards/emotes/` (750 x 1050) and `assets/cards/small/emotes/` (375 x 525), from the approved HD masters.
- The rarity table gains **Epic** and **Legendary** rows, used only by these cards; every chest card keeps Common, Uncommon or Rare.
- Code: `src/view/emotePage.js` (the page's few helpers); the card book, the card viewer and the art loader call it when it is loaded. To remove: set `enabled: false`, or delete that file, its script tag, the `emotes` block and the two art folders.

## Plinko bonus round: a test version (build 112)

A hidden test page at `plinko/` (blinko.giddys.ca/plinko/), like the level builder: kept out of search (`noindex`), not linked from the game, and not part of the store apps. Removing the `plinko/` folder and `tests/plinko.test.js` removes it; `enabled: false` in `plinko/js/table.js` shows a "turned off" note instead.

- **The board as drawn (asset sheets page 20):** 12 rows of pegs, 13 cups, rare prizes at both edges, good next to them, small and empty cups alternating in the middle. Three balls a round; tap above the pegs to drop one from the glowing bar.
- **Its own physics** (`plinko/js/physics.js`): a fixed-step, seeded ball-and-peg model, so the same seed and drop spot always land in the same cup. It does not use or change `src/sim/`, so normal rounds and their replays are untouched. Tuned so test drops land close to a fair board (rare about 1%, good about 3%, small and empty about half each).
- **The prize table** (`plinko/js/table.js`, asset sheets page 21): each cup is a tier, and the prize inside a tier is picked by its share. The shares can be changed on the page (kept on that device only), and "Drop 1,000 test balls" shows where balls land next to a fair board's odds.
- **Nothing is counted:** prizes are only shown. No card, coin or point goes to the game, the account or the points engine. In the real round, who owns the prize table and daily caps (the points engine?) is still an open question.

**Build 113 changes (Tokin's feedback on 112):**
- **Tap anywhere across the top** to drop. Half-round bumpers on both walls stop a ball sliding down a wall untouched.
- **Livelier, less predictable bounces, odds set by the table:** the table picks the cup first from the round's seed (`odds` in `table.js`, a fair board's odds by default, tunable on the page), then every peg sends the ball about half a cup left or right with random strength, hops, big kicks and spin, leaning toward its cup only as much as the rows left need. Every path differs, the ball lands in the picked cup (780 of 780 in the tests), and the odds are the same wherever the player taps. The points engine could check a prize from the seed and table alone.
- **No bouncy-ball pictures** in the 10-point cups; that prize is now just "10 points".
- **No blue flash** when the screen is tapped (tap highlight turned off on the page).

**Build 114 changes (Tokin's feedback on 113):** springier bounces with a slight rebound off every peg, a little slower to build anticipation (a drop now takes about 3 seconds), and much wider sideways movement: each peg sends the ball one to about four half-cups sideways and it often keeps going the same way, so paths sweep across the board (about 50% wider on average). The ball still lands in the cup the table picked.

### Build 118: slower, narrower, fits a phone, odds in small print

- Tokin (Dec 27): "slow the drop down", "reduce the width of sideways travel without gravity", "the bottom is cut off", "Publish the odds in small print along the bottom".
- Each peg now sends the ball about half a cup to one side with a small rebound (js/physics.js `guide()`), so it falls through the pegs instead of gliding along a row. The page runs 3 physics steps a frame (was 6), so a drop takes a little under 4 seconds.
- The board is sized by the screen height as well as the width (`--pk-w` in plinko.css, `100dvh`), so the balls-left line shows on a phone.
- The odds are drawn along the bottom of the board from the same table the drops use (`T.tierShares`) and, for the Rare cup, the card odds by rarity from the card distribution settings, so the print always matches what is used.
- How a cup is chosen is unchanged: the table picks the cup first from the round's seed, then the ball is steered there. Where the player taps changes the path, never the odds.

### Plinko after every round for testers, full screen, prizes that count (side branch plinko-every-round, not live)

- Madden (Dec 29): "make Plinko full screen and apply it after every round for now for testing. Up to three cards could be collected if there's three drops ... use our gifting animation if somebody wins a card based on rarity"; "If we have the silver coins and the gold coins too, and doublecheck the algorithm, we can use a variation of the existing scoreboard as well for the points bonus"; "make sure the build preview button is there as well ... enable that for testers cause we have the switch already".
- **Who gets what** (`src/gameFeatures.js` reads the admin panel's Testing > Game tests switches from the points engine): `plinko-every-round` (new, testers by default) = Plinko after every counted round, and its prizes count; everyone else keeps `plinko-bonus` (1 in 39, nothing counted), which the game now also obeys (off for a player = no bonus round). Practice rounds never count. In the store apps too since Dec 29 (Madden: "Being web only was a mistake"): mobile/build-www.js carries plinko/ and `CONFIG.plinkoBonus.app` is true.
- **The engine decides and pays** (points-engine `src/plinko.js`, `POST /v1/rounds/<id>/plinko`, table in its `settings.plinko`): three drops, each tier by the table's odds with a fresh random number, the cup by a fair board's weights, the prize by its share. Points, silver coins (50 each) and gold coins (500) go to the ledger under Blinko's daily cap; a card is drawn by weight from the series the round's ticket may drop and added with its copy number, like a card caught in a round. Asked once, when Play is pressed (Not now leaves it unclaimed); asking again returns the same answer.
- **Full screen** (`plinko/plinko.css` `.pk-bonus`, `js/app.js` `resize`): the board is as big as the screen allows, centred, with the background filling the rest; balls left are drawn under the title; Close is a small round button top right.
- **A card won** plays the gift reveal by rarity (`src/giftReveal.js`, title YOU WON A CARD, one COLLECT button, its copy number in the message) while the board holds still underneath.
- **The end**: a variation of the round's results panel (view/banner.js look): COINS, POINTS, CARDS (with copy numbers) and the total, then Continue.
- **The cups show their coins**: gold under the rare chests, silver under the good chests and the 10s.
- **World builder button**: a crane under the trophy (`view/menuTopBar.js`, `ui/icon-crane` in `view/ui.js`), same size and step as the others, lit when the `builder` switch is on for the player, grey when off (a tap then says it is for testers). Opens `builder/` in a new tab; in the store apps it opens the website's builder (`CONFIG.builder.appUrl`) in the phone's browser, since builder/ reads ../index.html, which the app changes.
- Not counted yet: the power-up card prize (boost cards are not in the engine's catalog); it shows as "Power-up card (not counted yet)".

## Rarity words in the emote cards' colours, and Golden Giddy is Legendary (build 126)

- Madden (Dec 29): the hero and challenger rarity words should match the new Common, Uncommon, Rare, Epic, Legendary colours; "Golden Giddy only" moves up; "Put live".
- `card.rarities` color / pts (card book word, card viewer tag, drop tag, points number) and the tag stroke: Common silver #d9dce6, Uncommon green #82de96, Rare blue #78beff, Epic purple #c08cff, Legendary gold #ffcd5a. `emotes.colors` is filled in from the table, so there is one word colour per rarity. Frames, auras and sparkles unchanged.
- Golden Giddy (`walletKinds`) is Legendary; its in-game drop gets the Legendary reveal. Every other card keeps its tier.

## Big card view: the emote and boost cards' shine leaves the Material / Emotion box alone (build 125)

- Madden (Dec 29), on build 123: the shine ran into the box's left edge ("Should the left edge of blue be affected and should the holo really carry the thin edge all the way around?"). It ran 8 px into the box.
- The emote and boost cards' panel is now the whole holo strip (x 152 to 680, right end rounded `r` 12) with the box cut out (`cut`: x 442 to 677, y 890 to 951, corners r 10, its thin edge included). In the art the holo shows as a thin line round the box (above, below and past its right end), so the light follows it there too and stops on the box's edge.
- view/holoStrip.js: `inCut`, `lit` and `pieces` (the panel round the box in pieces, the curves in cells of about 1 px). The light pass cuts the box's rounded shape out of its canvas; the tilt shine (cardTilt.js) draws the pieces.

## Card book: the Series 1 emote preview cards open face up, and a switch for going live (build 124)

- Madden (Dec 29): the emote cards "appear face down and glitch face up before the initial tap on flip ... They are supposed to be face up for the preview. When live, they would be placeholders like uncollected cards." Go-ahead: "Put all completed live".
- Cause: a looks-only tile drew the card back until its half-size picture loaded, then faded the face in. Now a tile still loading is a blank face edged in its rarity colour (`GB.EmotePage.blankFace`), never the back, and the pages either side are fetched ahead (`GB.EmotePage.warm`).
- `CONFIG.card.emotes.live` (false): when true the emote pages show like any collection, each card not found yet; the boost page stays a preview. `GB.EmotePage.seriesState()` reads it, after the points engine's series switch (GET /v1/series), which wins when it answers.

## Big card view: the emote and boost cards' shine reaches the Material / Emotion box (build 123)

- Madden (Dec 29): in the big view, tilted, a hard rectangle stopped short of the box; only the box's border should be the hard colour. "Put the shine fix in."
- The card art was right. The tilt shine (`cardTilt.shine`) and the strip's light pass (`HoloStrip`) used the hero cards' panel (x 152 to 428), which on the emote and boost cards ends 16 px before the box.
- `GB.HoloStrip.panel(kind)` is now the one place for a card's panel, and a kind's own `holo` overrides it. The emote and boost cards get `{ x 152, y 889, w 300, h 65, square }`: into the box's rounded left corners, inside the strip's hard edge lines. Hero, challenger and Originals cards are unchanged.
- `giftReveal.js` still has its own copy of the hero panel (emote cards can't be gifted yet); point it at `GB.HoloStrip.panel` when they can.

## Card book: section dots, a clear emote page number and the Plinko test switch (build 120)

- Tokin (Dec 28): "update the emote card page indicator to 1 - 6 instead of 1 - 27 and add the 1 -17 as page numbers more clearly".
- The dots under the count line now count the book's sections (each collection one dot, all the emote pages one dot) instead of every page.
- The emote pages show "Page N of 17" in bold under the dots, and the count line reads "Bouncy emotes · Series 1". The hint is one short line so it all fits above the cards.
- **Plinko test switch** (Tokin: "Add the test switch"): add `?plinko=1` to the game's address and the bonus round opens after the next finished game, once per page load, even with the chance switched off. The window says "(test)". Web only, nothing counted; when prizes count later the engine works out the roll from the round's seed, so the switch can't earn anything.

## Gift reveal light on iPhone and iPad (build 128)

- Tokin (Dec 29): on iPhone Safari the gift reveal's spotlight beams showed stepped banding (Android and the apps were fine).
- `src/giftRevealLights.js` `feather()`: where the browser has no canvas blur filter (older Safari), the light is now blurred at full size (three box passes on premultiplied colour, `softBlur`) instead of shrinking it and stretching it back, which left a grid of flat steps. On an iPhone or iPad only (`appleTouch`), the painted light gets a fine grain (about one step of 255, the same every time), so its faint fade shows no steps when the phone stretches it. Android and computers are unchanged.
- **No pan on iPhone (fixed):** Tokin's iPhone had Reduce Motion off and Motion effects on, so the motion settings were not the cause. An iPhone sends the click of the tap that opened the gift a moment later, after the reveal is already on top (Android sends it at once), and that late click counted as "Tap to skip", so the reveal jumped straight to its end. A click now skips only after a press on the reveal itself, more than `SKIP_GUARD_MS` (250 ms) after it starts. Motion settings are unchanged: `GB.Motion` still turns the pans off only for Motion effects off or the phone's Reduce Motion.
- **Tilt with the phone (iPhone and iPad only):** the card leans up to 6 degrees as the phone tilts, round its own middle so it stays centred. The iPhone's motion permission is asked inside the "Tap to open" tap; with no yes, or no tap to ask in, the card sways gently by itself. It eases back straight on at the end. Not with motion off.

## Plinko bonus round after a game (build 119, on at launch)

- Tokin (Dec 28): "I think we should add it and have it come up initially as a chance 1 in 39 between every game played".
- `src/plinkoBonus.js` is a plug-in. Delete it, its `<script>` line in index.html and `CONFIG.plinkoBonus`, and the game is as before.
- `CONFIG.plinkoBonus = { enabled: true, oneIn: 39, app: false }` (on at launch, his word Dec 28). Set enabled false to turn it off. With it on, each finished game rolls once from the round's seed (`GB.PlinkoBonus.roll`), and a win opens a "Bonus round!" window over the home screen (Play, or the small "Not now" link). Page scrolling is locked while it is open, and the game's keys wait.
- Play opens the test page as `plinko/index.html?bonus=1&seed=N` in a full-screen frame that fades in. Bonus mode plays one round from that seed, hides the prize table panels and Play again, and tells the game when the last ball lands ("Close" becomes "Done").
- **Store apps:** `app: false` keeps it off inside the Android and iOS apps, because their build (`mobile/build-www.js`, team 2's) copies only index.html, the manifest, src, assets and vendor, so `plinko/` isn't in the app. Once that build carries `plinko/`, set `app: true`.
- Nothing is counted or sent. The round seed comes from the points engine for a signed-in player, so later the engine can work out on its own whether a game earned the bonus and which cups the round picks (the table picks each prize from the seed before the ball is steered). No change to `src/sim/` or replays is needed for that.

## All 100 Bouncy emote cards, the boost cards and a card distribution panel (build 115)

Tokin (Dec 27): "add all of the 100 Cards into the game and just add a switch and control panel to control series distribution", "Build part 1", "And the boost cards". Looks only: nothing drops, counts or reaches the points engine.

- **Card book:** all 100 Series 1, First edition cards (rows in `CONFIG.card.emotes.s1`, in number order), six to a page (17 pages), then a **Boost cards** page with the five power-up cards (`CONFIG.card.boosts`). Face up, "Coming soon". With more pages than dots fit, the book shows a page number.
- **Switches:** `CONFIG.card.emotes.enabled` and `CONFIG.card.boosts.enabled` hide each set; both off leaves the book as before.
- **Pictures:** looks-only cards' half-size art is no longer loaded at start (`GB.CardArt.startFronts`). A page loads its own six when it opens, showing the card backs first and fading the faces in. Full size loads only when a card is opened. Art: `assets/cards/emotes/`, `assets/cards/boosts/` and their `small/` copies (about 12 MB in all; the next store app build carries them too).
- **Control panel (test):** hidden page `cards-admin/` (noindex, not linked). Per series: in the mix or not, a share for each rarity (starts with every card equally likely), and which sources it may come from (chests in rounds, Plinko rare cup, packs). Boost cards: in the mix, share of all pulls, sources. "Pull 1,000" previews what comes out. Settings stay on that device (`localStorage`) and change nothing in the game; "Settings as data" shows what the points engine would need later. Logic in `cards-admin/js/distribution.js`.
- **Plinko:** the rare cup's "A card" shows which card the panel's settings would give from the Plinko source (falls back to "A card").
- **Not in 115 (needs Tokin's decisions):** drops in real rounds (src/sim and a new GB.VERSION the engine pins), a panel that changes drops for every player (the points engine), saving cards to accounts, the home screen card count.

## Card finish: even rims and clean strip ends (build 116)

Tokin (Dec 27): "because they're collectibles they have to be perfect and uniform", then "Redraw all cards". Pictures only; no code or rule changes.
- **Emote and boost cards:** the foil strip under the Material/Emotion (or Catches/Rounds) sticker now ends in the sticker's own shape, with the same width of foil all round it, corners included. Drawn that way at source (the card renderer's strip is the sticker grown by an even rim), and all 105 cards redrawn from it; measured the same on every card.
- **Hero, challenger and Originals cards (9):** the strip's left end runs cleanly up to the round badge with no stray bar or wedge, and the badge ring is the same width all round.
- **Originals card back:** one gold line at each corner, the same distance from the card's own rounded edge (the second curve is gone).
## Offline, part 2 (build 117, Dec 27, 2026)

Tokin's "Yes" (Dec 26) to the four offline suggestions from build 88. On top of build 108 (desktop pass); no engine values, sim, levels or scoring changed.

- **Practice rounds said:** offline, an account plays only the counted rounds it was given online (CONFIG.engine.ticketCount, 24 hours each). Once they are used, a note on the home screen (whenHome, once a visit) says later rounds are practice until the player is back online. `tellIfPracticeOnly` in engineHost.js.
- **A pick kept:** a card back or menu look chosen before the account has answered (offline at the start of a visit) is kept in `state.choice` and `lastOpen`, opens the next offline visit, and is saved with the first sign-in back online.
- **Account buttons:** the leaderboard switch, name, nickname, share my rank and delete account say "You're offline" (or "Can't reach your account") instead of doing nothing or asking first and failing after. One helper, `readyForAccount`, on `reachable()`, which unlocks use too.
- **Ask Giddy offline:** with no signal the ask button greys out with CONFIG.chat.offline.ask and a line points to Help; a tap opens no text box; it follows the signal while the chat is open.
- New offline words say "you're back online" rather than "the phone", so they read right on a computer too.
- Tests: tests/engineHost.test.js (3 new), tests/scene.test.js (1 new). 536 pass.

## Return to vault from a phone's own browser (build 121)

Phantom retired its signAndSendTransaction deeplink, so `src/walletDeeplink.js` now asks the wallet app to sign only (`signTransaction`, base `https://phantom.com/ul/v1/`) and sends what it signed to the points engine (`POST /v1/me/awards/:id/send`), which checks it is this card's return signed by the holder and sends it on devnet. A wallet error code is shown (`resumeDeeplink`), and a wallet answer that lands in a different browser than the one that started the link says so (`strayDeeplink`): Phantom opens its https return address in the phone's default browser. Inside a wallet's own browser Wallet Standard is used, unchanged.

## Golden Giddy's rounded corners (build 122)

Every game card front is round-cornered through its picture's alpha (the shared outline of the hero Giddy master). Golden Giddy's pictures had lost it: the full front had solid gold corners and the half-size copy in `assets/cards/small/` had no alpha, so the card book (half-size) and the card viewer (full) drew it square. `tools/originals-outline.py` gives the Originals' fronts the shared outline and remakes their half-size copies with the same filter as `tools/card-fronts-small.py`; `tests/cardOutline.test.js` fails if any card front, either size, is saved without alpha. Add a new Original to `ORIGINALS` in the tool and run it once.

## Sign-in fixes (side branch, build number set when it goes live)

Tokin (Dec 28, main channel): "Pass on the app fixes". His wife's email sign-in showed that the points server did not answer: the engine had refused it because the family's phones on one home Wi-Fi had used up that address's sign-ins for the hour (the engine's own fix went live separately).

- **One refresh at a time:** `refresh()` in `src/engineHost.js` lets every caller wait for the one on its way. When the engine refuses the refresh token, it first checks whether another tab of the game has just used it and saved the new one, and tries once with that, before falling back to the player key.
- **Too many sign-ins:** a 429 from the engine or the account service now says "Too many sign-ins from this network. Try again in a few minutes." (`signInTrouble`), not "No connection" or "The points server did not answer". The automatic sign-in at the start of a visit and when the phone comes back online rests until the engine's wait is over (at least a minute, 5 minutes when it gives none).
- **Signed in:** an account that already has its email (`/v1/me` apps with provider `account`) shows SIGNED IN, greyed out, where SAVE YOUR PROGRESS was (`profile.emailSignedIn`); a tap does nothing.
- Tests: the four "sign-in fixes" tests in `tests/engineHost.test.js`.

## Giddy's Cards logo on the card reveal and the Plinko results (side branch, build number set when it goes live)

Tokin (Dec 30): "Both spots, would it look better centered on Plinko?"

- **Card reveal** (`src/giftReveal.js`): the logo sits over "A GIFT FOR YOU", on the Tap to open screen and on the reveal itself. `o.logo` gives the picture; `CONFIG.gifts.logo` (the card collection's own `assets/cards/book/giddys-cards-logo.webp`) is passed by `src/cardGifts.js` and by the Plinko bonus reveal (`src/plinkoBonus.js`). null leaves it out.
- **Plinko results** (`plinko/js/app.js`, `plinko/plinko.css`): the holo "Cards" word alone (`assets/cards/book/cards-word.webp`, cut from the same logo; Tokin: "Just use Cards", the screen already says Giddy's) replaces the CARDS heading, centred over the centred row of cards, with their points at the right.
- Both fade in once loaded, never pop in. Both screens are always dark, in the light theme too, so the white "Giddy's" needs no backing. The cards themselves are unchanged.
- Tests: `tests/cardGifts.test.js` (the logo wiring), `tests/plinkoEveryRound.test.js` (the heading).
## Card collection: taps only on a real tap, cards wave in (side branch, build number set when it goes live)

Tokin (Dec 30): a swipe must not fire a card's or a locked card's reaction first, and "animate the cards in quickly like a wave, left to right top row then bottom row like from elevated placed down".

- **The cause:** a card counted a tap from where the finger lifted, and only if it had seen the touch start. A swipe that started on one card and lifted over another fired the second card's tap (a locked card shook) before the page turned.
- **Tap guard** (`src/liquidity/gestures.js`, shared, app-agnostic `LiquidityGestures.tap`): a tap is the same finger, down and up on the same card, never further than 10 px on the way (every move counts, over the card or not; `gameScene.onPointerMove` passes them on). A page turn or a press-and-hold cancels it.
- **Wave** (`src/liquidity/wave.js`, shared `LiquidityWave`): each page's cards, with their words and badges, come in top row left to right then the next row, each settling down from slightly raised and larger (40 ms apart, 220 ms each), and leave the same way, quicker, before the next page comes in. Off with Motion effects off, the phone's reduce motion, Lite mode, or `CONFIG.cardBook.wave = false`. The cards themselves are unchanged.
- Tests: `tests/bookWave.test.js`.
- **SWAP over BACK** (Tokin, Dec 30: "put the swap button to overlay size and shape over the back button behind"): a card opened from the collection puts SWAP (and a tester's RETURN TO VAULT) exactly over the collection's BACK: the same middle, width, height and corners (`cover` from `cardBook.showDetail`, `GB.Button`'s new `size`), with an opaque pill under it so BACK never shows through. It shows and hides with the card as before.
