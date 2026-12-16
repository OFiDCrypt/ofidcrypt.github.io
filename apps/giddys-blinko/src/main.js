/** Standalone page: mount the game full-screen with the three characters. Other apps call GiddysBlinko.mount() themselves. */
(function () {
  'use strict';

  GiddysBlinko.mount(document.getElementById('game'), { themes: ['buster', 'rex', 'giddy'], theme: 'buster', level: 'level1' });
})();
