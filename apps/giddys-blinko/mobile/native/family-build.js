/**
 * The store apps' family version (Dec 30, Madden: the Blinko Play app's target age includes children, so Google Play's Families
 * policy applies). Loaded by mobile/www/index.html only (mobile/build-www.js), after the game's files and before native/start-game.js
 * starts src/main.js, so the game starts as the family version. What it changes is all listed in src/familyMode.js.
 * The website never loads this file. To build an app without it: BLINKO_FAMILY=0 npm run sync.
 */
(function () {
  'use strict';
  var GB = window.GBlinko;
  if (GB && GB.Family) GB.Family.turnOn();
})();
