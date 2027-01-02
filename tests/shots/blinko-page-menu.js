// Pictures for blinko-page-menu (pictures-only branch, never merged): the Blinko page at its top and at its end,
// before (redesign) and after (the lower nav with Blinko lit). Usage: node blinko-page-menu.js <beforeBase> <afterBase> <outDir>
const { chromium } = require('playwright');
const [before, after, out] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    for (const [tag, base] of [['before', before], ['after', after]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.route(/^https:\/\/(www\.)?giddys\.ca\//, async (r) => {
        const u = new URL(r.request().url());
        let p = u.pathname === '/' ? '/index.html' : u.pathname;
        if (!/\.[a-z0-9]+$/i.test(p)) p += '.html';
        const res = await fetch(base + p + u.search);
        return r.fulfill({ status: res.status, contentType: res.headers.get('content-type') || undefined, body: Buffer.from(await res.arrayBuffer()) });
      });
      await page.goto(base + '/blinko.html', { waitUntil: 'load' });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${out}/${w}-${tag}-top.png` });
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${out}/${w}-${tag}-end.png` });
      // The page's last line must sit above the nav, not under it
      const fit = await page.evaluate(() => {
        const nav = document.querySelector('.tabs'); const last = document.querySelector('.footer .sf-bottom') || document.querySelector('footer');
        if (!nav) return 'no nav';
        const n = nav.getBoundingClientRect(), l = last.getBoundingClientRect();
        return `nav ${Math.round(n.height)}px, lit=${nav.querySelector('[aria-current="page"]')?.getAttribute('aria-label')}, footer end ${Math.round(l.bottom)} vs nav top ${Math.round(n.top)} -> ${l.bottom <= n.top + 1 ? 'clear' : 'COVERED'}`;
      });
      console.log(`ok ${w} ${tag} ${fit}`);
      await ctx.close();
    }
  }
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
