// Pictures of Madden's Dec 29 16:54 and 16:56 asks: where the shop's "added" message and the Demo mode tab sit, before and after,
// website and app, at 320 and 412 px, with and without Demo mode. Branch-only (wallet-look-shots).
//   node nav-pop-spot.js <label> <base url> <web|app> <out folder>
// Cases: A) scrolled into the page; B) the phone browser's address bar hidden (Chrome on Android then reports a page height
// 56 px shorter than the screen the fixed bars sit on, which is what put the message behind the cart button); C) a long item
// name; D) scroll down then back up (the Demo mode tab steps away, then comes back).
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [LABEL, BASE, KIND, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const say = (s) => { log.push(s); console.log(s); };
const WALLET = 'DemoTestWa11et1111111111111111111111111111';

const measure = (p) => p.evaluate(() => {
  const box = (el) => (el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' ? el.getBoundingClientRect() : null);
  const pop = box(document.querySelector('.nav-pop.on')), bar = box(document.querySelector('#cartBar.is-on'));
  const demo = box(document.querySelector('.lq-demo-tab.on')), tabs = box(document.querySelector('body > .tabs'));
  const r = (b) => b && { top: Math.round(b.top), bottom: Math.round(b.bottom) };
  return { pop: r(pop), popLines: pop ? Math.round(pop.height) : null, bar: r(bar), demo: r(demo), tabs: r(tabs),
    text: document.querySelector('.nav-pop .nav-pop-text')?.textContent || document.querySelector('.nav-pop')?.textContent || '' };
});

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 640], [412, 880]]) {
    {   // The Wallet page's top: the new introduction above the balance card (Madden, Dec 29 17:08)
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      const p = await ctx.newPage();
      await p.goto(BASE + '/wallet.html', { waitUntil: 'load' }); await wait(3000);
      const clip = await p.evaluate(() => { const r = document.querySelector('.total').getBoundingClientRect(); return { x: 0, y: 0, width: innerWidth, height: Math.min(innerHeight, Math.ceil(r.bottom + 12)) }; });
      await p.screenshot({ path: `${OUT}/${LABEL}-${w}-wallet-top.png`, clip });
      const I = await p.evaluate(() => { const el = document.querySelector('.wallet-intro'); return el ? { lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)), text: el.textContent } : null; });
      say(`info ${LABEL}-${w} wallet intro: ${JSON.stringify(I)}`);
      await ctx.close();
    }
    {   // Madden, Dec 29 17:17: the web shop flashed another header on load. Watch the first frames: when the middle first shows,
      // what its heading says then, and what it says once the store's data is in.
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      await ctx.addInitScript(`window.__heroLog = []; (function look() { const m = document.querySelector('main.store'), h1 = document.getElementById('heroTitle');
        if (m && h1) { const e = [Number(getComputedStyle(m).opacity).toFixed(2), h1.textContent.trim(), document.querySelectorAll('#products > *').length];
          const last = window.__heroLog[window.__heroLog.length - 1]; if (!last || last.slice(1).join() !== e.join()) window.__heroLog.push([Math.round(performance.now()), ...e]); }
        if (performance.now() < 5000) requestAnimationFrame(look); })();`);
      const p = await ctx.newPage();
      await p.goto(BASE + '/shop.html', { waitUntil: 'load' }); await wait(4000);
      const L = await p.evaluate(() => window.__heroLog);
      const seen = L.filter((e) => Number(e[1]) > 0.05);
      const firstSeen = seen[0], last = L[L.length - 1];
      say(`info ${LABEL}-${w} shop first frames [ms, middle opacity, heading, products]: ${JSON.stringify(L.slice(0, 12))}`);
      if (firstSeen && last) say(`${firstSeen[2] === last[2] && firstSeen[3] > 0 ? 'ok' : 'FAIL'} ${LABEL}-${w}: the shop's middle first shows with its own heading and products ("${firstSeen[2]}", ${firstSeen[3]} products; final "${last[2]}")`);
      await ctx.close();
    }
    {   // Madden, Dec 29 17:15: in the app the flag and pole shift a little after the balance loads. Watch them from the first frame
      // with a connected (Demo) wallet: every change in the pole's place, the card's place and the row's state, for 8 s; then play
      // a short and a long balance through the card's own module and measure again.
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      await ctx.addInitScript(`try { localStorage.setItem('ofid_wallet', JSON.stringify({ address: '${WALLET}' })); localStorage.setItem('lq-demo-wallet', '${WALLET}'); sessionStorage.setItem('lq-demo-risen', '1'); } catch (e) {}
        window.__poleLog = []; (function look(t0) { const pole = document.querySelector('.amount-pole'), card = document.querySelector('.total'), row = document.getElementById('totalAmount');
          if (pole && card) { const e = [Math.round(pole.getBoundingClientRect().top * 10) / 10, Math.round(card.getBoundingClientRect().top * 10) / 10, Math.round((pole.getBoundingClientRect().top - card.getBoundingClientRect().top) * 10) / 10, row.dataset.state, (document.getElementById('totalValue').textContent || '').slice(0, 14), Math.round(document.querySelector('.header')?.getBoundingClientRect().height || 0)];
            const last = window.__poleLog[window.__poleLog.length - 1]; if (!last || last.slice(1).join() !== e.join()) window.__poleLog.push([Math.round(performance.now()), ...e]); }
          if (performance.now() < 9000) requestAnimationFrame(() => look(t0)); })();`);
      const p = await ctx.newPage();
      await p.goto(BASE + '/wallet.html', { waitUntil: 'load' }); await wait(8000);
      const L = await p.evaluate(() => window.__poleLog);
      say(`info ${LABEL}-${w} flag watch [ms, pole top, card top, pole in card, state, balance, header h]: ${JSON.stringify(L)}`);
      const P = await p.evaluate(async () => {
        const m = await import('/liquidity/wallet/balance-total.js');
        const at = () => Math.round((document.querySelector('.amount-pole').getBoundingClientRect().top - document.querySelector('.total').getBoundingClientRect().top) * 10) / 10;
        const out = { start: at() };
        m.showTotal('loading'); await new Promise((r) => setTimeout(r, 600)); out.loading = at();
        m.showTotal('value', '$1,475.62'); await new Promise((r) => setTimeout(r, 900)); out.short = at();
        m.showTotal('value', '$18,171,721.55'); await new Promise((r) => setTimeout(r, 900)); out.long = at();
        return out;
      });
      say(`${new Set(Object.values(P)).size === 1 ? 'ok' : 'FAIL'} ${LABEL}-${w}: flag pole stays put through loading, short and long balances ${JSON.stringify(P)}`);
      await ctx.close();
    }
    for (const demo of [false, true]) {
      for (const hiddenBar of [false, true]) {
        if (demo && hiddenBar) continue;
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
        if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
        if (demo) await ctx.addInitScript(`try { localStorage.setItem('ofid_wallet', JSON.stringify({ address: '${WALLET}' })); localStorage.setItem('lq-demo-wallet', '${WALLET}'); sessionStorage.setItem('lq-demo-risen', '1'); } catch (e) {}`);
        if (hiddenBar) await ctx.addInitScript(`(() => { const d = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight'); Object.defineProperty(Element.prototype, 'clientHeight', { get() { const v = d.get.call(this); return this === document.documentElement ? v - 56 : v; } }); })();`);
        const p = await ctx.newPage();
        p.on('pageerror', (e) => say(`pageerror ${LABEL} ${w} ${e.message}`));
        const tag = `${LABEL}-${w}${demo ? '-demo' : ''}${hiddenBar ? '-addressbar-hidden' : ''}`;
        await p.goto(BASE + '/shop.html', { waitUntil: 'load' });
        await p.waitForSelector('[data-add]', { timeout: 20000 }).catch(() => say(`FAIL ${tag}: no Add button`));
        await wait(KIND === 'app' ? 6500 : 1500);   // the app's intro video plays first (up to about 5 s)
        // The long name: the Bouncy Balls card if there is one (Madden's picture), else the first card
        const idx = await p.evaluate(() => { const b = [...document.querySelectorAll('[data-add]')]; const i = b.findIndex((x) => /Bouncy/i.test(x.closest('article,li,.card,.ptile,.product,div')?.textContent || '')); return i < 0 ? 0 : i; });
        const add = p.locator('[data-add]').nth(idx);
        await add.scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 120)); await wait(500);
        if (demo) {   // a small scroll back up, so the Demo mode tab is up (scrolling down puts it away)
          for (let k = 0; k < 3; k++) { await p.mouse.wheel(0, -20); await wait(60); }
          await wait(600); await p.screenshot({ path: `${OUT}/${tag}-0-demo-tab-up.png` });
          const Z = await measure(p);
          say(`${Z.demo && Z.bar ? (Math.abs(Z.demo.bottom - Z.bar.top) <= 1 ? 'ok' : 'FAIL') : 'info'} ${tag}: Demo mode tab before adding (${Z.demo?.bottom} vs cart button ${Z.bar?.top}, nav ${Z.tabs?.top})`);
        }
        await add.click();
        if (demo) { await wait(200); await p.screenshot({ path: `${OUT}/${tag}-1-demo-tab-stepping-down.png` }); }
        await wait(demo ? 900 : 700); await p.screenshot({ path: `${OUT}/${tag}-2-added-message.png` });
        const M = await measure(p);
        say(`info ${tag} message: ${JSON.stringify(M)}`);
        if (M.pop && M.bar) say(`${Math.abs(M.pop.bottom - M.bar.top) <= 1 ? 'ok' : 'FAIL'} ${tag}: message stands on the cart button (${M.pop.bottom} vs ${M.bar.top})`);
        else say(`FAIL ${tag}: message ${M.pop ? 'shown' : 'not shown'}, cart button ${M.bar ? 'shown' : 'not shown'}`);
        if (M.pop && M.text) say(`info ${tag} message text "${M.text}" (${M.popLines}px tall)`);
        if (demo) say(`${M.demo ? 'FAIL' : 'ok'} ${tag}: Demo mode tab out of the way while the message shows`);
        await wait(3200); await p.screenshot({ path: `${OUT}/${tag}-3-after.png` });
        const N = await measure(p);
        if (demo) say(`${N.demo && N.bar && Math.abs(N.demo.bottom - N.bar.top) <= 1 ? 'ok' : 'FAIL'} ${tag}: Demo mode tab back on top of the cart button (${N.demo?.bottom} vs ${N.bar?.top})`);
        if (demo) {
          // Scroll down: the tab steps away; to the very end: still away; back up: it returns
          for (let k = 0; k < 6; k++) { await p.mouse.wheel(0, 60); await wait(60); }
          await wait(500); await p.screenshot({ path: `${OUT}/${tag}-4-scrolling-down.png` });
          say(`${(await measure(p)).demo ? 'FAIL' : 'ok'} ${tag}: Demo mode tab away while scrolling down`);
          await p.evaluate(() => scrollTo(0, document.scrollingElement.scrollHeight)); await wait(600);
          await p.screenshot({ path: `${OUT}/${tag}-5-page-end.png` });
          say(`${(await measure(p)).demo ? 'FAIL' : 'ok'} ${tag}: Demo mode tab away at the page's end`);
          for (let k = 0; k < 4; k++) { await p.mouse.wheel(0, -40); await wait(60); }
          await wait(600); await p.screenshot({ path: `${OUT}/${tag}-6-scrolling-up.png` });
          const U = await measure(p);
          say(`${U.demo && U.bar && Math.abs(U.demo.bottom - U.bar.top) <= 1 ? 'ok' : 'FAIL'} ${tag}: Demo mode tab back on scrolling up (${U.demo?.bottom} vs ${U.bar?.top})`);
        }
        await ctx.close();
      }
    }
  }
  await browser.close();
  fs.appendFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.log('error', e.message); process.exit(1); });
