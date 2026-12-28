// Frames and checks of the Wallet tab's new balance card (Madden, Dec 27): the money boxes as a full-width swipe row with two dots,
// the flag on its pole on the left from the start (no price), the code (CAD) fading in and sliding left after the balance, and its moves.
// The app's Android copy (www) with a stand-in for Capacitor, at 360 and 412 px, dark. The states are played through the card's
// own module (liquidity/wallet/balance-total.js), since no wallet can connect here; each move is filmed and cut into frames.
// Run by hand or by a branch-only workflow:   node wallet-card.js <app base url> <out folder>   (app base url: a server on build-www.js's www)
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };

(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 412]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
      recordVideo: { dir: `${OUT}/video-${w}`, size: { width: w, height: 800 } } });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push(`pageerror ${w} ${e.message}`));
    await p.goto(APP + '/wallet.html', { waitUntil: 'load' }); await wait(2500);
    const shot = (name) => p.screenshot({ path: `${OUT}/${w}-${name}.png`, clip: { x: 0, y: 60, width: w, height: 560 } });

    // Layout checks
    const L = await p.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const dots = [...document.querySelectorAll('.split + .row-dots button')];
      const dot = dots[0]?.getBoundingClientRect();
      const cur = r('.cur-row'), addr = r('.addr-pill'), card = r('.total'), pole = r('.amount-pole');
      return {
        dots: dots.length, dotsShown: !!dots.length && !document.querySelector('.split + .row-dots').hidden,
        aboveAddr: addr && cur ? addr.top - cur.bottom : null,
        belowDots: dot && cur ? cur.top - (dot.top + dot.height / 2 + 3.5) : null,
        slideFull: (() => { const s = document.querySelector('.split'), c = s?.children[0]; return c && Math.abs(c.getBoundingClientRect().width - s.clientWidth) < 1; })(),
        poleInside: pole && card ? pole.right <= card.right - 16 : false,
        fits: document.scrollingElement.scrollWidth <= innerWidth + 1,
      };
    });
    ok(L.dots === 2 && L.dotsShown, `${w}: two dots under the money boxes (${L.dots})`);
    ok(L.slideFull, `${w}: each money box is the row's full width`);
    ok(L.belowDots != null && Math.abs(L.belowDots - L.aboveAddr) <= 1.5, `${w}: dot to currency row ${L.belowDots?.toFixed(1)} px = currency row to address bar ${L.aboveAddr?.toFixed(1)} px`);
    ok(L.fits, `${w}: nothing wider than the screen`);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.amount-pole')).display !== 'none'), `${w}: flag on its pole with no price`);
    // The logo (Madden, Dec 27): smaller, the same gap above it as to its right, its middle under the header's Cart button
    const R = await p.evaluate(() => {
      const ring = document.querySelector('.total .ring').getBoundingClientRect(), card = document.querySelector('.total').getBoundingClientRect();
      const cart = document.querySelector('.header [data-tool="cart"], .header .cartbtn')?.getBoundingClientRect();
      return { size: ring.width, top: ring.top - card.top, right: card.right - ring.right, mid: ring.left + ring.width / 2, cartMid: cart ? cart.left + cart.width / 2 : null };
    });
    ok(R.size <= 40 && Math.abs(R.top - R.right) <= 3.5, `${w}: logo ${R.size}px, gaps above ${R.top.toFixed(1)} and right ${R.right.toFixed(1)}`);
    log.push(`info ${w}: logo middle ${R.mid.toFixed(1)}, Cart button middle ${R.cartMid?.toFixed(1)}`);
    await shot('1-no-wallet');

    // Swipe: the second dot slides to Other money
    await p.locator('.split + .row-dots button').nth(1).click(); await wait(900);
    const second = await p.evaluate(() => document.querySelectorAll('.split + .row-dots button')[1].getAttribute('aria-current'));
    ok(second === 'true', `${w}: tap the second dot -> Other money, its dot lit`);
    await shot('2-other-money');
    await p.locator('.split').evaluate((s) => s.scrollTo({ left: 0 })); await wait(500);

    // The moves, through the card's own module
    await p.evaluate(async () => {
      const m = await import('/liquidity/wallet/balance-total.js');
      window.__card = m;
      m.showSplit({ EXPB: '$43.83', GIDDY: '$1128.47', SOL: '$303.32', USDC: '$0.00' });
    });
    const play = async (name, fn, ms) => { const t0 = Date.now(); await p.evaluate(fn); fs.appendFileSync(`${OUT}/timeline-${w}.txt`, `${name} ${t0}\n`); await wait(ms); };
    const poleTop = () => p.evaluate(() => document.querySelector('.amount-pole').getBoundingClientRect().top);
    // Where each part of the total sits, for the log: the row's font size, the inner row, the balance, the code and the pole
    const where = (label) => p.evaluate((label) => {
      const r = (el) => { const b = el.getBoundingClientRect(); return `${b.top.toFixed(2)}-${b.bottom.toFixed(2)}`; };
      const row = document.getElementById('totalAmount');
      return `${label}: font ${getComputedStyle(row).fontSize} inner ${r(row.querySelector('.amount-in'))} value ${r(document.getElementById('totalValue'))} code ${r(document.getElementById('totalCurrency'))} pole ${r(row.querySelector('.amount-pole'))}`;
    }, label).then((t) => log.push(`info ${w}: ${t}`));
    await where('no wallet');
    const top0 = await poleTop();
    await play('loading', () => window.__card.showTotal('loading'), 900);
    const top1 = await poleTop();
    await shot('3-loading');
    await play('value', () => window.__card.showTotal('value', '$1,676.19'), 700);
    await shot('4-balance');
    const top2 = await poleTop();
    await where('price');
    // The flag stays put (Madden, Dec 27: it rose a fraction when the price came in)
    ok(Math.abs(top1 - top0) < 0.5 && Math.abs(top2 - top0) < 0.5, `${w}: flag stays in place: no wallet ${top0.toFixed(2)}, loading ${top1.toFixed(2)}, price ${top2.toFixed(2)}`);
    const B = await p.evaluate(() => {
      const v = document.getElementById('totalValue').getBoundingClientRect(), c = document.getElementById('totalCurrency').getBoundingClientRect();
      const pole = document.querySelector('.amount-pole').getBoundingClientRect();
      return { codeBottom: c.bottom, valueBottom: v.bottom, poleRight: pole.right, valueLeft: v.left, valueRight: v.right, codeLeft: c.left, codeWidth: c.width };
    });
    ok(B.poleRight <= B.valueLeft, `${w}: flag on its pole to the left of the balance`);
    ok(B.codeLeft >= B.valueRight && B.codeWidth > 4, `${w}: CAD shown after the balance`);
    log.push(`info ${w}: code box bottom ${B.codeBottom.toFixed(1)}, balance box bottom ${B.valueBottom.toFixed(1)} (glyph bottoms: see 4-balance)`);
    await play('to NGN', () => window.__card.setTotalCurrency('NGN'), 300);
    await play('NGN value', () => window.__card.showTotal('value', '\u20a61,824,530.55'), 700);
    await shot('5-ngn');
    ok(await p.evaluate(() => document.getElementById('totalCurrency').textContent === 'NGN' && document.getElementById('totalFlag').textContent === '🇳🇬'), `${w}: NGN flag on the pole and NGN after the balance`);
    ok(await p.evaluate(() => { const a = document.getElementById('totalCurrency').getBoundingClientRect(), c = document.querySelector('.total').getBoundingClientRect(); return a.right <= c.right - 16; }), `${w}: NGN inside the card with the long NGN balance`);
    ok(await p.evaluate(() => document.querySelector('.amount-in').getBoundingClientRect().right <= document.querySelector('.amount').getBoundingClientRect().right + 1), `${w}: long NGN balance fits the card`);
    await play('to CAD', () => window.__card.setTotalCurrency('CAD'), 300);
    await play('CAD value', () => window.__card.showTotal('value', '$1,676.19'), 700);
    await play('disconnect', () => window.__card.showTotal('empty'), 900);
    await shot('6-disconnected');
    ok(await p.evaluate(() => document.getElementById('totalAmount').dataset.state === 'empty' && !document.getElementById('totalValue').textContent), `${w}: back to no wallet`);
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.amount-pole')).display !== 'none' && getComputedStyle(document.getElementById('totalCurrency')).display === 'none'), `${w}: flag stays on the left with no wallet, no CAD`);
    await ctx.close();
  }
  // Desktop (Madden, Dec 27: no swipe row there): Giddy money first on the left, other money to its right, no dots
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' });
    const p = await ctx.newPage();
    await p.goto(APP + '/wallet.html', { waitUntil: 'load' }); await wait(2500);
    const D = await p.evaluate(() => {
      const [a, b] = [...document.querySelectorAll('.split > .split-col')].map((c) => c.getBoundingClientRect());
      const dots = document.querySelector('.split + .row-dots');
      return { side: a && b && Math.abs(a.top - b.top) < 1 && a.right < b.left, first: document.querySelector('.split > .split-col h3')?.textContent, dotsHidden: !dots || dots.hidden };
    });
    ok(D.side && D.first === 'Giddy money', `1280: Giddy money first on the left, other money to its right`);
    ok(D.dotsHidden, `1280: no dots`);
    await p.screenshot({ path: `${OUT}/1280-desktop.png`, clip: { x: 0, y: 60, width: 1280, height: 620 } });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
  fs.writeFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
