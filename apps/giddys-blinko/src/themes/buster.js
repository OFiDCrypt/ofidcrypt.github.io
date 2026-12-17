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
    stageHeight: 92,   // the boxing ring behind Buster, bottom-aligned to the ground
    ballName: 'glove',   // what the dropping item is called in this world (HUD, hint, events)
    ballPlural: 'Gloves',
    character: { name: 'Buster', blurb: 'Get the punching gloves to Buster' },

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
})(globalThis.GB = globalThis.GB || {});
