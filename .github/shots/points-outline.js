// Pictures and checks for the app's Points page outline (side branch points-outline only; leave this file and its workflow
// out when merging). Usage: node points-outline.js <app www base> <out dir>
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, text) => console.log(`${ok ? 'ok' : 'FAIL'} ${text}`);
(async () => {
  const browser = await chromium.launch();
  const page = async (width, file) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    const p = await ctx.newPage();
    await p.goto(`${base}/${file}`, { waitUntil: 'load' }); await sleep(1500);
    return { ctx, p };
  };
  const outline = (p) => p.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
    const lit = [...document.querySelectorAll('.tabs a[aria-current="page"]')].map((a) => a.getAttribute('aria-label'));
    return { header: box('.header'), menuBtn: box('.menu-btn'), brand: document.querySelector('.brand')?.textContent.trim(), cart: !!document.querySelector('.header .cartbtn'),
      tabs: box('.tabs'), lit, footer: !!document.querySelector('footer.site-footer'), h1: box('main h1'), wrap: box('main .wrap'), font: getComputedStyle(document.querySelector('main h1')).fontSize };
  });
  for (const width of [390, 320]) {
    const shop = await page(width, 'shop.html'); const s = await outline(shop.p);
    await shop.p.screenshot({ path: `${out}/${width}-shop-top.png` }); await shop.ctx.close();
    const pts = await page(width, 'points.html'); const o = await outline(pts.p);
    console.log(`info ${width}px shop ${JSON.stringify(s)}`); console.log(`info ${width}px points ${JSON.stringify(o)}`);
    report(o.header && s.header && o.header.h === s.header.h && o.header.y === s.header.y, `${width}px header same height and place as the shop's (${o.header?.h} vs ${s.header?.h})`);
    report(o.menuBtn && s.menuBtn && o.menuBtn.x === s.menuBtn.x && o.menuBtn.w === s.menuBtn.w, `${width}px menu button where the shop's is`);
    report(!o.cart && o.brand === "Giddy's Points", `${width}px brand reads Giddy's Points, no cart (${o.brand})`);
    report(JSON.stringify(o.lit) === '["Points"]', `${width}px lower nav: only Points lit (${o.lit.join(', ')})`);
    report(o.tabs && s.tabs && o.tabs.y === s.tabs.y && o.tabs.h === s.tabs.h, `${width}px lower nav same place and height as the shop's`);
    report(o.wrap && s.wrap && o.wrap.x === s.wrap.x && o.wrap.w === s.wrap.w, `${width}px page margins match the shop's (${o.wrap?.x}px / ${s.wrap?.x}px)`);
    report(o.footer, `${width}px footer present`);
    await pts.p.screenshot({ path: `${out}/${width}-points-top.png` });
    await pts.p.click('.menu-btn'); await sleep(500);
    const open = await pts.p.evaluate(() => document.querySelector('.menu-btn').getAttribute('aria-expanded'));
    report(open === 'true', `${width}px menu opens (${open})`);
    await pts.p.screenshot({ path: `${out}/${width}-points-menu.png` });
    await pts.p.click('.menu-btn'); await sleep(500);
    await pts.p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await sleep(800);
    await pts.p.screenshot({ path: `${out}/${width}-points-bottom.png` });
    await pts.ctx.close();
  }
  const wide = await page(1280, 'points.html'); await wide.p.screenshot({ path: `${out}/1280-points.png` }); await wide.ctx.close();
  await browser.close();
})();
