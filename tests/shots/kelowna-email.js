// Pictures of the sign-in code email before and after its footer change (Kelowna, BC -> British Columbia, Canada;
// Madden, Dec 31). Branch kelowna-email-shots only, never merged. The HTML comes from account-service's
// tools/preview-sign-in-email.js (points-engine branch account-service vs kelowna-footer). Nothing is mailed.
const { chromium } = require('playwright');
const path = require('path');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  for (const [scheme, width] of [['light', 412], ['dark', 412], ['dark', 360]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme, deviceScaleFactor: 2 });
    for (const mail of ['giddys-blinko', 'ofidcrypt']) {
      for (const when of ['before', 'after']) {
        await page.goto('file://' + path.resolve(__dirname, 'email', when, mail + '.html'));
        await page.waitForLoadState('networkidle');
        await page.screenshot({ path: `${out}/${mail}-${when}-${scheme}-${width}.png`, fullPage: true });
        const text = await page.evaluate(() => document.body.innerText);
        const want = when === 'before' ? /Kelowna, BC/ : /British\sColumbia,\sCanada/;
        console.log(`${want.test(text) && !(when === 'after' && /Kelowna/i.test(text)) ? 'ok' : 'FAIL'} ${mail} ${when} ${scheme} ${width}: footer text`);
      }
    }
    await page.close();
  }
  await browser.close();
})();
