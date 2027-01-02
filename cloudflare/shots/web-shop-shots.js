// Pictures of the website shop at a phone width, before (redesign) and after (web-shop-fixes): a tester's saved wallet with the
// Demo checkout on (the server's answer is stood in for), then one item in the cart. Everything outside the page is aborted.
// Run by .github/workflows/web-shop-shots.yml:  node cloudflare/shots/web-shop-shots.js http://localhost:8150 /tmp/shots after
const { chromium } = require('playwright');
const [base, out, tag] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.addInitScript(() => localStorage.setItem('ofid_wallet', JSON.stringify({ address: 'TesterWa11et1111111111111111111111111111111', walletName: 'Demo' })));
  await page.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(base)) return route.continue();
    if (/\/api\/test-shop(\?|$)/.test(u)) return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ success: true, on: true, products: [], tokens: [{ sym: 'SOL', mint: 'So11111111111111111111111111111111111111112' }] }) });
    return route.abort();
  });
  await page.goto(`${base}/shop.html`, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const r = await page.evaluate(() => {
    const t = document.querySelector('.lq-demo-tab');
    const cs = (sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return c.transitionDuration + ' ' + c.transitionTimingFunction; };
    return { demoTab: Boolean(t && t.classList.contains('on')), game: document.querySelector('nav.tabs a[title*="linko"]')?.getAttribute('href'), cartBar: cs('.cart-bar'), sheet: cs('.bsheet') };
  });
  await page.screenshot({ path: `${out}/${tag}-1-open.png` });
  const add = page.locator('[data-add]').first();
  if (await add.count()) { await add.click(); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${tag}-2-rising.png` }); await page.waitForTimeout(3200); await page.screenshot({ path: `${out}/${tag}-3-cart.png` }); }
  console.log(tag, JSON.stringify(r));
  await browser.close();
})();
