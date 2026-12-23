/**
 * Theme: every swappable visual in one place.
 *
 * `images` maps a named slot to a file. Leave a slot as null and a plain
 * placeholder is drawn instead, so a theme can be built up piece by piece.
 *
 * Slots: background, skyZone, ground (strip along the bottom), hero (the character), avatar (menu portrait),
 * heroBase (optional: a disc under the hero that turns as it moves, e.g. Rex's wheel), ball, bar, platform (the
 * horizontal shelves), spike, coinCadg, coinGiddy, chest, shadow (null = the shared shadow).
 * Optional: ballName (what the dropping item is called: ball, bulb, glove), ballPlural (the results screen's name for them), character { name, blurb } for the character-select screen; colors.skyZoneAlpha.
 */
(function (GB) {
  'use strict';

  GB.themes = GB.themes || {};

  GB.themes.default = {
    id: 'default',
    version: 1,
    title: 'Ball Drop',
    ballName: 'ball',
    ballPlural: 'Balls',
    music: null,   // reserved: a looping track in assets/audio/music/ (not played yet)

    colors: {
      background: '#8fd3ff',
      skyZone: 0xffe082,
      skyZoneLine: 0xf9a825,
      ground: 0x6d4c41,
      solid: 0x111111,       // bars, platforms and spikes
      hero: 0x2e7d32,
      hudText: '#222222',
      hintText: '#444444',
      menuDim: 0x0d1b2a,
      menuButton: '#2e7d32',
    },

    images: {
      ...GB.sharedImages,   // coins, cards, sheep and the chest are the same in every theme (see src/config.js)
      background: null,
      skyZone: null,
      ground: null,
      stage: null,
      hero: null,
      avatar: null,
      heroBase: null,
      ball: 'assets/shared/items/ball_main.webp',
      bar: null,
      platform: null,
      spike: null,
      shadow: null,        // null = the shared shadow in assets/shared/
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
