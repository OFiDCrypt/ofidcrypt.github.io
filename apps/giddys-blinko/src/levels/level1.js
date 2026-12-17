/**
 * Level layout: where the static and moving objects sit.
 * A new level is a new file with the same shape; no class changes needed.
 * Bump `version` whenever a change would alter how a round plays out.
 */
(function (GB) {
  'use strict';

  GB.levels = GB.levels || {};

  GB.levels.level1 = {
    id: 'level1',
    version: 15,

    // Static horizontal planes the balls bounce off. Ones touching a side wall roll balls toward the free end.
    platforms: [
      { x: 55, y: 300, w: 110, h: 14 },
      { x: 305, y: 382, w: 110, h: 14 },
      { x: 60, y: 470, w: 120, h: 14 },
    ],

    // Treasure chests sit on a platform (by index), offset from its centre.
    chests: [
      { platform: 0, offsetX: 30 },
      { platform: 1, offsetX: 5 },
    ],

    // Spare spots (optional): a BACKUP only. When a chest's time is up and its own spot is blocked (a Bahbreh of any kind is on that platform,
    // or another chest is there) it appears on the first free spare spot instead, so it still returns on time. `releases` names what a sheep chest
    // lets out there: the lower-left shelf releases a Bahteh, the flying kind.
    spareChests: [
      { platform: 2, offsetX: 20, releases: 'bahteh' },
    ],

    // Pivoting bars that bounce balls. spin = radians per second (sign = direction).
    bars: [
      { x: 190, y: 250, spin: 1.2 },
      { x: 150, y: 350, spin: -1.5 },
      { x: 230, y: 470, spin: 1.8 },
    ],

    // Moving hazards that pop any ball they touch. speed = pixels per second (sign = start direction). randomStart: true starts each round at a random spot along the path (x is then only a fallback), seeded so a replay agrees.
    spikes: [
      { x: 40, y: 215, speed: 70, randomStart: true },
      { x: 320, y: 420, speed: -55, randomStart: true },
    ],
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
