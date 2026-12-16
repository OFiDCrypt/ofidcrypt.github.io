# Giddy's Blinko

A 2D tap game in plain HTML, CSS and JavaScript on Phaser. No build step. Tap the sky zone to drop a ball; the character at the bottom slides left and right on its own. Catch 30 balls to win; lose after 10 are popped by spiked blocks or the Armoured Bahbreh. Crates release a burst of balls (they count too), coins, a card or a sheep. The two numbers are placeholders in `CONFIG.rules`; `CONFIG.difficulty` makes the bars spin faster and sheep likelier as the catch count rises.

Run the tests with `npm test` (Node 18 or newer, no packages to install).

## Design in one paragraph

The rules live in a **simulation** (`src/sim/`) that has no Phaser and no browser code. A **view** (`src/view/`) draws it. Because the simulation is deterministic (fixed time step, seeded random numbers, no device-dependent maths), a round is fully decided by `(level, seed, list of drops)`. A server can load the same simulation in Node, replay that, and check the result a phone claims before awarding points.

## Folder layout

| Path | Purpose |
| --- | --- |
| `index.html` | Standalone page and script load order |
| `src/config.js` | Rules, physics tuning, layout numbers, fixed step |
| `src/levels/level1.js` | Where platforms, bars, spikes and chests sit (versioned) |
| `src/themes/` | One file per character (`buster`, `rex`, `giddy`) plus `default`: colours, title and the image for each named slot (versioned) |
| `src/sim/scoring.js` | Points: balls, coins, cards and the time bonus (pure, so the server gets the same answer) |
| `src/sim/difficulty.js` | How hard the round is at a given catch count (pure) |
| `src/core/` | `validate` (checks themes and levels), `platform` (the host adapter), `storage` (best time, cards, settings and this device's rounds, kept per account), `localLeaderboard`, `motion` (the motion switch) |
| `src/sim/` | `World` (the rules), entity classes, `Rng`, `FixedStepper`, `rewards`, `Replay`. **No Phaser.** |
| `src/view/` | Drawing only, one class per file: `WorldView` (scenery, balls, coins, chests), `HeroView` (the character sprite, turntable, shadow), `HeroAnimator` (which clip she plays), `HeroShadow`, `LoseOutro` (the zoom after losing), `Backdrop`, `Hud`, `MenuOverlay`, `CardBook`, `Banner`, `Effects` (glow, confetti, flips), `ui.js` (sharp text, `Button` and the shared button styles), `TextureFactory` (placeholders) |
| `src/scenes/gameScene.js` | Menu / play / end screens and the frame loop |
| `src/host.js` | `GiddysBlinko.mount()`: the API other apps use |
| `tests/` | Unit and scene tests (`node --test`) |
| `assets/` | `shared/items` (ball, chest), `shared/coins`, `shared/shadow.png`: used by every theme. `cards/` and `sheep/`: collectable cards and the sheep. `themes/<id>/`: one folder per character. `audio/music` and `audio/sfx`: reserved for later (each has a README). Art every theme shares is listed once in `GB.sharedImages` (`src/config.js`); a theme only names its own art |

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
| `ball_caught` | `ballId`, `caught` |
| `ball_popped` | `ballId`, `lost` |
| `chest_opening` | `chestId` |
| `chest_revealed` | `chestId`, `outcome` |
| `coin_collected` | `coinId`, `kind`, `symbol` (CADG gold or GIDDY silver), `points` (that kind's value) |
| `chest_respawned` | `chestId` (an opened chest returns after `CONFIG.chest.respawnSeconds`) |
| `round_ended` | `status` (`won`/`lost`), `caught`, `lost`, `coins`, `coinPoints`, `timeBonus`, `points`, `ticks`, `elapsed`, `replay` |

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

- **Cards:** a chest can drop a collectable card (`CONFIG.card.kinds`: Bahbreh, Armoured Bahbreh, King Laine). It falls, the hero collects it, and it flips face up at the top right. Each card scores its own `points` (its Power, as a placeholder) and fires `card_collected`. Art is in `assets/cards/`; `cardBack` is an optional theme slot for a custom back.
- **Card collection:** the main menu has a CARDS button (shows how many different cards are owned). The collection screen shows owned cards with a count and unowned ones face down; tap an owned card to see it large. Cards are saved the moment they are caught, even if the round is lost. Default storage is the browser (`gb_cards`); a host can pass `storage.getCards()` / `storage.addCard(id)` to keep them on a server. What cards are *for* is undecided; today each one scores its points.
- **Sheep:** a chest can release a sheep (Bahbreh, or the Armoured Bahbreh). It walks back and forth on its platform, jumps at random and spins in the air; balls bounce off Bahbreh like a moving hurdle, and Armoured Bahbreh pops any ball that touches it (counts as lost, like a spike; `ball_popped` has `by: 'spike' | 'iron'`). At most `CONFIG.sheep.max` at once, each leaves after `lifeSeconds`. Art: `assets/sheep/` (placeholder discs cropped from the cards; send cut-outs). Events: `sheep_spawned`, `sheep_left`.
- **Stage:** optional `stage` image drawn along the bottom behind the hero (Buster's boxing ring, Rex's mine rail); `theme.stageHeight` sets its height.
- **Coins roll:** coins roll along the ground like wheels, turning at the rate they travel, then settle (`CONFIG.coin.rollFriction`).

## Points

Every ball caught, from the sky or from a crate, is a **bouncy ball** (EXPB, the multicolour ball) worth `CONFIG.scoring.ballPoints` (10). Coins pay their own points in `CONFIG.coin.kinds`: gold coin (CADG) 100 and silver coin (GIDDY) 50, with gold the rare one. Each coin a crate gives is rolled on its own, so a crate can give gold and silver together. The gold chance (`CONFIG.coin.mix`, default 15%, kept between 5% and 40%) rises when the player is behind (more popped than caught, as a share of the targets) and falls when they are ahead, which is the lever for tuning the win/loss ratio (`World.goldChance()`). A caught card adds its own value (`CONFIG.card.kinds[].points`), so card points are the total of the cards' values. A win also pays a time bonus (`CONFIG.scoring.timeBonus`). `summary().points` = ball points + coin points + card points + time bonus; the server's `Replay.verify` rejects a different claimed `points`. All values are placeholders.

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
- **Lose, plain:** with "Animated game over" switched off in Settings, losing goes straight to the full results panel (`Banner`) with no zoom.
- **Win:** she holds the ball up while rainbow (EXPB colour) confetti falls (`Effects.confetti`).
- **Shadow:** every character shares `assets/shared/shadow.png`; a theme can override it with its own `images.shadow`.

## Home screen, settings, profile and leaderboard

- The home screen has a slim top bar (`MenuTopBar`): the player's picture and name on the left (a guest silhouette and "Guest" until an account is connected), a leaderboard button and a settings gear on the right.
- **Settings** (`SettingsScreen`): a list of switches. For now one: *Animated game over*. Add a switch with one line in `ROWS` plus a default in `CONFIG.settingsDefaults`. Saved through the host's `storage.getSettings / setSettings`, or the browser if the host gives none.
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
| Splash, then start screen | `src/view/splash.js`, `CONFIG.splash` | LIQUIDITY / UX GAMES intro (LQ tile), then sponsor slides, over the game while it loads. Tap skips. `mount(el, { splash: false })` turns it off; `sponsors: [{ name, image }]` adds sponsors. |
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
| Menu | button taps, swiping characters, a card turning in the card book | Tick, swish and paper flip. Own switch (`menuSounds`). |
| Round over | win or lose | A rising fanfare, or a gentle comical "wah wah wah". |
| Sky tap | a ball is dropped | A soft, quiet blip. |

Settings (Settings screen, saved with the other settings): `soundEffects` (on/off), `menuSounds` (on/off), `sheepSounds` (on/off), `volume` (LOW 0.3, MED 0.65, HIGH 1). A host can pass its own values through `getSettings`. To change a sound, edit its method in `sound.js`; to add one, add a method and call it from `WorldView.onEvent`.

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
- **Known gaps (nothing lost, but not swappable yet):** sound effects are made in code (`sound.js`), so a theme cannot swap them yet. Recorded files are reserved in `assets/audio/sfx/` but not wired. The Settings rows are a fixed list in `settingsScreen.js`, and a new art slot needs adding to the `SLOTS` list in `validate.js` and a placeholder in `textureFactory.js`.

## Phaser is kept in this folder (Dec 16, 2026)

Phaser 3.80.1 is stored in `vendor/phaser/phaser.min.js`, with its MIT licence in `vendor/phaser/LICENSE.md`, instead of loading from cdnjs. The game then loads even when that site is down, and no outside site sees a player's IP address. The file is the unchanged `dist/phaser.min.js` from the official npm package `phaser@3.80.1` (package integrity checked against the npm registry). Phaser is the game's only library and is used only by `src/view/` and the scene; `src/sim/` stays Phaser-free. To upgrade, replace both files with the same files from a newer official release and run the tests.
