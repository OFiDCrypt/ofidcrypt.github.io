// The swap sheet with a Demo mode amount filled in (a second sheet instance bound to the page's sheet, fake balance and prices,
// since no wallet can connect here), at 320 and 412 px. Pictures-only (wallet-look-shots).
//   node swap-sum.js <label> <base url> <web|app> <out folder>
'use strict';
const { chromium } = require('playwright');
const [LABEL, BASE, KIND, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 760], [412, 880]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('pageerror', LABEL, w, e.message));
    await p.goto(BASE + '/wallet.html', { waitUntil: 'load' });
    await wait(2500);
    await p.evaluate(async () => {
      const { createSwapSheet } = await import('/liquidity/wallet/swap-sheet.js');
      const prices = { SOL: 60.2, USDC: 1, EXPB: 0.000015, GIDDY: 0.72, CADG: 0.72 };
      window.__s = createSwapSheet({
        root: document.getElementById('swap-sheet'), tokens: window.OFID_TOKENS, symbols: ['SOL', 'USDC', 'EXPB', 'GIDDY', 'CADG'],
        label: (s) => (s === 'EXPB' ? 'eXPB' : s), balanceText: (s) => (s === 'SOL' ? '18.11985008' : '0'), only: () => ['SOL', 'USDC', 'EXPB', 'GIDDY'],
        pool: () => null, priceUsd: (s) => prices[s] || 0, money: (u) => `$${u.toFixed(2)} USD`, connected: () => true, connect: () => {}, swap: async () => ({}),
      });
      window.__s.open('SOL', 'EXPB');
    });
    await wait(1200);
    await p.fill('#swapAmount', '4.52783752');
    await wait(600);
    await p.evaluate(() => document.querySelector('#swap-sheet .swap-pair').scrollIntoView({ block: 'start' }));
    await wait(300);
    const r = await p.evaluate(() => {
      const a = document.querySelector('#swap-sheet .swap-pair').getBoundingClientRect();
      const c = document.querySelector('#swap-sheet .swap-sum').getBoundingClientRect();
      const worth = document.getElementById('swapWorth'), get = document.getElementById('swapGet');
      return { y: Math.max(0, a.top - 8), h: c.bottom - a.top + 16, worth: worth.textContent, get: get.textContent,
        worthH: Math.round(worth.getBoundingClientRect().height), getH: Math.round(get.getBoundingClientRect().height) };
    });
    await p.screenshot({ path: `${OUT}/${LABEL}-${w}-swap-sum.png`, clip: { x: 0, y: r.y, width: w, height: Math.min(h - r.y, r.h) } });
    console.log(`info ${LABEL}-${w} sum: worth "${r.worth}" (${r.worthH}px tall), get "${r.get}" (${r.getH}px tall)`);
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.log('error', e.message); });
