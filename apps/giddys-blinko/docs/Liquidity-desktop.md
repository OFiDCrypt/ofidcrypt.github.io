# Liquidity desktop (shared)

Shared module: `src/liquidity/desktop.js` (`LiquidityDesktop`). No app words or ids in it. Blinko's part: `src/desktopPlay.js` and `CONFIG.desktop`.
Asked for by Tokin, Dec 26: "Start the desktop pass"; "looks a bit shit at the moment" on a computer.

## When it runs
`computer(win)`: `(hover: hover) and (pointer: fine)` matches and the page is not a phone app's own web view (Capacitor). Phones and the store
apps never take this path. An app turns it off with its own switch (Blinko: `CONFIG.desktop.enabled = false`), or by removing both files.

## What it does
- **Sharpness**: `res({ boxW, boxH, unitsW, unitsH, dpr, max })` draws the canvas at the size it is shown. Before, a 1x monitor drew a
  360-unit-wide app 360 pixels wide and stretched it 1.5 to 2 times. Lite mode's Sharpness setting still caps it.
- **Sides**: `sides(doc, el, { blur, dim, fadeMs })` fills the space beside the centred app with its scene, blurred and dimmed, behind the app.
  `show(image, color)` crossfades only once the picture has loaded (nothing pops in). Only on the app's own page (the element fills the window).
- **Keys**: `keys(win, onKey)` hands Space, Enter and the arrows to the app; held keys, typing and open dialogs (aria-modal) keep theirs.
- **Words**: `wording(pairs)` swaps touch words for computer words ("Tap the sky" -> "Click the sky", "This phone only" -> "This device only").

## Blinko's keys
Home: Space or Enter = START (same as the button), left and right arrows = character. Round: Space or Enter drops a ball where the mouse is
(the middle of the sky if the mouse hasn't been over the game). Results: Space or Enter moves on. Esc closes a drawer (as before).
