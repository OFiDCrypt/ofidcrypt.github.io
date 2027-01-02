/**
 * Giddy's Shop app: the opening animation when the app opens, used as its loading screen.
 *   Madden, Jan 1: "change the opening animation ... optimize it as a loading screen. I like the effect out with squares and we
 *   could probably transition in the screen in squares similar size", then: "Just use the short opening scene I gave you without
 *   the black edited version and make sure the app transition in overlaps the squares exploding out so there isn't dead
 *   transition space". Before it: the long splash video of Dec 29 (1.0.40).
 *
 * Order on Android: the system's icon screen (Theme.SplashScreen in res/values/styles.xml), then this, then the shop.
 *   1. Loading: the bag, as a still (the video's first frame, a 16 KB picture), from the page's first frame. It stays while the
 *      shop draws its middle and the video loads, so the wait looks like part of the opening rather than a blank screen, and the
 *      shop's drawing never competes with the video (Jan 2).
 *   2. Opening: once both are ready, Madden's video plays: the bag bursts into cubes (no sound), and the room goes dark.
 *   3. Hand-over, one cross-fade (Madden, Jan 2: the squares "tried to blend and stitch ... We either end up with a pause or an
 *      overlap Flash"; "use mix if you need to but it should seemless"): from FADE_AT, while the room is going dark, the whole
 *      layer (the video still playing inside it) fades to see-through over FADE_MS, so the video's last, nearly black frames mix
 *      into the shop's dark wallpaper. The shop has already drawn underneath (step 1), nothing is swapped or cut: one element's
 *      opacity, which the phone's compositor runs on its own, so the join has no gap and no second picture to flash.
 * Shop page only, and once per app launch (sessionStorage lasts while the app's web view does: tabs and coming back from the
 * background never replay it; closing the app and opening it again does). A tap starts a quicker fade at once. The phone's
 * reduce-motion setting skips it all. If the video can't start in time, the still bag fades out the same way.
 *
 * One video for now: native/media/giddys-shop-intro.mp4 (Madden's original, Jan 2, at its full 640 x 1408, H.264 High, 24 fps, no sound, 1.1 MB) and .webp (its
 * first frame). Replace them by putting new files at the same paths; move FADE_AT to where the new video starts going dark.
 *
 * While it is up it holds the page lock (liquidity/core.js, LiquidityPageLock, owner "intro"), so the Daily Wheel
 * (native/daily-wheel.js) waits; the lock lifts when the fade starts, and when it ends it asks the wheel to check again.
 * GiddysShopIntro records what happened this launch (events with ms since the page started, and what started the fade:
 * dark, ended, tap, slow, cap, refused, error), for the web view's inspector. Turn it off in native/features.js (introVideo).
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.introVideo) return;

  // ---------- 0. Settings ----------
  const VIDEO = '/native/media/giddys-shop-intro.mp4', STILL = '/native/media/giddys-shop-intro.webp';
  const KEY = 'giddys-shop:intro-played';   // sessionStorage: this launch only
  const FADE_AT = 1.25;       // s of video: the cubes are settling and the room starts going dark (the video is 1.75 s)
  const FADE_MS = 550;        // ms: the cross-fade into the shop, even all the way (linear), ending as the video does
  const TAP_FADE_MS = 250;    // ms: after a tap
  const READY_LIMIT = 6000;   // ms from the start: if the page and video aren't both ready by then, the still bag fades out
  const SPARE = 3000;         // ms: once it plays, the most it may run past FADE_AT before the fade starts anyway

  try {
    if (root.sessionStorage.getItem(KEY)) return;
    root.sessionStorage.setItem(KEY, '1');
  } catch (e) { return; }     // no storage: skip rather than replay on every page
  if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // ---------- 1. The layer, in place before the page's first frame ----------
  // This file runs in the head, right after the page's viewport tag and before <body> exists, so the layer goes straight on
  // <html>; the page draws under it.
  const style = doc.createElement('style');
  style.textContent =
    '.shop-intro{position:fixed;inset:0;z-index:2147483000;background:#000;overflow:hidden}' +
    '.shop-intro video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}' +
    '.shop-intro.is-fading{pointer-events:none}';
  doc.head.appendChild(style);

  const layer = doc.createElement('div');
  layer.className = 'shop-intro';
  layer.setAttribute('aria-hidden', 'true');   // a picture only; the page's own content is what screen readers get
  const video = doc.createElement('video');
  video.poster = STILL;                        // the bag, straight away: the video's own first frame
  video.src = VIDEO;
  video.preload = 'auto';
  video.muted = true;                          // no sound, so the web view lets it play by itself
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.disablePictureInPicture = true;
  layer.appendChild(video);
  doc.documentElement.appendChild(layer);

  // ---------- 2. What happened, and the lock ----------
  const status = root.GiddysShopIntro = { events: [], ended: '' };
  const now = () => (root.performance ? root.performance.now() : Date.now());
  const note = (what) => status.events.push(what + '@' + Math.round(now()));
  ['canplaythrough', 'playing', 'waiting', 'stalled'].forEach((e) => video.addEventListener(e, () => note(e)));
  const lock = (on) => { if (root.LiquidityPageLock) root.LiquidityPageLock.set('intro', on); };
  const raf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : (f) => setTimeout(() => f(now()), 16);
  let done = false, readyTimer = 0, capTimer = 0;

  // ---------- 3. The hand-over: one cross-fade of the whole layer into the shop ----------
  function reveal(why) {
    if (done) return;
    done = true;
    clearTimeout(readyTimer); clearTimeout(capTimer);
    status.ended = why;
    note('fade:' + why);
    lock(false);                                 // the shop can take taps as the fade starts
    layer.classList.add('is-fading');
    const ms = why === 'tap' ? TAP_FADE_MS : FADE_MS;
    // The video keeps playing under the fade; ending (and holding its last frame) during it is fine
    if (layer.animate) {
      const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'linear', fill: 'forwards' });
      fade.finished.then(cleanUp, cleanUp);
    } else {
      layer.style.transition = 'opacity ' + ms + 'ms ease';
      raf(() => { layer.style.opacity = '0'; });
      setTimeout(cleanUp, ms + 50);
    }
  }
  function cleanUp() {
    if (status.gone) return;
    status.gone = true;
    video.pause(); video.removeAttribute('src'); video.load();   // let go of the decoder
    layer.remove(); style.remove();
    note('gone');
    if (root.GiddysShopDailyWheel) root.GiddysShopDailyWheel.check();   // the wheel waited for the opening
  }

  // ---------- 4. Loading, then playing until the room goes dark ----------
  // It plays once the shop has drawn its middle (store.js marks main.store data-ready once the store's words and products are in)
  // and the video can play to the end without stopping; until then the bag waits. Waiting only for the page to be read let the
  // shop build its products, pictures and fade-in under the bag while the video played, and the burst skipped frames (Madden,
  // Jan 2: "a little bit stuttering now even though the gap has gone"). Two more frames after the mark, so the shop's first
  // drawing is done while the still bag is up. A page without main.store[data-store] plays once it is read, as before.
  let pageReady = false, videoReady = false, started = false;
  function watchShop() {
    const m = doc.querySelector('main.store[data-store]');
    if (done || pageReady) return;
    if ((!m && doc.readyState !== 'loading') || (m && m.hasAttribute('data-ready'))) {
      note('shop-ready');
      return raf(() => raf(() => { pageReady = true; maybePlay(); }));
    }
    raf(watchShop);
  }
  function maybePlay() {
    if (done || started || !pageReady || !videoReady) return;
    started = true;
    note('play');
    video.play().catch(() => reveal('refused'));
  }
  // Watches the video's time each frame, so the fade starts right at FADE_AT rather than at the next coarse timeupdate.
  function watchDark() {
    if (done) return;
    if (video.currentTime >= FADE_AT) return reveal('dark');
    raf(watchDark);
  }
  raf(watchShop);
  video.addEventListener('canplaythrough', () => { videoReady = true; maybePlay(); }, { once: true });
  video.addEventListener('playing', () => {
    clearTimeout(readyTimer);
    capTimer = setTimeout(() => reveal('cap'), FADE_AT * 1000 + SPARE);
    watchDark();
  }, { once: true });
  video.addEventListener('ended', () => reveal('ended'));
  video.addEventListener('error', () => reveal('error'));
  layer.addEventListener('click', () => reveal('tap'));
  readyTimer = setTimeout(() => reveal('slow'), READY_LIMIT);

  // The page lock lives in liquidity/core.js, which loads further down the page.
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { if (!done) lock(true); }, { once: true });
  else lock(true);
})(window);
