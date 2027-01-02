// Mock pictures only (branch player-name-mock-shots, never merge): the OFiD account page (pages/signup) with a separate Player name,
// before (as it is) and after (the idea, drawn in by this script: nothing in the site changes). Dark, 412 px.
//   node cloudflare/shots/player-name-mock.js http://localhost:8150 /tmp/mock
const { chromium } = require('playwright');
const path = require('node:path');
const [base, out] = process.argv.slice(2);
const json = (b) => ({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(b) });
const stand = (page) => page.route('**/*', (route) => {
  const u = new URL(route.request().url());
  if (u.href.startsWith(base)) return route.continue();
  if (route.request().method() === 'OPTIONS') return route.fulfill(json({}));
  if (u.host === 'accounts.ofidcrypt.com') {
    if (u.pathname === '/v1/auth/refresh') return route.fulfill(json({ accessToken: 'at', refreshToken: 'rt2' }));
    if (u.pathname === '/v1/me') return route.fulfill(json({ id: 'acct', emailHint: 's\u2022\u2022\u2022@example.com' }));
    if (u.pathname === '/v1/me/profile') return route.fulfill(json({ profile: { name: 'Sam Lee', phone: '250 555 0100' } }));
  }
  if (/railway\.app$/.test(u.host)) {
    if (u.pathname === '/v1/commerce/me/merchant') return route.fulfill(json({ merchant: null }));
    if (u.pathname === '/v1/concierge/me/seller') return route.fulfill(json({ seller: null }));
    return route.fulfill(json({}));
  }
  return route.abort();
});
const SIGNED_IN = () => { localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'rt' })); localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Sam Lee' })); };

// The idea: the overview gains a Player name row, and the You step gains a Player name box under Full name.
const OVERVIEW = () => {
  const rows = document.querySelector('#signupAccount .sum');
  const prof = [...rows.children].find((d) => d.querySelector('span')?.textContent === 'Profile');
  const row = document.createElement('div');
  row.innerHTML = '<span>Player name</span><b>Bouncy Otter</b>';
  prof.after(row);
  const btns = document.querySelector('#signupAccount .btn-row');
  const b = document.createElement('button'); b.className = 'btn'; b.type = 'button'; b.textContent = 'Change player name';
  btns.before(Object.assign(document.createElement('div'), { className: 'btn-row' }));
  btns.previousElementSibling.appendChild(b);
};
const YOU_STEP = () => {
  const full = document.querySelector('label.cq-field[data-f="name"]');
  const small = full.querySelector('small') || full.appendChild(document.createElement('small'));
  small.textContent = 'Private. Only used for checkout and delivery.';
  const pn = full.cloneNode(true);
  pn.dataset.f = 'player';
  pn.querySelector('span').textContent = 'Player name';
  const input = pn.querySelector('input'); input.value = 'Bouncy Otter'; input.placeholder = 'The name other players see'; input.dataset.k = 'player'; input.autocomplete = 'off';
  pn.querySelector('small').textContent = 'Shown on leaderboards and in Giddy\u2019s games. Don\u2019t use your real name.';
  full.after(pn);
};

(async () => {
  const browser = await chromium.launch();
  const shot = async (name, url, change) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    const page = await ctx.newPage();
    await page.addInitScript(SIGNED_IN); await stand(page);
    await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(2500);
    for (const tag of ['before', 'after']) {
      if (tag === 'after') { await page.evaluate(change); await page.waitForTimeout(300); }
      await page.screenshot({ path: path.join(out, `${tag}-${name}.png`) });
      console.log(tag, name);
    }
    await ctx.close();
  };
  await shot('account-overview', `${base}/pages/signup.html`, OVERVIEW);
  await shot('you-step', `${base}/pages/signup.html#profile`, YOU_STEP);
  await browser.close();
})();
