// The website's Blinko page at 412 px, scrolled to the middle: is a Play Blinko bar pinned at the bottom? Pictures-only.
//   node blinko-bar.js <label> <base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [LABEL, BASE, OUT] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 880 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  await p.goto(BASE + '/blinko.html', { waitUntil: 'load' });
  await p.waitForTimeout(2000);
  await p.evaluate(() => window.scrollTo(0, document.scrollingElement.scrollHeight / 2));
  await p.waitForTimeout(1200);
  const bar = await p.evaluate(() => { const b = document.querySelector('.play-bar'); return b ? getComputedStyle(b).display : 'none'; });
  await p.screenshot({ path: `${OUT}/${LABEL}-412-blinko-page.png` });
  console.log(`info ${LABEL} blinko page: pinned Play Blinko bar ${bar === 'none' ? 'gone' : 'shown'}`);
  await browser.close();
})().catch((e) => console.log('error', e.message));
