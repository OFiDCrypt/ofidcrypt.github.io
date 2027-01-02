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
  if (u.host === 'points.giddys.ca') {
    if (u.pathname === '/v1/auth/refresh' || u.pathname === '/v1/auth/player-key') return route.fulfill(json({ accessToken: 'pt', refreshToken: 'prt2' }));
    if (u.pathname === '/v1/me') return route.fulfill(json({ profile: { id: 'p1', name: 'Bouncy Otter', guest: false, nameChosen: true, level: 3, points: 1250, onLeaderboards: true }, lifetimePoints: 1250, apps: [] }));
    if (u.pathname.startsWith('/v1/leaderboard')) return route.fulfill(json({ rows: [{ rank: 1, name: 'Bouncy Otter', value: 1250, isYou: true }], you: { rank: 1, value: 1250 } }));
    return route.fulfill(json({}));
  }
  if (/railway\.app$/.test(u.host)) {
    if (u.pathname === '/v1/commerce/me/merchant') return route.fulfill(json({ merchant: null }));
    if (u.pathname === '/v1/concierge/me/seller') return route.fulfill(json({ seller: null }));
    return route.fulfill(json({}));
  }
  return route.abort();
});
const SIGNED_IN = () => { localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'rt' })); localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Sam Lee' }));
  localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk', refreshToken: 'prt' })); };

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

// Real pages on this branch (player-name): no drawing in; 'after' = as built. Leaderboard is giddys.ca's page served locally.
(async () => {
  const browser = await chromium.launch();
  const shot = async (name, url, h = 860, scroll = null) => {
    const ctx = await browser.newContext({ viewport: { width: 412, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    const page = await ctx.newPage();
    await page.addInitScript(SIGNED_IN); await stand(page);
    await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(3000);
    if (scroll) { await page.evaluate((sel) => { const e = document.querySelector(sel); if (e) e.scrollIntoView({ block: 'center' }); }, scroll); await page.waitForTimeout(500); }
    await page.screenshot({ path: path.join(out, `real-${name}.png`) });
    console.log('real', name);
    await ctx.close();
  };
  await shot('account-overview', `${base}/pages/signup.html`);
  await shot('you-step', `${base}/pages/signup.html#player`);
  await shot('leaderboard-panel', `${base}/leaderboard.html#points`, 860, '.lq-optin');
  await browser.close();
})();
