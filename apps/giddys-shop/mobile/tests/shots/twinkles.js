// The Shop app's Shop and Points tabs with the brand wallpaper, from the app's Android copy (www) in Google Chrome, 412 px, dark.
// The opening is marked as played, so the tabs show at once. Branch-only check (shop-twinkles-shots.yml).
//   node twinkles.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} }; try { sessionStorage.setItem('giddys-shop:intro-played', '1'); } catch (e) {}`);
  const p = await ctx.newPage();
  for (const [page, name] of [['shop.html', 'shop'], ['points.html', 'points']]) {
    await p.goto(`${APP}/${page}`, { waitUntil: 'load' });
    await p.waitForTimeout(3500);
    const bg = await p.evaluate(() => { const s = getComputedStyle(document.body, '::before'); return [document.body.className, s.backgroundImage.slice(0, 160)]; });
    console.log(name, JSON.stringify(bg));
    await p.screenshot({ path: `${OUT}/${name}.png` });
  }
  await browser.close();
})().catch((e) => console.log('FAIL', e.message));
