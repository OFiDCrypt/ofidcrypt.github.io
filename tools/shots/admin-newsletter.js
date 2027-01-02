// Pictures only (branch admin-newsletter-shots, never merge): admin.ofidcrypt.com/newsletter, dark, phone and desktop.
// The page is served from this checkout; every request to admin.ofidcrypt.com is answered from the local server, and the two
// admin APIs the page calls are answered here (me: the owner; newsletter/test: sent), so nothing leaves the runner.
// Run: node tools/shots/admin-newsletter.js http://localhost:8140 /tmp/shots
const { chromium } = require('playwright');

const [base, out] = process.argv.slice(2);
const lines = [];
const check = (ok, what) => lines.push(`${ok ? 'ok' : 'FAIL'} ${what}`);

async function shoot(browser, width, height, name) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: 'dark' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let sentBody = null;
  await page.route('https://admin.ofidcrypt.com/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/admin/api/me') return route.fulfill({ json: { owner: true, scope: 'all' } });
    if (url.pathname === '/admin/api/newsletter/test') {
      sentBody = route.request().postData();
      return route.fulfill({ json: { sent: true } });
    }
    const file = url.pathname === '/newsletter' ? '/admin/newsletter.html' : url.pathname.replace(/^\/admin-nav/, '/admin/admin-nav');
    return route.fulfill({ response: await page.request.fetch(base + file) });
  });
  await page.goto('https://admin.ofidcrypt.com/newsletter');
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${name}-1-page.png`, fullPage: true });
  check(await page.locator('#send').isVisible(), `${name}: the Send test newsletter button shows`);
  check((await page.locator('.header .nav').innerText()).includes('Content'), `${name}: the OFiDCrypt menu shows Content`);

  await page.fill('#to', 'a@b.com, c@d.com');
  await page.click('#send');
  check((await page.locator('#status').innerText()).includes('one email address'), `${name}: a list is refused on the page`);
  await page.fill('#to', 'you@example.com');
  await page.click('#send');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}-2-confirm.png` });
  await page.click('#confirm button[value="yes"]');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${name}-3-sent.png`, fullPage: true });
  check(sentBody === '{"to":"you@example.com"}', `${name}: one address sent (${sentBody})`);
  check(errors.length === 0, `${name}: no script errors ${errors.join(' | ')}`);
  await page.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await shoot(browser, 412, 915, 'phone');
    await shoot(browser, 1280, 800, 'desktop');
  } finally {
    await browser.close();
  }
  console.log(lines.join('\n'));
})();
