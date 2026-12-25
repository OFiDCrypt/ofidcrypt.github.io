/* Keyboard pin for a panel docked at the bottom of the screen (the site's Ask Giddy drawer, liquidity/chat/site-panel.js).

   A phone keyboard covers the bottom of the page instead of shrinking it (iPhone Safari, Chrome on Android). The part of the
   page that can still be seen is window.visualViewport: it ends where the keyboard starts, and while the keyboard is up the
   browser can slide it up and down the page. A fixed panel stays put on the page, so it has to be moved by hand to stay on
   top of the keyboard.

   The shared chat core's watchKeyboard (apps/giddys-blinko/src/chat/chatCore.js) waits for the keyboard to stop moving and
   then moves the panel once. That suits the game, but on the website the view keeps sliding while the keyboard is up, so the
   drawer trailed behind and then jumped: the flicker Madden saw (Dec 25). This pin instead reads the visible area on every
   change, at most once a frame, so the drawer moves with it.

   pinAboveKeyboard({ onChange, win }) -> { stop() }
     onChange({ covered, room, open }) runs straight away and on each change:
       covered  how many pixels at the bottom of the window are hidden (keyboard, or the browser sliding the view), 0 if none
       room     the height that can be seen, for a panel to fit itself into
       open     whether a keyboard looks to be up (what can be seen is much shorter than the window)
     stop() ends it and reports nothing covered, so the panel can settle back. */

const KEYBOARD_PX = 120; // what can be seen is this much shorter than the window: a keyboard is up (the same rule as the core)

export function pinAboveKeyboard({ onChange, win = window } = {}) {
  const vv = win.visualViewport;
  if (!vv || !onChange) return { stop() {} };
  let frame = 0, live = true;
  const read = () => {
    frame = 0;
    if (!live) return;
    // Pinch-zoomed in: the visible area is a magnified part of the page, not a keyboard; leave the panel where it is.
    if (Math.abs(vv.scale - 1) > 0.01) { onChange({ covered: 0, room: win.innerHeight, open: false }); return; }
    const covered = Math.max(0, Math.round(win.innerHeight - (vv.offsetTop + vv.height)));
    onChange({ covered, room: Math.round(vv.height), open: win.innerHeight - vv.height > KEYBOARD_PX });
  };
  const ask = () => { if (!frame) frame = win.requestAnimationFrame(read); };
  vv.addEventListener("resize", ask);
  vv.addEventListener("scroll", ask);
  read();
  return {
    stop() {
      if (!live) return;
      live = false;
      if (frame) win.cancelAnimationFrame(frame);
      vv.removeEventListener("resize", ask);
      vv.removeEventListener("scroll", ask);
      onChange({ covered: 0, room: win.innerHeight, open: false });
    },
  };
}
