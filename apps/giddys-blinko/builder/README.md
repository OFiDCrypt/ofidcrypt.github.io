# Blinko level builder (internal testing)

A separate page for laying out levels: `apps/giddys-blinko/builder/index.html`. It is not linked from the game, and nothing it makes is saved to the game.

## What it does (first build)

- Place **shelves** (any length 60 to 180), **spinners** (spinning clockwise or anticlockwise at slow, medium or fast, or stationary), **spikes** (start left or right, speed, random start spot) and **crates** on the game's 360 x 640 screen. Drag to move, with a 4 px snap.
- **Themes** from the first build kit (asset sheets page 27): Giddy, Buster and Rex as they are today, plus Aurora, Sunset and Candy night. Each theme's shelf, spinner and spike look can be swapped.
- **Rules check** as you build (asset sheets pages 16 to 18): spinner sweeps never overlap, wall, sky and character-line gaps, spike lanes, shelf spacing, crates on long enough shelves, object limits, and no trapped pockets. A failing piece is outlined in red; tapping a problem selects it.
- **Test play** runs the level in the real game as a practice round, with nothing counted. It works even when a rule fails, after a warning, to see how it plays.
- **Save and open** on this device, **export and import** a file in the same shape as level 1 plus its theme, **undo**, **mirror** left to right, start from **level 1** or **empty**.

## Not in this build (each needs a game rules update in src/sim/ first, which changes replays)

Spinner sizes (S, L, XL), alternating spinners, varying spikes, a fixed angle for a stationary spinner (today it is random each round), building blocks, ball looping and the Plinko bonus round.

## How it is put together

- `js/loader.js` reads the script list from `../index.html` and loads the game's files in that order (so it never goes stale), then `js/kit.js`, `js/rules.js` and `js/app.js`.
- `js/kit.js`: the looks on offer, and a helper that turns a theme choice into a theme object the game already understands.
- `js/rules.js`: the placement rules; also used by `tests/builder.test.js`.
- `assets/`: the kit's pictures (WebP). Bar and spike pictures are drawn at 4 art pixels per game pixel (`CONFIG.art.objectArtScale`).

## The two game hooks

- `src/config.js`: `CONFIG.builder.enabled` (false shows a "switched off" note) and `CONFIG.art.objectArtScale`.
- `src/view/worldView.js`: a theme's own bar and spike pictures are drawn at 1/4. The game's own themes keep their drawn metal bars and spikes, so nothing changes for players.

## Removing it

Delete this `builder/` folder and `tests/builder.test.js`. The two hooks can stay; they do nothing without a theme that has bar or spike pictures.
