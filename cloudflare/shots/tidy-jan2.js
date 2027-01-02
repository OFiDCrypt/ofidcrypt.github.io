// Pictures only (branch tidy-jan2-shots, never merge): wallet.html and shop.html before and after the Jan 2 tidy, dark, 412 px.
//   node cloudflare/shots/tidy-jan2.js http://localhost:8151 http://localhost:8152 /tmp/shots
// Also prints whether the wallet's list rows (ONE KIN community and Kinnected) are the same markup before and after,
// the account button's state with a saved wallet, the copy tick, and any page errors.
const { chromium } = require('playwright');
const path = require('node:path');
const [before, after, out] = process.argv.slice(2);
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // a made-up saved address: the page shows it, nothing is signed

(async () => {
  const browser = await chromium.launch();
  const rows = {};
  for (const [tag, base] of [['before', before], ['after', after]]) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Only this page's own server answers; price, balance and wallet servers stay out, the same before and after
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(base) || route.request().resourceType() === 'image') return route.continue();
      return route.abort();
    });

    await page.goto(`${base}/wallet.html`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, `${tag}-wallet-top.png`) });
    await page.click('#community-header');
    await page.waitForTimeout(700);
    await page.click('#kinnected-header');
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.getElementById('community-header').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `${tag}-wallet-onekin.png`) });
    await page.evaluate(() => document.getElementById('kinnected-header').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(out, `${tag}-wallet-kinnected.png`) });
    rows[tag] = await page.evaluate(() => [...document.querySelectorAll('#community-content .trow')].map((r) => {
      const c = r.cloneNode(true);
      c.querySelectorAll('img').forEach((i) => { i.removeAttribute('onload'); i.classList.remove('is-ready'); if (!i.className) i.removeAttribute('class'); });
      return c.outerHTML;
    }));
    const faded = await page.evaluate(() => [...document.querySelectorAll('#kinnected-content img[data-fade]')].filter((i) => i.complete && i.naturalWidth && !i.classList.contains('is-ready')).length);
    console.log(tag, 'rows', rows[tag].length, 'loaded Kinnected coins still hidden:', faded);

    // A saved wallet: the header shows CONNECTED with the live dot, and Get started turns into the address
    await page.evaluate((a) => localStorage.setItem('wallet_address', a), ADDR);
    await page.goto(`${base}/wallet.html`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    const head = await page.evaluate(() => {
      const b = document.getElementById('addWalletBtn');
      return { text: document.getElementById('walletBtnText')?.innerText, dot: b && getComputedStyle(b.querySelector('i')).backgroundColor,
        pill: document.getElementById('getStartedContainer')?.dataset.state };
    });
    console.log(tag, 'saved wallet:', JSON.stringify(head));
    await page.screenshot({ path: path.join(out, `${tag}-wallet-connected.png`) });
    await page.evaluate(() => { navigator.share = undefined; });
    await page.click('#shareWalletBtn');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(out, `${tag}-wallet-copied.png`), clip: { x: 0, y: 0, width: 412, height: 430 } });
    console.log(tag, 'copied tick:', await page.evaluate(() => document.getElementById('shareWalletBtn').innerHTML.slice(0, 60)));

    await page.goto(`${base}/shop.html`, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, `${tag}-shop.png`) });
    console.log(tag, 'page errors:', errors.length ? errors.join(' | ') : 'none');
    await ctx.close();
  }
  const same = rows.before.length === rows.after.length && rows.before.every((r, i) => r === rows.after[i]);
  console.log('wallet list rows the same before and after:', same);
  if (!same) rows.before.forEach((r, i) => { if (r !== rows.after[i]) console.log('DIFF', i, '\n', r, '\n', rows.after[i]); });
  await browser.close();
})();
