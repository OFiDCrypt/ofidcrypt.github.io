// Pictures of the Cards page banner (giddys.ca/collectibles) before and after the blog page banner (Madden, Dec 31).
// Pictures-only branch cards-page-banner-shots: never merge.
//   node shots/cards-banner.js <before base> <after base> <out dir>
const { chromium } = require('playwright');
const [, , BEFORE, AFTER, OUT] = process.argv;
const sizes = [{ w: 320, h: 720 }, { w: 412, h: 915 }];

(async () => {
  const browser = await chromium.launch();
  for (const { w, h } of sizes) {
    for (const [name, base] of [['before', BEFORE], ['after', AFTER]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      await page.goto(base + '/collectibles.html', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}/${w}-${name}-first-screen.png` });
      const top = await page.$('.hero.has-banner');
      if (top) await top.screenshot({ path: `${OUT}/${w}-${name}-header.png` });
      const info = await page.evaluate(() => {
        const a = [...document.querySelectorAll('.banner a')].map((x) => ({ cls: x.className, href: x.href, h: Math.round(x.getBoundingClientRect().height), w: Math.round(x.getBoundingClientRect().width) }));
        const img = document.querySelector('.banner a img');
        return { links: a, img: img && { src: img.currentSrc, loaded: img.complete && img.naturalWidth > 0 } };
      });
      console.log(w, name, JSON.stringify(info));
      await ctx.close();
    }
    // The post page with its new tag labels (after only)
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(AFTER + '/blog/giddys-blinko-2-0.html', { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${OUT}/${w}-after-blog-post-tags.png` });
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
