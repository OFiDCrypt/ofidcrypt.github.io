// Pictures of Madden's Dec 29 ask (wallet top module and flag on the website, the cart bar with its count, the added-item pop-up
// from behind the lower nav), before and after, website and app, at 320 and 412 px, dark. Branch-only (wallet-look-shots).
//   node wallet-look.js <label> <base url> <web|app> <out folder>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [LABEL, BASE, KIND, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const say = (s) => { log.push(s); console.log(s); };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 640], [412, 880]]) {
    for (const demo of KIND === 'app' ? [false, true] : [false]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      if (demo) await ctx.addInitScript(`try { localStorage.setItem('ofid_wallet', JSON.stringify({ address: 'DemoTestWa11et1111111111111111111111111111' })); localStorage.setItem('lq-demo-wallet', 'DemoTestWa11et1111111111111111111111111111'); sessionStorage.setItem('lq-demo-risen', '1'); } catch (e) {}`);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => say(`pageerror ${LABEL} ${w} ${e.message}`));
      const tag = `${LABEL}-${w}${demo ? '-demo' : ''}`;

      if (!demo) {
        // Wallet: the top module with no wallet, then with a balance played through the card's own module
        await p.goto(BASE + '/wallet.html', { waitUntil: 'load' }); await wait(3000);
        const clip = await p.evaluate(() => { const r = document.querySelector('.total').getBoundingClientRect(); return { x: 0, y: 0, width: innerWidth, height: Math.min(innerHeight, Math.ceil(r.bottom + 12)) }; });
        await p.screenshot({ path: `${OUT}/${tag}-wallet-1-no-wallet.png`, clip });
        await p.evaluate(async () => {
          const m = await import('/liquidity/wallet/balance-total.js');
          m.showSplit({ EXPB: '$43.83', GIDDY: '$1,128.47', SOL: '$303.32', USDC: '$0.00' });
          m.showTotal('loading'); await new Promise((r) => setTimeout(r, 700));
          m.showTotal('value', '$1,475.62');
        });
        await wait(1500);
        await p.screenshot({ path: `${OUT}/${tag}-wallet-2-balance.png`, clip });
        const W = await p.evaluate(() => ({ pole: !!document.querySelector('.amount-pole'), dots: document.querySelectorAll('.split + .row-dots button').length,
          ring: Math.round(document.querySelector('.total .ring').getBoundingClientRect().width), menu: !!document.querySelector('.header .menu-btn'), fits: document.scrollingElement.scrollWidth <= innerWidth + 1 }));
        say(`info ${tag} wallet: pole ${W.pole}, dots ${W.dots}, logo ${W.ring}px, menu button ${W.menu}, fits ${W.fits}`);
      }

      // Shop: add an item, catch the pop-up on its way up and once it's up, then the bar alone once it has gone
      await p.goto(BASE + '/shop.html', { waitUntil: 'load' });
      await p.waitForSelector('[data-add]', { timeout: 20000 }).catch(() => say(`FAIL ${tag}: no Add button`));
      await wait(1500);
      await p.screenshot({ path: `${OUT}/${tag}-shop-1-empty.png` });
      const add = p.locator('[data-add]').first();
      await add.scrollIntoViewIfNeeded(); await wait(400);
      await add.click();
      await wait(330); await p.screenshot({ path: `${OUT}/${tag}-shop-2-rising.png` });
      await wait(700); await p.screenshot({ path: `${OUT}/${tag}-shop-3-added.png` });
      const S = await p.evaluate(() => {
        const r = (s) => { const el = document.querySelector(s); return el && el.getClientRects().length ? el.getBoundingClientRect() : null; };
        const pop = r('#toast'), bar = r('#cartBar .btn') && r('#cartBar'), tabs = r('body > .tabs'), demo = r('.lq-demo-tab.on');
        return { pop: pop && { top: Math.round(pop.top), bottom: Math.round(pop.bottom), w: Math.round(pop.width) }, barTop: bar ? Math.round(bar.top) : null, barBottom: bar ? Math.round(bar.bottom) : null,
          tabsTop: tabs ? Math.round(tabs.top) : null, demoTop: demo ? Math.round(demo.top) : null, text: document.getElementById('toast')?.textContent,
          count: document.getElementById('cartBarCount')?.textContent ?? document.getElementById('bubbleCount')?.textContent, fits: document.scrollingElement.scrollWidth <= innerWidth + 1 };
      });
      say(`info ${tag} shop: ${JSON.stringify(S)}`);
      if (S.barTop != null && S.pop) say(`${Math.abs(S.pop.bottom - S.barTop) <= 1 ? 'ok' : 'FAIL'} ${tag}: pop-up stands on the cart bar (${S.pop.bottom} vs ${S.barTop})`);
      if (S.barBottom != null && S.tabsTop != null) say(`${Math.abs(S.barBottom - S.tabsTop) <= 1 ? 'ok' : 'FAIL'} ${tag}: cart bar sits on the lower nav (${S.barBottom} vs ${S.tabsTop})`);
      await wait(2600); await p.screenshot({ path: `${OUT}/${tag}-shop-4-bar.png` });
      // A second item: the count goes to 2 and the pop-up rises again from behind the bar
      await p.locator('[data-add]').nth(1).click().catch(() => p.locator('[data-add]').first().click());
      await wait(1000); await p.screenshot({ path: `${OUT}/${tag}-shop-5-second.png` });
      await ctx.close();
    }
  }
  await browser.close();
  fs.appendFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.log('error', e.message); process.exit(1); });
