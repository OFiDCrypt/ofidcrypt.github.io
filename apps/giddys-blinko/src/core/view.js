/**
 * VIEW SIZE: how tall the picture is on this screen. The playfield is always GB.CONFIG.width x GB.CONFIG.height game units (360 x 640), and
 * nothing in it is ever stretched. A taller screen (most phones now are 19.5:9) gets EXTRA height above the playfield, filled with more of the
 * backdrop and more sky to tap in; a wider screen simply gets bars at the sides. The playfield stays anchored to the bottom, so the ground
 * is always at the bottom of the screen. World y = 0 is the top of the playfield; the visible top is at world y = -extra.
 * Pure arithmetic (no Phaser, no DOM), so it is easy to test.
 */
(function (GB) {
  'use strict';

  const View = {
    extra: 0,   // game units added above the playfield (0 .. CONFIG.view.maxExtra)
    inset: 0,   // game units at the very top the phone's notch or status bar covers (the score bar sits below it)
    sky: 0,   // the tap area's height in game units from the top of the screen: 0 = automatic, otherwise a preset or where the player dragged the line
    insetBottom: 0,   // game units at the very bottom the home indicator covers (installed app / full screen only; 0 in a browser)

    /** Total visible height in game units. */
    get height() { return GB.CONFIG.height + View.extra; },

    /** Work out the extra height for a container `pixelWidth` x `pixelHeight` pixels. Returns true when it changed. */
    fit(pixelWidth, pixelHeight) {
      const { width, height, view } = GB.CONFIG;
      const before = View.extra;
      const want = pixelWidth > 0 && pixelHeight > 0 ? (width * pixelHeight) / pixelWidth : height;   // the height that fills this container exactly
      View.extra = GB.clamp(Math.round(want - height), 0, view.maxExtra);
      return View.extra !== before;
    },

    /** Remember the notch height: `px` screen pixels on a container `pixelWidth` wide. Returns true when it changed. */
    setInset(px, pixelWidth) {
      const before = View.inset;
      View.inset = px > 0 && pixelWidth > 0 ? Math.round((px * GB.CONFIG.width) / pixelWidth) : 0;
      return View.inset !== before;
    },

    /** Remember the home-indicator height the same way. Returns true when it changed. */
    setInsetBottom(px, pixelWidth) {
      const before = View.insetBottom;
      View.insetBottom = px > 0 && pixelWidth > 0 ? Math.round((px * GB.CONFIG.width) / pixelWidth) : 0;
      return View.insetBottom !== before;
    },

    /** How far the home screen's top strip moves from where the centred menu puts it, so it hugs the top of the usable screen (just below a notch). */
    topEdgeShift() { return View.inset - View.extra / 2; },

    /** The title lifts a little (most of the way the top strip moves, at most 16 units) in a full-screen or installed app, so it sits clear above the sky line. A browser tab is unchanged. */
    titleLift() { return View.inset > 0 || View.insetBottom > 0 ? Math.max(-16, Math.round(View.topEdgeShift() * 0.6)) : 0; },

    /** The same for the bottom block (best time and score): it stays on the playfield, just above the ground line, as on a normal screen. */
    bottomEdgeShift() { return View.extra / 2; },

    /** The hint line sits under the ground line. Over a home indicator it moves up a little (at most 12 units) so it stays inside the ground strip, clear of the indicator. */
    hintLift() { return -Math.min(Math.round(View.insetBottom * 0.4), 12); },

    /** Height of the tap-to-drop area on this screen: the saved choice, or automatic (the normal height plus a little of a tall screen's extra). */
    zone() {
      const { layout, view } = GB.CONFIG, most = layout.skyHeight + View.extra;
      const want = View.sky > 0 ? View.sky : layout.skyHeight + Math.min(View.extra, view.sky.autoExtra);
      return GB.clamp(want, Math.min(view.sky.min + View.inset, most), most);   // the highest the line goes is under the scoreboard and card tray with the same gap as above them (below a notch if there is one)
    },

    /** The world y of the line under the tap area (never lower than the game's own limit, so a drop is always valid in the simulation). */
    line() { return -View.extra + View.zone(); },

    /** The world y of the top of the usable screen (below the notch): where the score bar starts. */
    top() { return -View.extra + View.inset; },

    /** The world y the camera centres on, so the playfield sits at the bottom and the extra shows above it. */
    centerY() { return GB.CONFIG.height - View.height / 2; },

    /** How far screens built for the 640-high playfield (menu, panels) are lifted so they sit in the middle of a taller picture. */
    shift() { return -View.extra / 2; },

    /** A tap at canvas pixel y (at `res` pixels per game unit) as a world y. */
    toWorldY(canvasY, res = 1) { return canvasY / res - View.extra; },
  };

  GB.View = View;
})(globalThis.GBlinko = globalThis.GBlinko || {});
