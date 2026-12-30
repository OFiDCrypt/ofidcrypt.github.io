/**
 * Giddy's Shop app: the intro video when the app opens (Madden, Dec 29: his splash video, "the long one in for now").
 *
 * Order on Android: the system's icon screen (the bag on #0b0616, Theme.SplashScreen in res/values/styles.xml), then this video
 * full screen over the shop page, then the shop. Shop page only, and once per app launch: sessionStorage lasts while the app's
 * web view does, so moving between tabs or coming back from the background never replays it; closing the app and opening it
 * again does. A tap anywhere skips it. The phone's reduce-motion setting skips it entirely.
 *
 * The video: native/media/giddys-shop-intro.mp4, 720 x 1560 (the 19.5:9 shape of today's phones), 6.4 s, about 1.1 MB, CapCut mark
 * removed, ending on black. The page behind it fills the screen like the video does (object-fit: cover), so a phone a little
 * taller or wider only trims the blurred top and bottom bands, never the title.
 * Sound: it plays with sound where the web view allows it, and muted where it doesn't, rather than not at all.
 *
 * While it plays it holds the page lock (liquidity/core.js, LiquidityPageLock, owner "intro"), so the Daily Wheel
 * (native/daily-wheel.js) won't open over it; when it ends it asks the wheel to check again.
 * Turn it off in native/features.js (introVideo). Replace the video by putting a new file at the same path; no code changes.
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.introVideo) return;

  const SRC = '/native/media/giddys-shop-intro.mp4';
  const KEY = 'giddys-shop:intro-played';   // sessionStorage: this launch only
  // ms: a video that hasn't started by then is skipped, so the shop never waits long on it. A slow phone's first start took
  // 4.2 s to show the first frame (Android emulator, software video, Dec 30); a recent phone takes well under one.
  const START_LIMIT = 5000;
  const SPARE = 3000;                       // ms: once it plays, the most it may run past the video's own length (a stall or two)
  const FADE = 350;                         // ms: the fade from the video's black ending into the shop

  try {
    if (root.sessionStorage.getItem(KEY)) return;
    root.sessionStorage.setItem(KEY, '1');
  } catch (e) { return; }                   // no storage: skip rather than replay on every page
  if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // ---------- 1. The layer, in place before the page's first frame ----------
  // This file runs in the head, before <body> exists, so the layer goes straight on <html>; the page draws under it.
  const style = doc.createElement('style');
  style.textContent =
    '.shop-intro{position:fixed;inset:0;z-index:2147483000;background:#000;transition:opacity ' + FADE + 'ms ease}' +
    '.shop-intro.is-out{opacity:0;pointer-events:none}' +
    '.shop-intro video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}';
  doc.head.appendChild(style);

  const layer = doc.createElement('div');
  layer.className = 'shop-intro';
  layer.setAttribute('aria-hidden', 'true');   // a picture only; the page's own content is what screen readers get
  const video = doc.createElement('video');
  video.src = SRC;
  video.preload = 'auto';
  // Android's web view draws a big grey play button over a video until its first frame decodes; an empty picture as the
  // poster keeps that moment plain black instead.
  video.poster = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.disablePictureInPicture = true;
  layer.appendChild(video);
  doc.documentElement.appendChild(layer);

  // ---------- 2. Playing, and ending ----------
  // What happened this launch, with ms since the page started, for a check from the web view's inspector (debug builds):
  // GiddysShopIntro.events, e.g. ["play@180", "playing@420", "ended@6830"], and how it ended (ended, tap, error, slow, cap, refused).
  const status = root.GiddysShopIntro = { events: [], ended: '' };
  const note = (what) => status.events.push(what + '@' + Math.round(root.performance ? root.performance.now() : 0));
  ['loadedmetadata', 'loadeddata', 'playing', 'waiting', 'stalled'].forEach((e) => video.addEventListener(e, () => note(e)));
  const lock = (on) => { if (root.LiquidityPageLock) root.LiquidityPageLock.set('intro', on); };
  let done = false, startTimer = 0, totalTimer = 0;
  function finish(why) {
    if (done) return;
    done = true;
    status.ended = typeof why === 'string' ? why : (why && why.type) || 'refused';
    note('end:' + status.ended);
    clearTimeout(startTimer); clearTimeout(totalTimer);
    layer.classList.add('is-out');
    setTimeout(() => {
      video.pause(); video.removeAttribute('src'); video.load();   // let go of the decoder
      layer.remove(); style.remove();
      lock(false);
      if (root.GiddysShopDailyWheel) root.GiddysShopDailyWheel.check();   // the wheel waited for the intro
    }, FADE);
  }

  // With sound first; if the web view refuses sound without a tap, the same video muted.
  // (Once it has ended, the play() still waiting is refused by the clean-up itself; that is not a refusal to note.)
  const play = () => video.play().catch(() => { if (done) return; note('muted'); video.muted = true; return video.play(); }).catch(() => finish('refused'));
  // Once it plays, the limit becomes the video's own length plus SPARE, so a slow phone still sees the black ending.
  video.addEventListener('playing', () => {
    clearTimeout(startTimer);
    totalTimer = setTimeout(() => finish('cap'), ((video.duration || 7) - (video.currentTime || 0)) * 1000 + SPARE);
  }, { once: true });
  video.addEventListener('ended', () => finish('ended'));
  video.addEventListener('error', () => finish('error'));
  layer.addEventListener('click', () => finish('tap'));
  startTimer = setTimeout(() => finish('slow'), START_LIMIT);
  note('play');
  play();

  // The page lock lives in liquidity/core.js, which loads further down the page.
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { if (!done) lock(true); }, { once: true });
  else lock(true);
})(window);
