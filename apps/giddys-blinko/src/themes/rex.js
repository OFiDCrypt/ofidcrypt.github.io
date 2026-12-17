/**
 * Theme: Rex. Every swappable visual for this character lives here.
 * Replace a file under assets/themes/rex/ with the real art (same name) and nothing else changes.
 * Slots are documented in themes/default.js.
 */
(function (GB) {
  'use strict';

  GB.themes = GB.themes || {};

  GB.themes.rex = {
    id: 'rex',
    locked: true,   // coming soon: shown with a lock on the character select, cannot be started yet (remove this line to unlock)
    version: 1,
    title: "Giddy's Blinko",
    stageHeight: 100,  // the bronze rail behind Rex
    ballName: 'bulb',
    ballPlural: 'Bulbs',
    character: { name: 'Rex', blurb: 'Get the glowing bulbs to Rex' },

    colors: {
      background: '#2a0606',
      skyZone: 0xff7043,
      skyZoneAlpha: 0.28,
      skyZoneLine: 0xffb199,
      ground: 0x3a2c24,
      solid: 0x2b0b0b,        // bars and spikes
      hero: 0xffffff,
      hudText: '#fff3e0',
      hintText: '#ffd9c2',
      menuDim: 0x1a0303,
      menuButton: '#c62828',
    },

    images: {
      ...GB.sharedImages,   // coins, cards, sheep and the chest are the same in every theme (see src/config.js)
      background: 'assets/themes/rex/background.png',
      skyZone: null,
      ground: 'assets/themes/rex/ground.png',
      stage: 'assets/themes/rex/stage.png',
      hero: 'assets/themes/rex/avatar.png',
      avatar: 'assets/themes/rex/avatar.png',
      heroBase: 'assets/themes/rex/turntable.png',
      ball: 'assets/themes/rex/bulb.png',
      bar: null,
      platform: 'assets/themes/rex/platform.png',
      spike: null,
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
