/* Keyboard pin for a panel docked at the bottom of the screen (the site's Ask Giddy drawer, liquidity/chat/site-panel.js).

   A phone keyboard covers the bottom of the page instead of shrinking it, so a fixed panel at the bottom has to be moved
   by hand to stay on top of it. Two browsers, two ways of telling where the keyboard is:

   1. Chrome on Android (and other browsers with the VirtualKeyboard API): left alone, Chrome shrinks the part of the page
      that can be seen and then scrolls it to bring the text box into view, so the panel was chasing two moves at once and
      ended up behind the keyboard or floating above it (Madden, Dec 25). While the pin runs it asks the browser to lay the
      keyboard over the page without moving anything (navigator.virtualKeyboard.overlaysContent) and reads the keyboard's
      own size from the browser (boundingRect, the geometrychange event). One number, nothing scrolls. Set back on stop().
   2. Everything else, the iPhone included: window.visualViewport, the part of the page that can still be seen. It ends
      where the keyboard starts, and while the keyboard is up the browser can slide it up and down the page. It is read on
      every change, at most once a frame, so the panel moves with it (the shared chat core's watchKeyboard waits for the
      keyboard to stop and moves once, which suits the game but trailed behind on the website).

   pinAboveKeyboard({ onChange, win }) -> { stop() }
     onChange({ covered, room, open }) runs straight away and on each change:
       covered  how many pixels at the bottom of the window are hidden (keyboard, or the browser sliding the view), 0 if none
       room     the height that can be seen, for a panel to fit itself into
       open     whether a keyboard looks to be up
     stop() ends it and reports nothing covered, so the panel can settle back. */

const KEYBOARD_PX = 120; // what can be seen is this much shorter than the window: a keyboard is up (the same rule as the core)

export function pinAboveKeyboard({ onChange, win = window } = {}) {
  if (!onChange) return { stop() {} };
  const vk = win.navigator?.virtualKeyboard;
  if (vk && "overlaysContent" in vk && "boundingRect" in vk) return pinToKeyboard(vk, onChange, win);
  if (win.visualViewport) return pinToVisibleArea(win.visualViewport, onChange, win);
  return { stop() {} };
}

// Reads at most once a frame, whatever fired; stop() removes every listener and reports nothing covered.
function watch(win, onChange, read, sources, done = () => {}) {
  let frame = 0, live = true;
  const run = () => { frame = 0; if (live) onChange(read()); };
  const ask = () => { if (!frame) frame = win.requestAnimationFrame(run); };
  for (const [target, type] of sources) target.addEventListener(type, ask);
  run();
  return {
    stop() {
      if (!live) return;
      live = false;
      if (frame) win.cancelAnimationFrame(frame);
      for (const [target, type] of sources) target.removeEventListener(type, ask);
      done();
      onChange({ covered: 0, room: win.innerHeight, open: false });
    },
  };
}

// 1. The keyboard's own size, with the page left where it is (Chrome on Android)
function pinToKeyboard(vk, onChange, win) {
  const before = vk.overlaysContent;
  vk.overlaysContent = true;
  const read = () => {
    const r = vk.boundingRect;
    const covered = r && r.height > 0 ? Math.max(0, Math.round(win.innerHeight - r.y)) : 0;
    return { covered, room: win.innerHeight - covered, open: covered > 0 };
  };
  // the window's own resize too: Chrome's address bar coming and going changes innerHeight without moving the keyboard
  return watch(win, onChange, read, [[vk, "geometrychange"], [win, "resize"]], () => { vk.overlaysContent = before; });
}

// 2. The part of the page that can be seen (the iPhone, and any browser without the keyboard API)
function pinToVisibleArea(vv, onChange, win) {
  const read = () => {
    // Pinch-zoomed in: the visible area is a magnified part of the page, not a keyboard; leave the panel where it is.
    if (Math.abs(vv.scale - 1) > 0.01) return { covered: 0, room: win.innerHeight, open: false };
    const covered = Math.max(0, Math.round(win.innerHeight - (vv.offsetTop + vv.height)));
    return { covered, room: Math.round(vv.height), open: win.innerHeight - vv.height > KEYBOARD_PX };
  };
  return watch(win, onChange, read, [[vv, "resize"], [vv, "scroll"]]);
}
