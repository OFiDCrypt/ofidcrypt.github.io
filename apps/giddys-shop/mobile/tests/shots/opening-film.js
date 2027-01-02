// The Shop app's opening filmed in Google Chrome at phone size (412 x 915, dark), from the app's Android copy (www), with a
// timeline of every screen frame: the layer's opacity, the video's time and the shop middle's opacity. Branch-only check
// (shop-opening-fade-shots.yml).   node opening-film.js <label> <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [LABEL, APP, OUT] = process.argv.slice(2);
const sampler = `(() => {
  const S = window.__m = [];
  function tick(t) {
    const L = document.querySelector('.shop-intro'), v = L && L.querySelector('video'), m = document.querySelector('main.store');
    S.push([Math.round(t), L ? +(+getComputedStyle(L).opacity).toFixed(3) : -1, v ? +v.currentTime.toFixed(3) : -1, m ? +(+getComputedStyle(m).opacity).toFixed(2) : -1]);
    if (t < 7000) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();`;
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: 'dark',
    recordVideo: { dir: OUT, size: { width: 412, height: 915 } } });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  await ctx.addInitScript(sampler);
  const p = await ctx.newPage();
  await p.goto(APP + '/shop.html', { waitUntil: 'commit' });
  await p.waitForTimeout(6000);
  const { s, st } = await p.evaluate(() => ({ s: window.__m, st: window.GiddysShopIntro || null }));
  const vid = await p.video().path();
  await ctx.close(); await browser.close();
  require('fs').renameSync(vid, `${OUT}/${LABEL}.webm`);
  const dts = s.slice(1).map((x, i) => x[0] - s[i][0]);
  const lay = s.filter((x) => x[1] >= 0);
  const fadeStart = lay.find((x) => x[1] < 1);
  const fadeEnd = s.find((x, i) => i && s[i - 1][1] >= 0 && x[1] < 0);
  console.log(LABEL, 'opening', JSON.stringify(st && st.events));
  console.log(LABEL, 'hand-over from', fadeStart ? fadeStart[0] : '-', 'ms to', fadeEnd ? fadeEnd[0] : '-', 'ms; shop middle opacity at its start', fadeStart ? fadeStart[3] : '-');
  const inFade = fadeStart && fadeEnd ? s.filter((x) => x[0] >= fadeStart[0] - 200 && x[0] <= fadeEnd[0] + 50) : [];
  const fd = inFade.slice(1).map((x, i) => x[0] - inFade[i][0]);
  console.log(LABEL, 'screen frames around the hand-over:', inFade.length, 'longest', fd.length ? Math.max(...fd) : '-', 'ms; whole run longest', Math.max(...dts), 'ms');
  let ups = 0;
  for (let i = 1; i < lay.length; i++) if (lay[i][1] > lay[i - 1][1] + 0.01) ups++;
  console.log(LABEL, 'layer opacity ever rising again (a flash):', ups);
  console.log(LABEL, 'timeline', JSON.stringify(inFade));
})().catch((e) => { console.log(LABEL, 'FAIL', e.message); process.exit(0); });
