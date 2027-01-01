// The shop app's opening in Google Chrome (it plays H.264 like the app's web view): the bag still, the squares video, the squares
// reveal and the shop, filmed at 390 x 844 with pictures at each step. Branch-only (shop-app-squares-intro-shots; never merged).
//   node squares-intro.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
    recordVideo: { dir: `${OUT}/video`, size: { width: 390, height: 844 } } });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  const p = await ctx.newPage();
  const t0 = Date.now();
  p.goto(APP + '/shop.html').catch(() => {});
  const shots = [];
  const snap = async (name) => { await p.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {}); shots.push(`${name}@${Date.now() - t0}`); };
  await wait(300); await snap('1-bag-still');
  const state = () => p.evaluate(() => ({ s: window.GiddysShopIntro || null, rev: !!document.querySelector('.shop-intro.is-revealing'), gone: !document.querySelector('.shop-intro') })).catch(() => ({}));
  let st = {};
  for (let i = 0; i < 100; i++) { st = await state(); if (st.s && st.s.events.some((e) => e.startsWith('playing'))) break; if (st.rev || st.gone) break; await wait(50); }
  await wait(500); await snap('2-breaking');
  await wait(500); await snap('3-dark');
  for (let i = 0; i < 100; i++) { st = await state(); if (st.rev || st.gone) break; await wait(25); }
  await wait(120); await snap('4-squares-early');
  await wait(250); await snap('5-squares-mid');
  await wait(300); await snap('6-squares-late');
  await wait(1200); await snap('7-shop');
  st = await state();
  console.log('record', JSON.stringify(st.s), 'shots', shots.join(' '));
  console.log(st.s && st.s.ended === 'ended' && st.gone ? 'ok: played to the end and revealed the shop' : 'FAIL: ' + JSON.stringify(st));
  await ctx.close(); await browser.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(0); });
