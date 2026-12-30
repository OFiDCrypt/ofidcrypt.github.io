/**
 * Loads the game's files for the level builder, in the same order as the game page (../index.html), then the builder's own files.
 * Reading the list from the game page means a new game file never needs adding here. The game page's own start file (src/main.js)
 * is left out: the builder mounts the game itself, only for test play.
 */
(function () {
  'use strict';

  // The builder's own files, in order. review.js and submit.js only use what app.js puts on GBlinko.BuilderApp.
  // The ?v= on the newer files makes a phone fetch them fresh after a change (the page itself has no build number).
  const OWN = ['js/kit.js', 'js/rules.js', 'js/app.js', 'js/review.js?v=1', 'js/submit.js?v=1'];

  function load(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = false;
      s.onload = resolve; s.onerror = () => reject(new Error('could not load ' + src));
      document.body.appendChild(s);
    });
  }

  function fail(err) {
    const off = document.getElementById('off');
    off.hidden = false;
    off.innerHTML = '<p><strong>The level builder could not load the game files.</strong><br>' + String(err && err.message || err) + '</p>';
  }

  fetch('../index.html', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('../index.html answered ' + r.status); return r.text(); })
    .then(html => {
      const list = [...html.matchAll(/<script src="((?:src|vendor)\/[^"]+)"/g)].map(m => m[1]).filter(src => src !== 'src/main.js');
      if (!list.length) throw new Error('no game files found in ../index.html');
      return list.reduce((p, src) => p.then(() => load('../' + src)), Promise.resolve());
    })
    .then(() => OWN.reduce((p, src) => p.then(() => load(src)), Promise.resolve()))
    .catch(fail);
})();
