/**
 * Giddy's Shop app: the opening animation when the app opens, used as its loading screen (Madden, Jan 1: "change the opening
 * animation ... optimize it as a loading screen. I like the effect out with squares and we could probably transition in the
 * screen in squares similar size"). Before it: the long splash video of Dec 29 (1.0.40).
 *
 * Order on Android: the system's icon screen (Theme.SplashScreen in res/values/styles.xml), then this, then the shop.
 *   1. Loading: the bag, as a still (the video's first frame, a 15 KB picture), from the page's first frame. It stays while the
 *      shop page and the video load, so the wait looks like part of the opening rather than a blank screen.
 *   2. Opening: once both are ready, the bag breaks into cubes and the room goes dark (1.8 s, no sound, ends on black).
 *   3. Reveal: the shop comes in through a grid of black squares about the size of the video's cubes, each one tumbling away,
 *      from the middle out with a little chance in the order, like the bag breaking.
 * Shop page only, and once per app launch (sessionStorage lasts while the app's web view does: tabs and coming back from the
 * background never replay it; closing the app and opening it again does). A tap skips to the reveal. The phone's reduce-motion
 * setting skips it all. If the video can't start in time, the reveal runs straight from the still, so the shop never waits long.
 *
 * Light and dark: native/media/giddys-shop-intro-dark.* (the room made dark, tools/intro-dark.py) and -light.* (Madden's
 * original). The app has only its dark look for now (Madden, Jan 1: "we don't have a light mode at the moment, but we would have
 * it ready"), so it always plays the dark one; set APP_HAS_LIGHT_LOOK to true when the light look arrives and it follows the
 * phone's theme. Replace a video by putting a new file at the same path (540 x 1188 or any ~9:19.5, H.264, no sound).
 *
 * While it is up it holds the page lock (liquidity/core.js, LiquidityPageLock, owner "intro"), so the Daily Wheel
 * (native/daily-wheel.js) waits; when it ends it asks the wheel to check again. GiddysShopIntro records what happened this launch
 * (events with ms since the page started, and how it ended: ended, tap, slow, cap, refused, error), for the web view's inspector.
 * Turn it off in native/features.js (introVideo).
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.introVideo) return;

  // ---------- 0. Settings ----------
  const APP_HAS_LIGHT_LOOK = false;   // true once the app has a light look: then light phones get the light opening
  const MEDIA = '/native/media/giddys-shop-intro-';
  const KEY = 'giddys-shop:intro-played';   // sessionStorage: this launch only
  const READY_LIMIT = 6000;   // ms from the start: if the page and video aren't both ready by then, reveal the shop from the still
  const SPARE = 3000;         // ms: once it plays, the most it may run past the video's own length (a stall or two)
  const TILE = 32;            // px: the reveal's squares, about the size of the video's cubes on a phone screen
  const SPREAD = 520;         // ms: from the first square leaving to the last one starting to leave
  const TUMBLE = 420;         // ms: one square's own exit

  try {
    if (root.sessionStorage.getItem(KEY)) return;
    root.sessionStorage.setItem(KEY, '1');
  } catch (e) { return; }     // no storage: skip rather than replay on every page
  const mm = (q) => !!(root.matchMedia && root.matchMedia(q).matches);
  if (mm('(prefers-reduced-motion: reduce)')) return;
  const theme = APP_HAS_LIGHT_LOOK && mm('(prefers-color-scheme: light)') ? 'light' : 'dark';

  // ---------- 1. The layer, in place before the page's first frame ----------
  // This file runs in the head, before <body> exists, so the layer goes straight on <html>; the page draws under it.
  const style = doc.createElement('style');
  style.textContent =
    '.shop-intro{position:fixed;inset:0;z-index:2147483000;background:#000;overflow:hidden}' +
    '.shop-intro video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}' +
    '.shop-intro.is-black video{opacity:0;transition:opacity .15s linear}' +
    '.shop-intro.is-revealing{background:transparent;pointer-events:none}' +
    '.shop-intro.is-revealing video{display:none}' +
    '.shop-intro-tiles{position:absolute;inset:0;display:grid}' +
    // Each square: solid black (its 1 px edge covers the seams between squares), then it drops, turns and shrinks away like a
    // falling cube, fading only at the very end.
    '.shop-intro-tiles i{background:#000;box-shadow:0 0 0 1px #000;will-change:transform,opacity;' +
      'animation:shop-intro-tile ' + TUMBLE + 'ms cubic-bezier(.55,0,.8,.4) var(--d) both}' +
    '@keyframes shop-intro-tile{0%{transform:none;opacity:1}70%{opacity:1}' +
      '100%{transform:translateY(60%) rotate(var(--r)) scale(0);opacity:0}}';
  doc.head.appendChild(style);

  const layer = doc.createElement('div');
  layer.className = 'shop-intro';
  layer.setAttribute('aria-hidden', 'true');   // a picture only; the page's own content is what screen readers get
  const video = doc.createElement('video');
  video.poster = MEDIA + theme + '.webp';      // the bag, straight away: the video's own first frame
  video.src = MEDIA + theme + '.mp4';
  video.preload = 'auto';
  video.muted = true;                          // no sound, so the web view lets it play by itself
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.disablePictureInPicture = true;
  layer.appendChild(video);
  doc.documentElement.appendChild(layer);

  // ---------- 2. What happened, the lock, and the end ----------
  const status = root.GiddysShopIntro = { theme, events: [], ended: '' };
  const note = (what) => status.events.push(what + '@' + Math.round(root.performance ? root.performance.now() : 0));
  ['canplaythrough', 'playing', 'waiting', 'stalled'].forEach((e) => video.addEventListener(e, () => note(e)));
  const lock = (on) => { if (root.LiquidityPageLock) root.LiquidityPageLock.set('intro', on); };
  let done = false, readyTimer = 0, capTimer = 0;

  // The reveal: a grid of black squares over the shop, each tumbling away with its own delay, from the middle out.
  function reveal() {
    const w = root.innerWidth || 390, h = root.innerHeight || 844;
    const cols = Math.max(6, Math.round(w / TILE)), rows = Math.max(10, Math.round(h / TILE));
    const grid = doc.createElement('div');
    grid.className = 'shop-intro-tiles';
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${rows}, 1fr)`;
    const cx = (cols - 1) / 2, cy = (rows - 1) / 2, far = Math.hypot(cx, cy) || 1;
    const html = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const out = Math.hypot(x - cx, y - cy) / far;                       // 0 in the middle, 1 in the corners
        const d = Math.round((out * 0.7 + Math.random() * 0.3) * SPREAD);
        const r = Math.round((Math.random() * 2 - 1) * 35);
        html.push(`<i style="--d:${d}ms;--r:${r}deg"></i>`);
      }
    }
    grid.innerHTML = html.join('');
    layer.appendChild(grid);
    layer.classList.add('is-revealing');
    lock(false);                                 // the shop can take taps as soon as the squares start to leave
    setTimeout(cleanUp, SPREAD + TUMBLE + 60);
  }
  function cleanUp() {
    video.removeAttribute('src'); video.load();  // let go of the decoder
    layer.remove(); style.remove();
    if (root.GiddysShopDailyWheel) root.GiddysShopDailyWheel.check();   // the wheel waited for the opening
  }
  function finish(why) {
    if (done) return;
    done = true;
    clearTimeout(readyTimer); clearTimeout(capTimer);
    status.ended = why;
    note('end:' + why);
    video.pause();
    if (why === 'ended' || why === 'slow' || why === 'refused' || why === 'error') return reveal();
    layer.classList.add('is-black');             // a tap or the time limit: a quick fade to black first, as the video itself ends
    setTimeout(reveal, 160);
  }

  // ---------- 3. Loading, then playing ----------
  // It plays once the page is read (DOMContentLoaded: the shop can draw; pictures from the internet may still be coming) and the
  // video can play to the end without stopping; until then the bag waits.
  let pageReady = doc.readyState !== 'loading', videoReady = false, started = false;
  function maybePlay() {
    if (done || started || !pageReady || !videoReady) return;
    started = true;
    note('play');
    video.play().catch(() => finish('refused'));
  }
  doc.addEventListener('DOMContentLoaded', () => { pageReady = true; maybePlay(); }, { once: true });
  video.addEventListener('canplaythrough', () => { videoReady = true; maybePlay(); }, { once: true });
  video.addEventListener('playing', () => {
    clearTimeout(readyTimer);
    capTimer = setTimeout(() => finish('cap'), ((video.duration || 2) - (video.currentTime || 0)) * 1000 + SPARE);
  }, { once: true });
  video.addEventListener('ended', () => finish('ended'));
  video.addEventListener('error', () => finish('error'));
  layer.addEventListener('click', () => finish('tap'));
  readyTimer = setTimeout(() => finish('slow'), READY_LIMIT);

  // The page lock lives in liquidity/core.js, which loads further down the page.
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { if (!done) lock(true); }, { once: true });
  else lock(true);
})(window);
