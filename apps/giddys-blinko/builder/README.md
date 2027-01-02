# Blinko level builder (internal testing)

A separate page for laying out levels: `apps/giddys-blinko/builder/index.html`. It is not linked from the game, and nothing it makes is saved to the game.

## What it does (first build)

- Place **shelves** (any length 60 to 180), **spinners** (spinning clockwise or anticlockwise at slow, medium or fast, or stationary), **spikes** (start left or right, speed, random start spot) and **crates** on the game's 360 x 640 screen. Drag to move, with a 4 px snap.
- **Themes** from the first build kit (asset sheets page 27): Giddy, Buster and Rex as they are today, plus Aurora, Sunset, Emerald, Deep sea, Candy night and Ringed planet. Each theme's shelf, spinner and spike look can be swapped.
- **Rules check** as you build (asset sheets pages 16 to 18): spinner sweeps never overlap, wall, sky and character-line gaps, spike lanes, shelf spacing, crates on long enough shelves, object limits, and no trapped pockets. A failing piece is outlined in red; tapping a problem selects it.
- **Test play** runs the level in the real game as a practice round, with nothing counted. It works even when a rule fails, after a warning, to see how it plays.
- **Save and open** on this device, **export and import** a file in the same shape as level 1 plus its theme, **undo**, **mirror** left to right, start from **level 1** or **empty**.

## Random, nubs and the ninth theme (Jan 2 2027)

- **Random** (tool row, `js/random.js`): a level made on this device, free, no server. It lays out 2 to 4 shelves (sometimes a nub) and 1 to 3 crates, retried until they pass, then adds 2 to 4 spinners and 0 to 2 spikes one at a time, keeping each only while every rule in `js/rules.js` still passes. So a random level always passes the rules check. Each press is a new level; Undo brings back the last one.
- **Nubs**: a shelf can be as short as 40. One shorter than 60 has to touch a side wall (rule "nub"). A crate still needs a shelf at least 80 long.
- **Ringed planet** theme (PAL-09, asset sheets page 12) with its wallpaper WP-06 and ground GR-09.
- The lopsided Crystal cluster spike (shape E) left the kit earlier on Jan 2; the seven shapes left are symmetrical, or turn evenly by design (shuriken, saw).

## Submit for review (Dec 29)

- A full-width **Submit for review** button under the tool row opens a small form in place (`js/submit.js`): which saved level is on the board, a short description, a difficulty from 1 to 10 and an optional email for a reply. The player's ID is sent for them.
- It only sends a **saved** level: when the board has unsaved changes it asks to Save, or to Open the saved level they mean, and a confirm names the level ("Submit Sky ladder?") before anything goes.
- The points engine keeps a frozen copy (`POST /v1/levels/submissions`, the engine's `src/levelSubmissions.js`). Who may send is the admin panel's World builder switch (testers today); 3 a day.
- Signing in: the builder starts its own engine session with the game's saved player key on this browser (`POST /v1/auth/player-key`). It never writes the game's storage or uses its refresh token, so a game open in another tab stays signed in.
- Reviewing: admin.giddys.ca/levels opens a level here as `builder/#review=<base64url JSON>` (`js/review.js`). The board shows it as sent, a line says it's a review, and the reviewer's own draft is left alone.

## Not in this build (each needs a game rules update in src/sim/ first, which changes replays)

Spinner sizes (S, L, XL), alternating spinners, varying spikes, a fixed angle for a stationary spinner (today it is random each round), building blocks, ball looping and the Plinko bonus round.

## How it is put together

- `js/loader.js` reads the script list from `../index.html` and loads the game's files in that order (so it never goes stale), then `js/kit.js`, `js/rules.js`, `js/random.js`, `js/app.js`, `js/review.js` and `js/submit.js`.
- `js/kit.js`: the looks on offer, and a helper that turns a theme choice into a theme object the game already understands.
- `js/rules.js`: the placement rules; also used by `tests/builder.test.js`.
- `js/random.js`: the Random level, built only from pieces that pass `js/rules.js`; also run by `tests/builder.test.js`.
- `assets/`: the kit's pictures (WebP). Bar and spike pictures are drawn at 4 art pixels per game pixel (`CONFIG.art.objectArtScale`).

## The two game hooks

- `src/config.js`: `CONFIG.builder.enabled` (false shows a "switched off" note) and `CONFIG.art.objectArtScale`.
- `src/view/worldView.js`: a theme's own bar and spike pictures are drawn at 1/4. The game's own themes keep their drawn metal bars and spikes, so nothing changes for players.

## Removing it

Delete this `builder/` folder and `tests/builder.test.js`. The two hooks can stay; they do nothing without a theme that has bar or spike pictures.

## Loading, asset previews and every look (147, Tokin Dec 30)

- "It takes 8-18 seconds to load", "Black screen hang before activity" (Android, web and app): js/loader.js asked for the game's ~130 files one
  after another, each only once the one before had run, so a phone waited for about 130 round trips. Now every file is asked for at once and
  they run in order (async = false), and Phaser starts downloading with the page (a preload link). Estimated: from 9-20 s to under 2 s on a phone.
- A loading screen shows from the first paint: the builder's own card shapes with the shared holo light pass (lq-loader--holo-pass,
  docs/Liquidity-loading-states.md), fading out as the builder fades in (240 ms each way).
- "Add asset preview", "don't collapse the theme styles hub": Swap looks is open by default. Each slot shows the look in use, larger, then every
  look as a picture to tap (spikes in an 8 x 8 grid, spinners and shelves scrolling sideways). Pictures load when scrolled to and fade in.
- "Include all proposed designs": all 16 spinners, 64 spikes (8 shapes x 8 colours) and 16 shelves from the asset sheets, and the Emerald and
  Deep sea themes. The Ringed planet theme stays out (he left it out on Dec 27).

## Loading screen and phones (Jan 1, Tokin)

- "The pink version of the liquidity UX logo ... as the splash ... with the word Blinko builder", and "not a natural indication that it's loading":
  the loading screen is now a splash: the Liquidity LQ mark in the builder's pink, BLINKO over a spaced-out BUILDER, and a progress bar with its
  percent and what is happening ("Loading the game files…", "Setting up the board…", "Ready"). The 147 holo light pass now runs over the mark;
  147's card-shape placeholders are gone. The mark is the game's splash mark (src/view/splash.js, MARK) recoloured: there is no pink logo file.
- `js/loading.js` (global `BlinkoBuilderLoading`) moves the bar: `js/loader.js` calls `progress(done, total)` after each game file has run (files
  fill the bar to 90 %), and `js/app.js` calls `done()` after the board's first frame (it used to lift the screen before anything was drawn).
  It stays up at least 700 ms so a fast load still shows the logo. Remove `js/loading.js` together with the `#loading` block in index.html.
- "Opens wide in a desktop view" on phones: since 147 the Swap looks rows (16 pictures side by side) made the phone's single `1fr` column
  about 1,470 px wide, so phones laid the page out that wide and zoomed out. The phone column is now `minmax(0,1fr)` with `min-width:0` on
  its cards, so the page is the phone's width and the look rows scroll sideways inside their card. The viewport tag was already right.
