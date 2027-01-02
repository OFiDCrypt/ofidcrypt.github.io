// Pictures of the tokens page's faucet box (giddys.ca/tokens, developer panel) on phone widths, before (redesign) and after (this
// branch). The engine and Google are stand-ins (Playwright routes): nothing reaches them. Run by .github/workflows/faucet-shots.yml.
//   node cloudflare/shots/faucet-shots.js http://localhost:8140 /tmp/shots after
const { chromium } = require('playwright');
const [base, out, tag] = process.argv.slice(2);
const FAUCET = '52mGgDZM8CzboMZ95DM3djebjTZnXX9nshzaai2YGe8G';
const INFO = { on: true, network: 'devnet', everyHours: 24, dailyCap: 100, leftToday: 100, botCheck: 'recaptcha', faucetAddress: FAUCET, sol: 1,
  drip: [{ id: 'giddy', symbol: 'tGIDDY', amount: '25' }, { id: 'cadg', symbol: 'tCADG', amount: '25' }, { id: 'expb', symbol: 'tEXPB', amount: '800000' }] };
// Google's box stand-in: the real sizes, 304 x 78 (normal) and 164 x 144 (compact)
const GOOGLE = `window.grecaptcha = { render(el, o) { const f = document.createElement('iframe'); const c = o.size === 'compact';
  f.style.cssText = 'border:0;width:' + (c ? 164 : 304) + 'px;height:' + (c ? 144 : 78) + 'px;background:#222;display:block';
  el.appendChild(f); return 1; }, getResponse() { return 'answer'; }, reset() {} };`;

(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 393, 412]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
    await page.route('https://points.giddys.ca/**', (r) => r.request().method() === 'POST'
      ? r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: { code: 'not_a_wallet', message: 'send to your own wallet' } }) })
      : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(INFO) }));
    await page.route('https://www.google.com/recaptcha/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: GOOGLE }));
    await page.route(/^https:\/\/(?!points\.giddys\.ca|www\.google\.com)/, (r) => r.abort());
    await page.goto(`${base}/tokens.html#developers`, { waitUntil: 'load' });
    await page.evaluate(() => { const d = document.querySelector('details.dev'); d.open = true; d.dispatchEvent(new Event('toggle')); });
    await page.waitForTimeout(800);
    const form = page.locator('#faucet');
    await form.scrollIntoViewIfNeeded();
    await form.screenshot({ path: `${out}/${tag}-${w}-empty.png` });
    await page.fill('#f-addr', FAUCET);
    await page.click('[data-faucet-send]');
    await page.waitForTimeout(500);
    await form.screenshot({ path: `${out}/${tag}-${w}-own-wallet.png` });
    const clipped = await page.evaluate(() => { const b = document.querySelector('[data-faucet-check]'), f = b && b.querySelector('iframe'); return b && f ? f.getBoundingClientRect().right > b.getBoundingClientRect().right + 0.5 : null; });
    console.log(`${clipped ? 'FAIL' : 'ok'} ${tag} ${w}px: bot check ${clipped ? 'cut off' : 'fits'}; message "${(await page.textContent('[data-faucet-msg]')).trim()}"`);
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
