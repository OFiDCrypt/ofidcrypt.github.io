// The Shop app's opening and the shop page's start, measured in Google Chrome (it plays the app's H.264 video), 412 x 915, dark.
// Branch-only check (shop-intro-smooth-shots.yml). A sampler put in ahead of the page's scripts notes, every screen frame: the
// time, the opening's phase (P playing, R squares), a fingerprint of the video picture the squares draw from, and the shop
// middle's opacity and ready mark; it also counts the video frames Chrome presents.
//   node intro-web.js <label> <url> [cssAB]     cssAB: 'hidden-video-kept' puts in .shop-intro.is-revealing video{opacity:.01}
'use strict';
const { chromium } = require('playwright');
const [LABEL, URL, AB] = process.argv.slice(2);
const sampler = `(() => {
  const S = window.__m = { f: [], vf: [], long: [], t0: performance.now() };
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true });
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => S.long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  let hooked = null;
  function tick(t) {
    const L = document.querySelector('.shop-intro'), v = L && L.querySelector('video'), m = document.querySelector('main.store');
    if (v && hooked !== v && v.requestVideoFrameCallback) { hooked = v; const f = (n, md) => { S.vf.push([Math.round(n), +md.mediaTime.toFixed(3)]); if (v.isConnected) v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    let h = '';
    if (v && v.readyState >= 2) { try { g.drawImage(v, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let x = 0; for (let i = 0; i < d.length; i += 4) x = (x * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0; h = x.toString(36); } catch (e) { h = 'err'; } }
    const op = m ? +getComputedStyle(m).opacity : -1;
    S.f.push([Math.round(t), L ? (L.classList.contains('is-revealing') ? 'R' : v && v.currentTime > 0 ? 'P' : 'W') : '-', h, v ? +v.currentTime.toFixed(3) : -1, +op.toFixed(2), m && m.hasAttribute('data-ready') ? 1 : 0]);
    if (t < 9000) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();`;
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  if (/localhost/.test(URL)) await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  await ctx.addInitScript(sampler);
  if (AB === 'hidden-video-kept') await ctx.addInitScript(`document.addEventListener('readystatechange', () => { const s = document.createElement('style'); s.textContent = '.shop-intro.is-revealing video{opacity:.01!important}'; document.head.appendChild(s); }, { once: true });`);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL, { waitUntil: 'commit' });
  await p.waitForTimeout(9500);
  const { s, st, res } = await p.evaluate(() => ({ s: window.__m, st: window.GiddysShopIntro || null,
    res: performance.getEntriesByType('resource').filter((r) => /api\.giddys|store\.json|test-shop/.test(r.name)).map((r) => [r.name.replace(/^https?:\/\/[^/]+/, ''), Math.round(r.startTime), Math.round(r.responseEnd)]) }));
  const out = [];
  const line = (...a) => out.push([LABEL, ...a].join(' '));
  if (st) line('opening', JSON.stringify(st.events));
  line('requests (start, end ms):', JSON.stringify(res));
  const sum = (ph) => {
    const f = s.f.filter((x) => x[1] === ph);
    if (f.length < 2) return `${ph}: ${f.length} frames`;
    const dts = f.slice(1).map((x, i) => x[0] - f[i][0]);
    const hf = f.filter((x) => x[2]);
    let runs = [], run = hf.length ? hf[0][0] : 0;
    for (let i = 1; i < hf.length; i++) if (hf[i][2] !== hf[i - 1][2]) { runs.push(hf[i][0] - run); run = hf[i][0]; }
    if (hf.length) runs.push(hf[hf.length - 1][0] - run);
    const span = f[f.length - 1][0] - f[0][0], pics = new Set(hf.map((x) => x[2])).size;
    const vfs = s.vf.filter((x) => x[0] >= f[0][0] && x[0] <= f[f.length - 1][0]).length;
    return `${ph}: ${span} ms, ${f.length} screen frames (longest ${Math.max(...dts)} ms), video pictures in the squares' source: ${pics} (${(pics / (span / 1000 || 1)).toFixed(1)}/s, longest held ${runs.length ? Math.max(...runs) : 0} ms), frames Chrome presented: ${vfs}`;
  };
  line('bag waiting', sum('W'));
  line('playing', sum('P'));
  line('squares', sum('R'));
  // The shop middle: when it first shows, whether it goes back to hidden, and when the ready mark comes
  const mid = s.f.filter((x) => x[4] >= 0);
  const firstShown = mid.find((x) => x[4] > 0.5), ready = mid.find((x) => x[5]);
  let dips = 0; for (let i = 1; i < mid.length; i++) if (mid[i - 1][4] > 0.9 && mid[i][4] < 0.5) dips++;
  line('shop middle: first shown', firstShown ? firstShown[0] + ' ms' : 'never', '; ready mark', ready ? ready[0] + ' ms' : 'never', '; shown then hidden again:', dips, 'time(s)');
  const r0 = (s.f.find((x) => x[1] === 'R') || [0])[0], r1 = (s.f.filter((x) => x[1] === 'R').pop() || [0])[0];
  line('long tasks during the squares:', JSON.stringify(s.long.filter((x) => x[0] + x[1] >= r0 && x[0] <= r1)));
  const p0 = (s.f.find((x) => x[1] === 'P') || [0])[0];
  line('long tasks while the bag plays:', JSON.stringify(s.long.filter((x) => x[0] + x[1] >= p0 && x[0] <= r0)));
  if (errs.length) line('page errors:', JSON.stringify(errs.slice(0, 3)));
  console.log(out.join('\n'));
  await browser.close();
})().catch((e) => { console.log(LABEL, 'FAIL', e.message); process.exit(0); });
