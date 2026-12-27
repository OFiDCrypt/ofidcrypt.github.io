// The shop tab's first moments (Madden, Dec 27: going to the shop showed a different page for a moment, then jumped): the page's
// placeholder ("Giddy's Shop", no products) must never show. The store file is held back 900 ms so the wait is easy to see.
// The app's Android copy (www) with a stand-in for Capacitor, 412 px, dark.   node shop-turn.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };
    localStorage.setItem('lq-cart-giddys', JSON.stringify([{ id: 1, q: 2 }]));`);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`pageerror ${e.message}`));
  await p.route('**/stores/giddys/store.json', async (r) => { await wait(900); r.continue(); });
  await p.goto(APP + '/shop.html', { waitUntil: 'commit' });
  await wait(450);
  const early = await p.evaluate(() => ({ op: getComputedStyle(document.querySelector('main.store')).opacity, count: document.getElementById('count')?.textContent }));
  ok(early.op === '0', `while the store file loads, the shop's middle is hidden (opacity ${early.op})`);
  ok(early.count === '2', `the Cart count is there before the store file (${early.count})`);
  await p.screenshot({ path: `${OUT}/shop-1-waiting.png`, clip: { x: 0, y: 0, width: 412, height: 700 } });
  await p.waitForSelector('main.store[data-ready]', { timeout: 8000 }); await wait(400);
  const late = await p.evaluate(() => ({ op: getComputedStyle(document.querySelector('main.store')).opacity, title: document.getElementById('heroTitle').textContent, n: document.querySelectorAll('#products > *').length }));
  ok(late.op === '1' && late.title !== "Giddy's Shop" && late.n > 0, `then it shows with the real title and products (${late.title}, ${late.n})`);
  await p.screenshot({ path: `${OUT}/shop-2-ready.png`, clip: { x: 0, y: 0, width: 412, height: 700 } });
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
