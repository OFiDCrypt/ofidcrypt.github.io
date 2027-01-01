/**
 * LOADING SCREEN for the level builder (Tokin, Jan 1: "the pink version of the liquidity UX logo ... as the splash ... with the word Blinko builder",
 * and "I got the animated rendering portion, but not a natural indication that it's loading").
 *
 * The screen itself is plain HTML/CSS in index.html (#loading) and builder.css ("Loading screen"), so it shows from the first paint, before any
 * script has run. This file only moves its progress bar and words, and lifts it:
 *   BlinkoBuilderLoading.progress(done, total)  js/loader.js, after each game file has run   -> the bar fills to 90 % over the files
 *   BlinkoBuilderLoading.step(text)             a new line under the bar (e.g. "Setting up the board…")
 *   BlinkoBuilderLoading.done()                 js/app.js, after the board's first frame      -> fills to 100 %, then fades out (240 ms)
 *   BlinkoBuilderLoading.fail()                 js/loader.js, a file could not load           -> removed at once; the error note shows instead
 * It stays up at least MIN_MS, so a fast load still shows the logo for a moment rather than a flash. Nothing here knows about the game.
 * Removing this file leaves the screen up for good, so remove the #loading block in index.html with it (js/app.js and js/loader.js check for it).
 */
(function () {
  'use strict';

  const MIN_MS = 700;          // the shortest time the screen shows
  const FILES_SHARE = 0.9;     // the game files fill the bar to 90 %; the last 10 % is the board's first frame
  const FADE_MS = 240;         // the shared crossover time (LiquidityLoading.TIMING.swapMs)
  const t0 = performance.now();
  let lifted = false, shown = 0;

  const $ = id => document.getElementById(id);
  const root = () => $('loading');

  /** Sets the bar to a fraction 0..1, never backwards, and says the same to screen readers. */
  function set(fraction, words) {
    const el = root(); if (!el) return;
    shown = Math.max(shown, Math.min(1, fraction));
    const pct = Math.round(shown * 100);
    const bar = $('loading-bar'), fill = $('loading-fill'), text = $('loading-text'), num = $('loading-pct');
    if (fill) fill.style.transform = 'scaleX(' + shown.toFixed(3) + ')';
    if (bar) bar.setAttribute('aria-valuenow', String(pct));
    if (num) num.textContent = pct + '%';
    if (text && words) text.textContent = words;
  }

  const api = {
    progress(done, total) {
      if (!total) return;
      set(FILES_SHARE * done / total, done < total ? 'Loading the game files\u2026' : 'Setting up the board\u2026');
    },
    step(words) { set(shown, words); },
    done() {
      if (lifted) return; lifted = true;
      set(1, 'Ready');
      const wait = Math.max(0, MIN_MS - (performance.now() - t0));
      setTimeout(() => {
        const el = root(); if (!el) return;
        el.classList.add('bl-gone');
        setTimeout(() => el.remove(), FADE_MS + 20);
      }, wait + 300);   // the bar's 200 ms fill to 100 %, and a beat, so the full bar is seen
    },
    fail() { lifted = true; const el = root(); if (el) el.remove(); },
  };

  set(0.04);   // a sliver from the start, so the bar reads as a bar before the first file arrives
  globalThis.BlinkoBuilderLoading = api;
})();
