// Pictures and a short film of the Blinko tab's top section (the Series 1 emote cards and the silver pack), dark, at 360 and
// 412 px. Branch-only (emote-tab-shots.yml, left out at merge):   node emote-tab.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, OUT] = process.argv.slice(2);
const log = [];
(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 412]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
      recordVideo: { dir: `${OUT}/video-${w}`, size: { width: w, height: 800 } } });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    const p = await ctx.newPage();
    await p.goto(APP + '/blinko.html', { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, 4500));   // the pack sways and the foil light passes at least once
    await p.screenshot({ path: `${OUT}/${w}-1-top.png` });
    const m = await p.evaluate(() => {
      const first = document.querySelector('.blinko-scroll .section');
      const row = document.querySelector('.emote-row');
      const imgs = [...document.querySelectorAll('#emotes img')];
      return { first: first && first.id, dots: document.querySelectorAll('#emotes .row-dots button').length,
        loaded: imgs.filter((i) => i.complete && i.naturalWidth).length, faded: imgs.filter((i) => i.classList.contains('is-loaded')).length, total: imgs.length,
        overflow: row ? row.scrollWidth > row.clientWidth : false, pageWide: document.documentElement.scrollWidth > innerWidth };
    });
    log.push(`${w}: first section #${m.first}; ${m.loaded}/${m.total} pictures loaded, ${m.faded} faded in; row scrolls: ${m.overflow}; dots: ${m.dots}; page wider than screen: ${m.pageWide}`);
    log.push(`${m.first === 'emotes' && m.dots > 0 && !m.pageWide ? 'ok' : 'FAIL'} ${w}`);
    // Swipe the row once, as a finger would
    const box = await p.locator('.emote-row').boundingBox();
    if (box) {
      const y = box.y + box.height / 2;
      await p.evaluate(() => document.querySelector('.emote-row').scrollBy({ left: 220, behavior: 'smooth' }));
      await new Promise((r) => setTimeout(r, 1500));
      await p.screenshot({ path: `${OUT}/${w}-2-swiped.png` });
    }
    await p.evaluate(() => document.querySelector('.blinko-scroll').scrollTo({ top: 900 }));
    await new Promise((r) => setTimeout(r, 1200));
    await p.screenshot({ path: `${OUT}/${w}-3-cards-below.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
  fs.writeFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
