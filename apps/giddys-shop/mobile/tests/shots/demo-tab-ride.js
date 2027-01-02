// Pictures and checks of the Demo mode tab (Madden, Jan 2), in Google Chrome at 390 x 844, Demo mode on, one item in the cart.
// Branch-only (shop-demo-tab-shots; never merge).   node demo-tab-ride.js <app base url> <out folder>
//   wallet: scroll down so the tab sinks; part of it below its line must never show (clip-path)
//   turn:   wallet tab, then the shop tab: the tab's bottom edge must stay on the cart bar's top edge while the bar rises
//   blinko: the tab stands on top of the Play Blinko bar, not under it
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // a made-up wallet for the pictures
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
    recordVideo: { dir: `${OUT}/video`, size: { width: 390, height: 844 } } });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  await ctx.addInitScript((a) => { try {
    localStorage.setItem('ofid_wallet', JSON.stringify({ address: a, walletName: 'Privy', signIn: true }));
    localStorage.setItem('lq-demo-wallet', a); localStorage.setItem('lq-cart-giddys', JSON.stringify([{ id: 1, q: 1 }]));
    sessionStorage.setItem('giddys-shop:intro-played', '1');
  } catch (e) { /* no storage */ } }, ADDR);
  const p = await ctx.newPage();
  const geo = () => p.evaluate(() => {
    const t = document.querySelector('.lq-demo-tab'); if (!t) return null;
    const r = t.getBoundingClientRect(), clip = getComputedStyle(t).clipPath;
    const bar = [...document.querySelectorAll('[data-nav-stack]')].find((b) => b.getClientRects().length);
    const nav = document.querySelector('body > .tabs').getBoundingClientRect();
    // the lowest point of the tab that is actually drawn: its box bottom minus the clip's bottom inset
    const last = clip.replace(/^inset\(\S+ \S+ /, '').replace(/\)$/, '');   // the bottom inset: "0px", "12px" or "calc(80% + 3px)"
    const pc = /([\d.]+)%/.exec(last), px = /([\d.]+)px/.exec(last);
    const cut = (pc ? parseFloat(pc[1]) / 100 * r.height : 0) + (px ? parseFloat(px[1]) : 0);
    return { on: t.classList.contains('on'), drawnBottom: Math.round(r.bottom - cut), boxBottom: Math.round(r.bottom), top: Math.round(r.top),
      barTop: bar ? Math.round(bar.getBoundingClientRect().top) : null, navTop: Math.round(nav.top), clip };
  });

  // 1. wallet: sink while scrolling down
  await p.goto(APP + '/wallet.html', { waitUntil: 'load' }); await wait(1500);
  await p.evaluate(() => window.LiquidityDemoTab.set(true)); await wait(800);   // no wallet server here to say Demo mode: say it
  await p.screenshot({ path: `${OUT}/1-wallet-up.png` });
  const rest = await geo();
  await p.mouse.wheel(0, 300);
  let worst = 0;
  for (let i = 0; i < 20; i++) { const g = await geo(); if (g) worst = Math.max(worst, g.drawnBottom - rest.boxBottom); if (i === 3) await p.screenshot({ path: `${OUT}/2-wallet-sinking.png` }); await wait(20); }
  log.push(`wallet: tab at rest ends ${rest.navTop - rest.boxBottom} px above the nav's top edge; while sinking, drawn ${worst} px below its line ${worst <= 1 ? '(ok, hidden)' : '(FAIL, seen)'}`);
  await p.screenshot({ path: `${OUT}/3-wallet-sunk.png` });

  // 2. wallet tab, then the shop tab
  await p.evaluate(() => scrollTo(0, 0)); await wait(500);
  const frames = [];
  const go = p.goto(APP + '/shop.html', { waitUntil: 'commit' });
  const t0 = Date.now();
  await go;
  while (Date.now() - t0 < 1800) { const g = await geo().catch(() => null); if (g) frames.push({ ms: Date.now() - t0, ...g }); await wait(10); }
  const riding = frames.filter((f) => f.on && f.barTop !== null && f.barTop < f.navTop - 4);
  const gaps = riding.map((f) => f.barTop - f.boxBottom);
  const maxGap = gaps.length ? Math.max(...gaps.map(Math.abs)) : null;
  log.push(`wallet to shop: ${frames.length} frames read, ${riding.length} while the cart bar was above the nav; tab to bar gap at most ${maxGap} px ${maxGap !== null && maxGap <= 2 ? '(ok, joined)' : '(FAIL)'}`);
  require('fs').writeFileSync(`${OUT}/turn-frames.json`, JSON.stringify(frames, null, 1));
  await p.screenshot({ path: `${OUT}/4-shop-settled.png` });

  // 3. the Blinko tab
  await p.goto(APP + '/blinko.html', { waitUntil: 'load' }); await wait(1500);
  const b = await geo();
  log.push(`blinko: tab bottom ${b.boxBottom}, Play Blinko bar top ${b.barTop}: ${Math.abs(b.barTop - b.boxBottom) <= 2 ? 'ok, the tab stands on the bar' : 'FAIL'}`);
  await p.screenshot({ path: `${OUT}/5-blinko.png` });
  await ctx.close(); await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log('FAIL', e.message); process.exit(0); });
