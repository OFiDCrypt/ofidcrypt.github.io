// Pictures for the blinko-nav-page change (pictures-only branch, never merged).
// For each width: the lower nav with the Blinko button marked, then where a tap on it lands, before (redesign) and after.
// Usage: node blinko-nav.js <beforeBase> <afterBase> <outDir>
const { chromium } = require('playwright');
const fs = require('fs');
const [before, after, out] = process.argv.slice(2);
const MARK = '.tabs a[aria-label*="Blinko"]{outline:3px solid #ff3b30;outline-offset:-3px}';

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    for (const [tag, base] of [['before', before], ['after', after]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      // giddys.ca pages come from this branch's own files, so the "after" tap shows this Blinko page
      await page.route(/^https:\/\/(www\.)?giddys\.ca\//, async (r) => {
        const u = new URL(r.request().url());
        let p = u.pathname === '/' ? '/index.html' : u.pathname;
        if (!/\.[a-z0-9]+$/i.test(p)) p += '.html';
        const res = await fetch(base + p + u.search);
        return r.fulfill({ status: res.status, contentType: res.headers.get('content-type') || undefined, body: Buffer.from(await res.arrayBuffer()) });
      });
      await page.goto(base + '/shop.html', { waitUntil: 'load' });
      await page.waitForTimeout(2500);
      await page.addStyleTag({ content: MARK });
      const nav = await page.$('.tabs');
      const box = await nav.boundingBox();
      await page.screenshot({ path: `${out}/${w}-${tag}-nav.png`, clip: { x: 0, y: Math.max(0, box.y - 120), width: w, height: box.height + 120 } });
      const href = await page.$eval('.tabs a[aria-label*="Blinko"]', (a) => a.getAttribute('href') + ' | ' + a.getAttribute('aria-label'));
      await page.tap('.tabs a[aria-label*="Blinko"]');
      await page.waitForLoadState('load').catch(() => {});
      await page.waitForTimeout(5000);
      await page.screenshot({ path: `${out}/${w}-${tag}-after-tap.png` });
      console.log(`ok ${w} ${tag} button=${href} landed=${page.url()}`);
      await ctx.close();
    }
  }
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
