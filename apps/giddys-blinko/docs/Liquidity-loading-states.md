# Liquidity loading states

The shared way every Liquidity UI app shows that something is still loading. Tokin, Dec 23: "these kind of design ideas will need to be implemented later throughout the liquidity UI platform ... Organize them properly", and "mark them up appropriately so we can create more classes these are the first two".

Code: `src/liquidity/loading.js` (global `LiquidityLoading`, no app names in it). Giddy's Blinko is the first user. Trip Sheet and the site can take the same file (the Phaser parts are skipped on a page without Phaser) or follow the CSS below with the same names and timings.

## The pattern

- **One base, one variant per type.** A loader type is named by what it looks like, never by the app: `spinner`, `holo-pass`. In code each type is a class that extends `LiquidityLoading.phaser.Loader`; in HTML it is the class pair `lq-loader lq-loader--<type>`.
- **A registry.** `LiquidityLoading.phaser.create(type, scene, options)` makes one; `LiquidityLoading.phaser.register(type, Class)` adds a type. A new effect is one more class and one more name, nothing else changes.
- **Apps pick a type through a thin hook.** The app passes its own drawing, colours (its theme tokens, so light and dark both work), its motion switch and its pace (Lite mode). The module owns the timing and the motion.
- **Mirrored.** A value and its loading look swap in one crossover: the old one fades out by half way, the change is made there, the new one fades in (`LiquidityLoading.mix`). Showing and hiding take the same time.
- **Respects the switches.** Motion effects off: no turning, no light pass, swaps happen at once. A shimmer setting that is off (Blinko's Lite mode Card shimmer OFF): the holo pass rests, the placeholder alone shows it is loading; CALM moves it slower.
- **Arrivals ease in.** What loaded fades up from 8 px below, items 30 ms apart (`LiquidityLoading.phaser.reveal`), the same as chat lines arriving.
- **A plug-in.** Every app checks for `LiquidityLoading` and otherwise shows the result at once, as before.

## Timings (`LiquidityLoading.TIMING`)

| Name | ms | Use |
|---|---|---|
| swapMs | 240 | crossover between a value and its loading look (half each way) |
| turnMs | 900 | one turn of a spinner (linear, repeating) |
| passMs | 1100 | one holo light pass across the area (1.5x when the pace is calm) |
| restMs | 260 | pause between passes |
| revealMs | 260 | what arrived fades up |
| risePx | 8 | ...from this far below |
| staggerMs | 30 | each next item later |

## Types so far

### `spinner` (`.lq-loader--spinner`)
A turning icon that stands in for a value while it loads. Blinko: the CARDS button's count (it read 0/8 while an account's cards were loading) shows Trip Sheet's two-arrow refresh icon turning instead (`GB.ui.refreshArrows`, the same drawing as the footer card's update arrows), in the label's own colours, then the real count fades back. The host says when: `game.setSyncing(true/false)` (the points engine host calls it from the start of a sign-in until the account's numbers arrive, at most 15 s).

DOM: an inline-block box the size of the value, holding the app's own icon (Trip Sheet: its refresh arrows SVG); `animation: lq-turn 900ms linear infinite`; the value and the box cross over with `opacity` over 120 ms each side. `@media (prefers-reduced-motion: reduce)` and the app's motion switch: no animation.

### `holo-pass` (`.lq-loader--holo-pass`)
A faint holo light (the card holo strip's pink `255,130,205`, blue `120,200,255` and green `140,255,195`, with a thin white glint) sweeps left to right over placeholder rows drawn in the app's own card shapes, fading in and out at the edges so it never shows outside the area. Blinko: the leaderboard shows placeholder rows (rank, picture, name and score shapes in the muted token at low strength) with the pass over them, then the real rows ease in.

DOM: placeholder rows in the app's card style; an absolutely positioned `::after` with a slanted linear gradient of the three colours (`115deg`, transparent, 0.10, 0.22 at the middle, 0.10, transparent), `mix-blend-mode: screen`, `animation: lq-pass 1100ms ease-in-out 260ms infinite` moving it from `-45%` to `100%`; the box clips it (`overflow: hidden`).

## Adding a type

1. Write a class that extends `LiquidityLoading.phaser.Loader` (its constructor gets `scene, options`; use `this.motion()` and `this.pace()`), give it the timing from `TIMING`.
2. `LiquidityLoading.phaser.register('<type>', Class)` (or add it to the list in the file).
3. Add `.lq-loader--<type>` here with its DOM recipe.
