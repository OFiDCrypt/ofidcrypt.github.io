// Pictures only (branch privacy-cookies-shots, never merge): ONE Kin page and privacy policy, dark, phone and computer widths.
//   node cloudflare/shots/privacy-cookies.js http://localhost:8153 /tmp/shots
// Prints whether X's script was asked for before the tap (it must not be), and any page errors.
const { chromium } = require('playwright');
const path = require('node:path');
const [base, out] = process.argv.slice(2);
const SIZES = [['phone', { width: 412, height: 900 }, true], ['computer', { width: 1280, height: 900 }, false]];

(async () => {
  const browser = await chromium.launch();
  for (const [name, viewport, mobile] of SIZES) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, colorScheme: 'dark' });
    const page = await ctx.newPage();
    const errors = [];
    const xAsks = [];
    page.on('pageerror', (e) => errors.push(`${page.url().split('/').pop()}: ${e.message} @ ${(e.stack || '').split('\n')[1] || ''}`));
    page.on('request', (r) => { if (r.url().includes('twitter.com') || r.url().includes('x.com')) xAsks.push(r.url()); });

    await page.goto(`${base}/kincommunity.html`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.getElementById('vision').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, `${name}-onekin-before-tap.png`) });
    await page.locator('.tap-load-btn').first().screenshot({ path: path.join(out, `${name}-button-close.png`) }).catch(() => {});
    console.log(name, 'buttons:', await page.locator('.tap-load-btn').count(), '| X asked for before the tap:', xAsks.length);
    await page.locator('.tap-load-btn').first().click();
    await page.waitForTimeout(6000);
    await page.evaluate(() => document.getElementById('vision').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, `${name}-onekin-after-tap.png`) });
    console.log(name, 'buttons left:', await page.locator('.tap-load-btn').count(), '| X asked for after the tap:', xAsks.length > 0,
      '| posts drawn by X:', await page.locator('iframe[id^="twitter-widget"]').count());

    await page.goto(`${base}/docs/privacy-policy.html`, { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, `${name}-privacy-top.png`) });
    await page.evaluate(() => scrollTo(0, document.getElementById('cookies').getBoundingClientRect().top + scrollY - 110));
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(out, `${name}-privacy-cookies.png`) });
    console.log(name, 'page errors:', errors.length ? errors.join(' | ') : 'none');
    await ctx.close();
  }
  await browser.close();
})();
