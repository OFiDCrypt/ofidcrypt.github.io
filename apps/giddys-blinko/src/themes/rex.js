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
    version: 1,
    title: "Giddy's Blinko",
    stageHeight: 100,  // the bronze rail behind Rex
    ballName: 'bulb',
    ballPlural: 'Bulbs',
    character: { name: 'Rex', blurb: 'Get the glowing bulbs to Rex' },

    // Rex and his wooden turntable are one animated picture (cut from the turntable videos): the turntable slides along the rail turning one way
    // while Rex walks side-on on it holding his bulb (the long walk plays straight through; the picture is flipped for the other direction, as with
    // the other characters), and he faces the camera with the bulb lifted when a bulb is falling toward him. Cells are 224 x 368 (18 per row).
    animations: {
      hero: {
        path: 'assets/themes/rex/hero_sheet.webp', frameWidth: 224, frameHeight: 368, displaySize: 61, yOffset: -17,
        frontStart: true,   // stands front-on on the home screen and slides off facing front, turning into his walk at the first rope
        hand: { x: -81, y: -106 },   // the raised bulb, in sheet pixels from the frame centre (arm-up side faces left)
        clips: {
          idle: { start: 0, end: 17, fps: 10, repeat: -1 },      // facing front, blinking (played forward then back)
          move: { start: 18, end: 43, fps: 12, repeat: -1 },    // side-on walk over the turning turntable, looping
          reach: { start: 44, end: 59, fps: 16, repeat: 0 },   // facing front, bulb lifted beside his head, holds
          turnOut: { start: 60, end: 76, fps: 16, repeat: 0 }, // walking -> facing front
          turnIn: { start: 77, end: 93, fps: 16, repeat: 0 },  // facing front -> walking (he faces right, flipped for left)
        },
      },
    },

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
      background: 'assets/themes/rex/background.webp',
      skyZone: null,
      ground: 'assets/themes/rex/ground.webp',
      stage: 'assets/themes/rex/stage.webp',
      hero: 'assets/themes/rex/avatar.webp',
      avatar: 'assets/themes/rex/avatar.webp',
      heroBase: null,   // the turntable is part of the animated hero now (turntable.png stays as the fallback picture)
      ball: 'assets/themes/rex/bulb.webp',
      bar: null,
      platform: 'assets/themes/rex/platform.webp',
      spike: null,
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
