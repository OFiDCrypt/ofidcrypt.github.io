/**
 * Giddy's Blinko inside the iOS and Android apps only: starts src/main.js once the secure store has been read (native/secure-store.js),
 * so the points engine host finds the saved account at its first look. mobile/build-www.js puts this file where the website's
 * `<script src="src/main.js">` tag was. secure-store.js gives up after a few seconds, so the game always starts.
 */
(function (root) {
  'use strict';
  let started = false;
  function start() {
    if (started) return;
    started = true;
    const s = document.createElement('script');
    s.src = 'src/main.js';
    s.async = false;
    document.body.appendChild(s);
  }
  const ready = root.BlinkoSecure && root.BlinkoSecure.ready;
  if (ready && typeof ready.then === 'function') ready.then(start, start); else start();
})(window);
