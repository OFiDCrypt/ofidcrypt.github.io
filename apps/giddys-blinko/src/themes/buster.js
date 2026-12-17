/**
 * Theme: Buster. Every swappable visual for this character lives here.
 * Replace a file under assets/themes/buster/ with the real art (same name) and nothing else changes.
 * Slots are documented in themes/default.js.
 */
(function (GB) {
  'use strict';

  GB.themes = GB.themes || {};

  GB.themes.buster = {
    id: 'buster',
    version: 1,
    locked: true,   // coming soon: shown with a lock on the character select, cannot be started yet (remove this line to unlock)
    title: "Giddy's Blinko",
    stageHeight: 62,   // the boxing ring behind Buster, bottom-aligned to the ground
    ballName: 'glove',   // what the dropping item is called in this world (HUD, hint, events)
    ballPlural: 'Gloves',
    character: { name: 'Buster', blurb: 'Get the punching gloves to Buster' },

    // Buster's animated hero (cut from his video; see the README, "Buster's animation"). Same sheet layout as Giddy's: 256-pixel frames, 8 per row.
    // He is the tallest of the three: his standing height is about 1.2 times Giddy's at the same frame size (shown at displaySize 99, 1.35 times the first size I tried, so his head clears the spinning bars).
    animations: {
      hero: {
        path: 'assets/themes/buster/hero_sheet.png', frameWidth: 256, frameHeight: 256, displaySize: 99, yOffset: -20,
        hand: { x: -64, y: -104 },   // his raised glove, in sheet pixels from the frame centre (the arm-up side faces left)
        clips: {
          idle: { start: 0, end: 27, fps: 12, repeat: -1 },      // standing, breathing; played forward then back so it loops
          move: { start: 28, end: 43, fps: 14, repeat: -1 },     // side-on walk (faces left; flipped for the other way)
          reach: { start: 44, end: 58, fps: 18, repeat: 0 },     // the glove goes up and holds
          turnOut: { start: 68, end: 76, fps: 14, repeat: 0 },   // side-on -> facing front
          turnIn: { start: 59, end: 67, fps: 14, repeat: 0 },    // facing front -> side-on
        },
      },
    },

    colors: {
      background: '#1a0f3d',
      skyZone: 0xb18cff,
      skyZoneAlpha: 0.28,
      skyZoneLine: 0xe0ccff,
      ground: 0x22164a,
      solid: 0x2a1a55,        // bars and spikes
      hero: 0xffffff,
      hudText: '#ffffff',
      hintText: '#e6dcff',
      menuDim: 0x120a2e,
      menuButton: '#7e57c2',
    },

    images: {
      ...GB.sharedImages,   // coins, cards, sheep and the chest are the same in every theme (see src/config.js)
      background: 'assets/themes/buster/background.png',
      skyZone: null,
      ground: 'assets/themes/buster/ground.png',
      stage: 'assets/themes/buster/stage.png',
      hero: 'assets/themes/buster/avatar.png',
      avatar: 'assets/themes/buster/avatar.png',
      heroBase: null,
      ball: 'assets/themes/buster/glove.png',
      bar: null,
      platform: 'assets/themes/buster/platform.png',
      spike: null,
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
