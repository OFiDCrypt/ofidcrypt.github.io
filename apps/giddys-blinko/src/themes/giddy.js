/**
 * Theme: Giddy. Every swappable visual for this character lives here.
 * Replace a file under assets/themes/giddy/ with the real art (same name) and nothing else changes.
 * Slots are documented in themes/default.js.
 */
(function (GB) {
  'use strict';

  GB.themes = GB.themes || {};

  GB.themes.giddy = {
    id: 'giddy',
    version: 1,
    title: "Giddy's Blinko",
    ballName: 'ball',
    ballPlural: 'Bouncy balls',   // how the results screen names what she catches
    character: { name: 'Giddy', blurb: 'Get the bouncy balls to Giddy' },

    // Optional animated hero: one sheet of equal square frames (8 per row) cut into named clips.
    //   idle  - standing, blinking (menu, between rounds)
    //   move  - side-on walk pose while sliding (flipped for the other direction)
    //   reach - arm and glowing ball raised while a ball is falling toward her (plays once, holds)
    //   turnOut / turnIn - turning round through the front when she changes direction (optional)
    // The still hero.png stays as the fallback. yOffset nudges the feet onto the ground line.
    animations: {
      hero: {
        path: 'assets/themes/giddy/hero_sheet.webp', frameWidth: 256, frameHeight: 256, displaySize: 76, yOffset: -9,
        hand: { x: -106, y: -28 },   // where the raised hand is, in sheet pixels from the frame centre (arm-up side faces left)
        clips: {
          idle: { start: 0, end: 27, fps: 12, repeat: -1 },      // a glance and a blink, played forward then back so it loops with no ball in view
          move: { start: 28, end: 46, fps: 14, repeat: -1 },
          reach: { start: 47, end: 63, fps: 18, repeat: 0 },
          turnOut: { start: 64, end: 68, fps: 14, repeat: 0 },   // side-on -> facing front
          turnIn: { start: 69, end: 73, fps: 14, repeat: 0 },    // facing front -> side-on
        },
      },
    },

    colors: {
      background: '#3c126e',
      skyZone: 0xff80d5,
      skyZoneAlpha: 0.28,
      skyZoneLine: 0xffc2ec,
      ground: 0x461870,
      solid: 0x3a0d5c,        // bars and spikes
      hero: 0xffffff,
      hudText: '#ffffff',
      hintText: '#ffe0f5',
      menuDim: 0x2a0a4a,
      menuButton: '#d81b9a',
    },

    images: {
      ...GB.sharedImages,   // coins, cards, sheep and the chest are the same in every theme (see src/config.js)
      background: 'assets/themes/giddy/background.webp',
      skyZone: null,
      ground: 'assets/themes/giddy/ground.webp',
      stage: null,
      hero: 'assets/themes/giddy/hero.webp',
      avatar: 'assets/themes/giddy/avatar.webp',
      heroBase: null,
      ball: 'assets/themes/giddy/ball.webp',
      bar: null,
      platform: 'assets/themes/giddy/platform.webp',
      spike: null,
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
