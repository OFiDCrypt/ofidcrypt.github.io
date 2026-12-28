// The Points and Blinko tabs (Madden, Dec 27): the Points tab's loading frame hands over to the panel without the box dropping to
// nothing and growing back; the Points heading sits where the Blinko tab's first heading does; the Blinko tab carries the website
// Blinko page's Series 1 emote cards. The app's Android copy (www) with a stand-in for Capacitor, 412 px, dark. The points engine
// isn't reachable from the runner, so the panel ends on Offline, which goes through the same hand-over.
//   node app-tabs.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`pageerror ${e.message}`));
  // The engine's health answer held back 1.5 s, so the frame shows first
  await p.route(/\/health$/, async (r) => { await wait(1500); r.fulfill({ status: 503, body: '' }); });
  await p.goto(APP + '/points.html', { waitUntil: 'commit' });
  // Watch the box's height every animation frame from the start to well after the hand-over
  await p.waitForSelector('#points .lq-wait', { timeout: 8000 });
  await p.screenshot({ path: `${OUT}/points-1-frame.png`, clip: { x: 0, y: 0, width: 412, height: 760 } });
  const H = await p.evaluate(() => new Promise((done) => {
    const box = document.getElementById('points'), seen = [];
    const t0 = performance.now();
    const tick = () => { seen.push(box.getBoundingClientRect().height); if (performance.now() - t0 < 5000) requestAnimationFrame(tick); else done(seen); };
    tick();
  }));
  const frameH = H[0], least = Math.min(...H), last = H[H.length - 1];
  ok(least >= Math.min(frameH, last) - 2, `Points hand-over: the box never drops below its frame or final height (frame ${frameH.toFixed(0)}, lowest ${least.toFixed(0)}, final ${last.toFixed(0)})`);
  await p.screenshot({ path: `${OUT}/points-2-panel.png`, clip: { x: 0, y: 0, width: 412, height: 760 } });
  const pointsHead = await p.evaluate(() => document.querySelector('.points-page .section:first-child .wrap').getBoundingClientRect().top);
  await p.goto(APP + '/blinko.html', { waitUntil: 'load' }); await wait(1500);
  const blinkoHead = await p.evaluate(() => document.querySelector('.blinko-scroll .section:first-child .wrap').getBoundingClientRect().top);
  ok(Math.abs(pointsHead - blinkoHead) <= 1, `Points tab content starts ${pointsHead.toFixed(1)} px from the top, Blinko tab ${blinkoHead.toFixed(1)} px`);
  const E = await p.evaluate(() => {
    const row = document.querySelector('#emotes .emote-row');
    return { cards: row ? row.querySelectorAll('img').length : 0, dots: document.querySelectorAll('#emotes .row-dots button').length, pack: !!document.querySelector('#emotes .s1-pack') };
  });
  ok(E.cards === 8 && E.dots > 1 && E.pack, `Blinko tab: Series 1 emote cards (${E.cards} cards, ${E.dots} dots, pack ${E.pack})`);
  await p.screenshot({ path: `${OUT}/blinko-1-top.png`, clip: { x: 0, y: 0, width: 412, height: 760 } });
  await p.locator('#emotes').scrollIntoViewIfNeeded(); await wait(800);
  await p.screenshot({ path: `${OUT}/blinko-2-emotes.png`, clip: { x: 0, y: 0, width: 412, height: 860 } });
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
