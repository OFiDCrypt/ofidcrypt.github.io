// The shop app's opening in Google Chrome (it plays H.264 like the app's web view), at 390 x 844. Branch-only
// (shop-app-squares-intro-shots; never merged).   node squares-intro.js <app base url> <out folder>
//   1. real time, filmed, no pictures taken during it (pictures slow the film)
//   2. the same with the squares slowed to a fifth of their speed (the video itself plays at its own speed), pictures as they go
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const run = async (name, slow) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
      recordVideo: { dir: `${OUT}/video-${name}`, size: { width: 390, height: 844 } } });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    const p = await ctx.newPage();
    if (slow) { const c = await ctx.newCDPSession(p); await c.send('Animation.enable'); await c.send('Animation.setPlaybackRate', { playbackRate: 0.2 }); }
    const t0 = Date.now();
    p.goto(APP + '/shop.html').catch(() => {});
    const state = () => p.evaluate(() => ({ s: window.GiddysShopIntro || null, rev: !!document.querySelector('.shop-intro.is-revealing'), gone: !document.querySelector('.shop-intro') })).catch(() => ({}));
    const shots = [];
    const snap = async (n) => { await p.screenshot({ path: `${OUT}/${name}-${n}.png` }).catch(() => {}); shots.push(`${n}@${Date.now() - t0}`); };
    if (slow) {
      await wait(250); await snap('1-bag-still');
      let st = {};
      for (let i = 0; i < 200; i++) { st = await state(); if (st.s && st.s.events.some((e) => e.startsWith('playing'))) break; if (st.rev) break; await wait(25); }
      await wait(450); await snap('2-breaking');
      await wait(700); await snap('3-dark');
      for (let i = 0; i < 200; i++) { st = await state(); if (st.rev || st.gone) break; await wait(20); }
      for (const [k, ms] of [['4-squares', 250], ['5-squares', 700], ['6-squares', 900], ['7-squares', 900]]) { await wait(ms); await snap(k); }
      await wait(2500); await snap('8-shop');
    } else {
      await wait(6000);
    }
    const st = await state();
    console.log(name, 'record', JSON.stringify(st.s), 'shots', shots.join(' '));
    console.log(st.s && st.s.ended === 'ended' && st.gone ? `ok ${name}: played to the end and revealed the shop` : `FAIL ${name}: ` + JSON.stringify(st));
    await ctx.close();
  };
  await run('real', false);
  await run('slow', true);
  await browser.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(0); });
