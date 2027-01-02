// Pictures of the Blinko level builder's right-hand panel (Theme, Swap looks) at phone widths, closed and with every drop-down open.
// Branch builder-looks-tidy-shots only (never merged). Usage: node builder-looks-shots.js <base url> <out dir> <label>
// Also reports any tile or button that runs past its card, and whether the page is wider than the screen (the iPhone bug).
const { chromium, devices } = require('playwright');
const [base, out, label] = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 393]) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: w, height: 852 } });
    const page = await ctx.newPage();
    await page.goto(base + '/apps/giddys-blinko/builder/', { waitUntil: 'load' });
    await page.waitForSelector('#looks .bl-thumb', { timeout: 60000 });
    await page.waitForTimeout(2500);
    const check = () => page.evaluate(() => {
      const bad = [];
      document.querySelectorAll('.bl-side .bl-card').forEach(card => {
        const c = card.getBoundingClientRect();
        card.querySelectorAll('button, img').forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.width && (r.right > c.right + 1 || r.left < c.left - 1)) bad.push((el.className || el.tagName) + ' ' + Math.round(r.right - c.right) + 'px');
        });
      });
      return { wide: document.documentElement.scrollWidth - innerWidth, bad: bad.slice(0, 6), count: bad.length };
    });
    const side = page.locator('.bl-side');
    const shut = await check();
    await side.screenshot({ path: `${out}/${label}-${w}-closed.png` });
    console.log(`${shut.count || shut.wide > 0 ? 'FAIL' : 'ok'} ${label} ${w} closed: page ${shut.wide}px wider than screen, ${shut.count} past their card ${shut.bad.join(', ')}`);
    const more = page.locator('[data-more]');
    for (let i = 0; i < await more.count(); i++) if (await more.nth(i).isVisible()) await more.nth(i).click();
    if (await more.count()) {
      await page.waitForTimeout(700);
      const open = await check();
      await side.screenshot({ path: `${out}/${label}-${w}-open.png` });
      console.log(`${open.count || open.wide > 0 ? 'FAIL' : 'ok'} ${label} ${w} open: page ${open.wide}px wider than screen, ${open.count} past their card ${open.bad.join(', ')}`);
    }
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.log('FAIL ' + label + ' ' + e.message); process.exit(1); });
