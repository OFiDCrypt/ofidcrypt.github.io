// Pictures of the way in to the sign-up page, before (redesign) and after (signup-way-in), at 320 and 412 px (and one
// computer-width header): OFiDCrypt and Giddy's phone menus, the OFiDCrypt header on a computer signed out and in, and the
// sign-up page opened with #store while signed in (the store setup's Business step with its Store email field). The
// account and Commerce services are stood in for; every other outside address is aborted. After the site pictures, the
// "Your store is set up" email sample (cloudflare/shots/store-ready-email.html) in light and dark at 320 and 412.
// Run by .github/workflows/signup-way-in-shots.yml:  node cloudflare/shots/signup-way-in-shots.js http://localhost:8150 /tmp/shots after
const { chromium } = require('playwright');
const path = require('node:path');
const [base, out, tag] = process.argv.slice(2);

const json = (body) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
const OPTIONS = {
  countries: [{ code: 'CA', name: 'Canada', on: true, sell: 'ofid', numbers: [
    { id: 'registration', label: 'business number', required: false, hint: 'The 9 digits from the CRA' },
    { id: 'tax', label: 'GST/HST number', required: false, hint: 'Only if you\u2019re registered' }] }],
  businessTypes: [{ id: 'sole_proprietor', name: 'Sole proprietor' }, { id: 'corporation', name: 'Corporation' }],
  sells: [{ id: 'physical', name: 'Things you ship' }, { id: 'digital', name: 'Digital goods' }],
  plans: [{ id: 'starter', name: 'Starter', note: 'No monthly fee.' }, { id: 'plus', name: 'Plus', soon: true, note: '' }],
  charges: false,
};
function stand(page) {
  return page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.href.startsWith(base)) return route.continue();
    if (route.request().method() === 'OPTIONS') return route.fulfill(json({}));
    if (u.host === 'accounts.ofidcrypt.com') {
      if (u.pathname === '/v1/auth/refresh') return route.fulfill(json({ accessToken: 'at_test', refreshToken: 'rt_test2' }));
      if (u.pathname === '/v1/me') return route.fulfill(json({ id: 'acct_test', emailHint: 's\u2022\u2022\u2022@example.com' }));
      if (u.pathname === '/v1/me/profile') return route.fulfill(json({ profile: { name: 'Sam Lee' } }));
    }
    if (/railway\.app$/.test(u.host)) {
      if (u.pathname === '/v1/commerce/setup/options') return route.fulfill(json(OPTIONS));
      if (u.pathname === '/v1/commerce/me/merchant') return route.fulfill(json({ merchant: null }));
      if (u.pathname === '/v1/concierge/me/seller') return route.fulfill(json({ seller: null }));
      if (u.pathname === '/v1/commerce/me/payouts') return route.fulfill(json({}));
    }
    return route.abort();
  });
}
const SIGNED_IN = () => {
  localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'rt_test' }));
  localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Sam Lee' }));
};

(async () => {
  const browser = await chromium.launch();
  const shot = async (name, width, height, url, { signedIn = false, menu = false, clipHeader = false, wait = 1500, dark = false } = {}) => {
    const phone = width < 900;
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, colorScheme: dark ? 'dark' : 'light' });
    const page = await ctx.newPage();
    if (signedIn) await page.addInitScript(SIGNED_IN);
    await stand(page);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(wait);
    if (menu) { await page.locator('.menu-btn').first().click(); await page.waitForTimeout(700); }
    const info = await page.evaluate(() => ({
      chip: document.querySelector('.header .account-chip')?.getAttribute('href') || null,
      row: document.querySelector('#menu .account-row small')?.textContent || null,
      store: [...document.querySelectorAll('.open-store')].map((a) => a.getAttribute('href')),
      storeEmail: !!document.querySelector('[data-k="semail"], input[name="semail"]'),
    }));
    const file = `${tag}-${name}-${width}.png`;
    if (clipHeader) await page.screenshot({ path: path.join(out, file), clip: { x: 0, y: 0, width, height: 90 } });
    else await page.screenshot({ path: path.join(out, file) });
    console.log(tag, name, width, JSON.stringify(info));
    await ctx.close();
  };
  for (const w of [320, 412]) {
    await shot('ofidcrypt-menu', w, 800, `${base}/index.html`, { menu: true });
    await shot('ofidcrypt-menu-signed-in', w, 800, `${base}/index.html`, { menu: true, signedIn: true });
    await shot('giddys-menu', w, 800, `${base}/giddys/index.html`, { menu: true });
    await shot('signup-store-email', w, 800, `${base}/pages/signup.html#store`, { signedIn: true, wait: 2500 });
  }
  await shot('ofidcrypt-header', 1280, 700, `${base}/index.html`, { clipHeader: true });
  await shot('ofidcrypt-header-signed-in', 1280, 700, `${base}/index.html`, { clipHeader: true, signedIn: true });
  await shot('ofidcrypt-header-narrow', 960, 700, `${base}/index.html`, { clipHeader: true });
  if (tag === 'after') {
    const email = 'file://' + path.resolve(__dirname, 'store-ready-email.html');
    for (const w of [320, 412]) for (const dark of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light' });
      const page = await ctx.newPage();
      await page.route('**/*', (r) => (/^(file:|https:\/\/www\.ofidcrypt\.com\/brands\/email\/)/.test(r.request().url()) ? r.continue() : r.abort()));
      await page.goto(email, { waitUntil: 'load' });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(out, `email-store-ready-${dark ? 'dark' : 'light'}-${w}.png`), fullPage: true });
      await ctx.close();
    }
  }
  await browser.close();
})();
