/**
 * Loads the game's files for the level builder, in the same order as the game page (../index.html), then the builder's own files.
 * Reading the list from the game page means a new game file never needs adding here. The game page's own start file (src/main.js)
 * is left out: the builder mounts the game itself, only for test play.
 *
 * Every file is asked for at once and run in order (async = false), as the game page's own script tags do. Until 147 each file was asked for
 * only after the one before had run: about 130 round trips one after another, the 8 to 18 seconds of black screen on Android (Tokin, Dec 30).
 * The loading screen in index.html shows from the first paint; js/loading.js fills its bar as each file here runs (Jan 1) and lifts it when
 * the builder has drawn its board (js/app.js) or a file fails (below).
 */
(function () {
  'use strict';

  // The builder's own files, in order. review.js and submit.js only use what app.js puts on GBlinko.BuilderApp.
  // The ?v= on the newer files makes a phone fetch them fresh after a change (the page itself has no build number).
  const OWN = ['js/kit.js?v=lq2', 'js/rules.js?v=2', 'js/random.js?v=1', 'js/app.js?v=lq3', 'js/review.js?v=1', 'js/submit.js?v=1'];

  const LOADING = globalThis.BlinkoBuilderLoading;   // js/loading.js: the loading screen's bar (absent: the bar just stays still)
  let ran = 0, total = 0;

  function load(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = false;   // downloads alongside the others, runs in the order added
      s.onload = () => { ran++; if (LOADING) LOADING.progress(ran, total); resolve(); };   // onload comes after the file has run
      s.onerror = () => reject(new Error('could not load ' + src));
      document.body.appendChild(s);
    });
  }
  /** All of them at once, run in list order; settles when the last has run, or on the first that fails. */
  const loadAll = list => { total = list.length; return Promise.all(list.map(load)); };

  function fail(err) {
    if (LOADING) LOADING.fail();
    const wait = document.getElementById('loading');
    if (wait) wait.remove();
    const off = document.getElementById('off');
    off.hidden = false;
    off.innerHTML = '<p><strong>The level builder could not load the game files.</strong><br>' + String(err && err.message || err) + '</p>';
  }

  fetch('../index.html', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('../index.html answered ' + r.status); return r.text(); })
    .then(html => {
      const list = [...html.matchAll(/<script src="((?:src|vendor)\/[^"]+)"/g)].map(m => m[1]).filter(src => src !== 'src/main.js');
      if (!list.length) throw new Error('no game files found in ../index.html');
      return loadAll(list.map(src => '../' + src).concat(OWN));
    })
    .catch(fail);
})();
