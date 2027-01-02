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
 *   2. Opening: once both are ready, Madden's video plays: the bag bursts into cubes (no sound).
 *   3. Reveal, while the bag is still bursting (REVEAL_AT, video time): the picture splits into squares about the size of the
 *      video's cubes, and each square, still showing the video playing inside it, falls away and shrinks, from the middle out
 *      with a little chance in the order. The shop shows wherever a square has gone, so the shop arrives during the burst with
 *      no gap and the video's dark ending is never waited for. The squares are drawn on one canvas (about 300 small drawImage
 *      calls a frame), because a page can't cut a playing video into pieces any cheaper way.
 * Shop page only, and once per app launch (sessionStorage lasts while the app's web view does: tabs and coming back from the
 * background never replay it; closing the app and opening it again does). A tap starts the reveal at once. The phone's
 * reduce-motion setting skips it all. If the video can't start in time, the squares carry the still away instead.
 *
 * One video for now: native/media/giddys-shop-intro.mp4 (Madden's original, Jan 2, at its full 640 x 1408, H.264 High, 24 fps, no sound, 1.1 MB) and .webp (its
 * first frame). Replace them by putting new files at the same paths; move REVEAL_AT to where the new video's burst is.
 *
 * While it is up it holds the page lock (liquidity/core.js, LiquidityPageLock, owner "intro"), so the Daily Wheel
 * (native/daily-wheel.js) waits; the lock lifts when the reveal starts, and when it ends it asks the wheel to check again.
 * GiddysShopIntro records what happened this launch (events with ms since the page started, and what started the reveal:
 * burst, ended, tap, slow, cap, refused, error), for the web view's inspector. Turn it off in native/features.js (introVideo).
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.introVideo) return;

  // ---------- 0. Settings ----------
  const VIDEO = '/native/media/giddys-shop-intro.mp4', STILL = '/native/media/giddys-shop-intro.webp';
  const KEY = 'giddys-shop:intro-played';   // sessionStorage: this launch only
  const REVEAL_AT = 0.5;      // s of video: the squares start leaving here, while the bag is bursting (its cubes fly 0.3-1.0 s)
  const READY_LIMIT = 6000;   // ms from the start: if the page and video aren't both ready by then, the squares carry the still away
  const SPARE = 3000;         // ms: once it plays, the most it may run past REVEAL_AT before the reveal starts anyway
  const TILE = 32;            // px: the squares, about the size of the video's cubes on a phone screen
  const SPREAD = 520;         // ms: from the first square leaving to the last one starting to leave
  const TUMBLE = 440;         // ms: one square's own fall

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
    '.shop-intro video,.shop-intro canvas{position:absolute;inset:0;width:100%;height:100%}' +
    '.shop-intro video{object-fit:cover;background:#000}' +
    '.shop-intro.is-revealing{background:transparent;pointer-events:none}' +
    '.shop-intro.is-revealing video{opacity:0}';   // still playing (and decoding): the squares draw from it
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
  const still = new root.Image();              // what the squares carry when the video never got to play
  still.src = STILL;

  // ---------- 2. What happened, and the lock ----------
  const status = root.GiddysShopIntro = { events: [], ended: '' };
  const now = () => (root.performance ? root.performance.now() : Date.now());
  const note = (what) => status.events.push(what + '@' + Math.round(now()));
  ['canplaythrough', 'playing', 'waiting', 'stalled'].forEach((e) => video.addEventListener(e, () => note(e)));
  const lock = (on) => { if (root.LiquidityPageLock) root.LiquidityPageLock.set('intro', on); };
  const raf = root.requestAnimationFrame ? root.requestAnimationFrame.bind(root) : (f) => setTimeout(() => f(now()), 16);
  let done = false, readyTimer = 0, capTimer = 0;

  // ---------- 3. The reveal: squares of the picture falling away over the shop ----------
  function reveal(why) {
    if (done) return;
    done = true;
    clearTimeout(readyTimer); clearTimeout(capTimer);
    status.ended = why;
    note('reveal:' + why);
    lock(false);                                 // the shop can take taps as soon as the squares start to leave

    const w = root.innerWidth || 390, h = root.innerHeight || 844;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const canvas = doc.createElement('canvas');
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const g = canvas.getContext('2d');
    layer.appendChild(canvas);
    // The layer only turns see-through (and the video hides) once the canvas has shown a full frame of squares: done in the
    // same step, the phone could show one frame with neither the video nor the squares, and the shop flashed through (Madden, Jan 2).

    // The squares: a grid over the screen, each with its own start (middle out, plus a little chance) and turn.
    const cols = Math.max(6, Math.round(w / TILE)), rows = Math.max(10, Math.round(h / TILE));
    const tw = w / cols, th = h / rows, cx = (cols - 1) / 2, cy = (rows - 1) / 2, far = Math.hypot(cx, cy) || 1;
    const tiles = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const out = Math.hypot(x - cx, y - cy) / far;                        // 0 in the middle, 1 in the corners
        tiles.push({ x: x * tw, y: y * th, d: (out * 0.7 + Math.random() * 0.3) * SPREAD, r: (Math.random() * 2 - 1) * 0.6 });
      }
    }
    status.tiles = { cols, rows };

    // Where the picture sits: like object-fit: cover, so each square shows the part of the video that was on screen there.
    const src = () => (video.readyState >= 2 && video.videoWidth ? video : still);
    const t0 = now();
    function frame() {
      const t = now() - t0, pic = src();
      const pw = pic.videoWidth || pic.naturalWidth || 640, ph = pic.videoHeight || pic.naturalHeight || 1408;
      const k = Math.max(w / pw, h / ph), ox = (w - pw * k) / 2, oy = (h - ph * k) / 2;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      let left = 0;
      for (const s of tiles) {
        const p = Math.min(1, Math.max(0, (t - s.d) / TUMBLE));
        if (p >= 1) continue;
        left++;
        const e = p * p;                                                      // slow start, then falls faster
        g.save();
        g.globalAlpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;                    // solid, fading only at the very end
        g.translate(s.x + tw / 2, s.y + th / 2 + e * th * 0.6);
        g.rotate(s.r * e);
        g.scale(1 - e, 1 - e);
        try {
          g.drawImage(pic, (s.x - ox) / k, (s.y - oy) / k, tw / k, th / k, -tw / 2 - 0.5, -th / 2 - 0.5, tw + 1, th + 1);   // +1 px: no seams
        } catch (err) { g.fillStyle = '#000'; g.fillRect(-tw / 2, -th / 2, tw, th); }
        g.restore();
      }
      if (left) raf(frame); else cleanUp();
    }
    frame();                                                                  // the first frame now, over the video still showing
    raf(() => layer.classList.add('is-revealing'));                          // then see-through, from the next frame on
  }
  function cleanUp() {
    video.pause(); video.removeAttribute('src'); video.load();   // let go of the decoder
    layer.remove(); style.remove();
    note('gone');
    if (root.GiddysShopDailyWheel) root.GiddysShopDailyWheel.check();   // the wheel waited for the opening
  }

  // ---------- 4. Loading, then playing until the burst ----------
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
  // Watches the video's time each frame, so the squares start right at REVEAL_AT rather than at the next coarse timeupdate.
  function watchBurst() {
    if (done) return;
    if (video.currentTime >= REVEAL_AT) return reveal('burst');
    raf(watchBurst);
  }
  raf(watchShop);
  video.addEventListener('canplaythrough', () => { videoReady = true; maybePlay(); }, { once: true });
  video.addEventListener('playing', () => {
    clearTimeout(readyTimer);
    capTimer = setTimeout(() => reveal('cap'), REVEAL_AT * 1000 + SPARE);
    watchBurst();
  }, { once: true });
  video.addEventListener('ended', () => reveal('ended'));
  video.addEventListener('error', () => reveal('error'));
  layer.addEventListener('click', () => reveal('tap'));
  readyTimer = setTimeout(() => reveal('slow'), READY_LIMIT);

  // The page lock lives in liquidity/core.js, which loads further down the page.
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => { if (!done) lock(true); }, { once: true });
  else lock(true);
})(window);
