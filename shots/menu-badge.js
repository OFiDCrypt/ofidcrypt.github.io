// Menu button with the signed-in badge, closed and open, at 320 and 412 px. Pictures-only branch (menu-badge-shots).
//   node menu-badge.js <label> <base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [LABEL, BASE, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 700 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`try { localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Tokin', picture: '' })); } catch (e) {}`);
    const p = await ctx.newPage();
    await p.goto(BASE + '/index.html', { waitUntil: 'load' }); await wait(1500);
    const clip = { x: 0, y: 0, width: w, height: 72 };
    await p.screenshot({ path: `${OUT}/${LABEL}-${w}-1-closed.png`, clip });
    const info = await p.evaluate(() => { const b = document.querySelector('.menu-btn .account-badge'); return b ? { text: b.textContent, lines: getComputedStyle(b.querySelector('span')).height } : null; });
    console.log(LABEL, w, JSON.stringify(info));
    await p.locator('.menu-btn').click(); await wait(500);
    await p.screenshot({ path: `${OUT}/${LABEL}-${w}-2-open.png`, clip });
    await ctx.close();
  }
  await browser.close();
})();
