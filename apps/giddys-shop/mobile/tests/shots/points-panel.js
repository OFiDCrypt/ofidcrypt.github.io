// Pictures and checks of the side panel's Blinko-style account parts (side branch shop-app-points-panel only;
// .github/workflows/shop-points-panel-shots.yml runs it, and it leaves with that workflow at merge).
//   node points-panel.js <app base url> <out folder>
// The app: the www copy that build-www.js makes, with a stand-in for Capacitor so the app's own scripts run as on an Android phone.
// The points engine, the account service and the Pulse's servers are stand-ins answered here, so no real account is touched.
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { results.push(`${cond ? 'ok' : 'FAIL'} ${what}`); console.log(`${cond ? 'ok' : 'FAIL'} ${what}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FAKE_ANDROID = `window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`;
const PICTURE = '/brands/ofidcrypt/media/giddy-on-the-moon.webp';
const ME = {
  profile: { id: 'p1', name: 'Tokin', guest: false, points: 56389, level: 15, onLeaderboards: true, avatarUrl: PICTURE },
  lifetimePoints: 56389, level: { from: 50000, next: 60000 },
  apps: [{ app: 'blinko', provider: 'player-key' }, { app: 'trip-sheet', provider: 'player-key' }, { app: 'giddys-shop', provider: 'account' }],
  wallets: [{ address: '8czQ3kP9mVfGF' }], awardWallet: 'H5BF7tQ2rFXqc',
};

(async () => {
  const browser = await chromium.launch();
  const page = async (width, { signedIn = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(FAKE_ANDROID);
    if (signedIn) await ctx.addInitScript(() => localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk' })));
    const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    await ctx.route('https://points.giddys.ca/**', (route) => {
      const u = new URL(route.request().url()), m = route.request().method();
      if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (u.pathname === '/health') return json(route, { ok: true });
      if (u.pathname === '/v1/auth/player-key') return json(route, { accessToken: 'at', refreshToken: 'rt' });
      if (u.pathname === '/v1/me') return signedIn ? json(route, ME) : json(route, { error: { code: 'not_signed_in' } }, 401);
      if (u.pathname === '/v1/link/code') return json(route, { code: 'K7Q2MX' }, 201);
      if (u.pathname.startsWith('/v1/leaderboards')) return json(route, { rows: [{ rank: 1, name: 'Tokin', value: 56389, isYou: signedIn }] });
      if (u.pathname === '/v1/catalog') return json(route, { items: [] });
      if (u.pathname === '/v1/apps') return json(route, { apps: [{ id: 'blinko', name: 'Giddy\u2019s Blinko' }, { id: 'trip-sheet', name: 'Trip Sheet' }, { id: 'giddys-shop', name: 'Giddy\u2019s Shop' }] });
      if (u.pathname === '/v1/me/apps') return json(route, { apps: [] });
      return json(route, {});
    });
    await ctx.route('https://accounts.ofidcrypt.com/**', (route) => (route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }) : json(route, { ok: true })));
    await ctx.route('https://giddys.ca/?ping=*', (route) => route.fulfill({ status: 200, body: 'ok' }));
    await ctx.route('https://api.giddys.ca/api/solana-health*', (route) => json(route, { status: 'ok' }));
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });
  const fits = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
  const words = (p, sel) => p.locator(sel).allInnerTexts();

  for (const w of [360, 412]) {
    // ---------- signed in ----------
    const p = await page(w, { signedIn: true });
    await p.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(1200);
    ok(await p.locator('.header .brand img.is-account').count() === 1, `${w}: signed in, the account picture is in the logo's place`);
    ok(await p.locator('.header .brand-words.is-cycling .brand-user').innerText() === 'Tokin', `${w}: the name takes turns with the page name`);
    ok(await fits(p), `${w}: nothing wider than the screen`);
    await shot(p, `${w}-01-header-page-name`);
    await wait(8600);
    await shot(p, `${w}-02-header-user-name`);
    await p.locator('.header .is-panel-opener').click();
    await wait(900);
    const left = await words(p, '#lq-side-left .gp-account button');
    ok(left[0] === 'Show me on leaderboards: On' && left[1] === 'Change my name' && left[2] === 'Link another app', `${w}: the left panel starts with Blinko's three (${left.join(', ')})`);
    ok(await p.locator('#lq-side-left').getByText('Explore Giddy').count() === 0, `${w}: no Giddy's page links`);
    ok(/Linked: Giddy.s Blinko/.test(await p.locator('#lq-side-left .gp-note').first().innerText()), `${w}: the Linked line`);
    await shot(p, `${w}-03-left-signed-in`);
    await p.getByRole('button', { name: 'Link another app' }).click();
    await wait(300);
    await p.getByRole('button', { name: 'Show a code for another app' }).click();
    await wait(600);
    ok(await p.locator('.gp-code-big').innerText() === 'K7Q-2MX', `${w}: Link another app shows Blinko's code`);
    await shot(p, `${w}-04-link-another-app`);
    await p.locator('#lq-side-left .gp-back').click();
    await p.locator('#lq-side-left .gp-gear').click();
    await wait(900);
    const right = await words(p, '#lq-side-right .gp-account button');
    ok(['Unlink wallet', 'Change award wallet', 'Share my rank', 'Delete account'].every((x) => right.includes(x)), `${w}: Settings has the wallet, share and delete options (${right.join(', ')})`);
    await shot(p, `${w}-05-settings-top`);
    await p.locator('#lq-side-right .gp-pulse-head').click();
    await wait(900);
    await p.locator('#lq-side-right .lq-side-body').evaluate((b) => { b.scrollTop = b.scrollHeight; });
    await wait(300);
    const pulse = await words(p, '#lq-side-right .gp-pulse-row');
    ok(pulse.length === 4 && /Signal/.test(pulse[0]) && /Solana Link/.test(pulse[3]), `${w}: Pulse at the bottom: ${pulse.map((x) => x.replace(/\s+/g, ' ')).join(' / ')}`);
    await shot(p, `${w}-06-settings-pulse`);
    await p.getByRole('button', { name: 'Delete account' }).click();
    await wait(400);
    await shot(p, `${w}-07-delete-asks-first`);
    ok(p.errors.length === 0, `${w}: no page errors (${p.errors.join(' | ')})`);
    await p.context().close();

    // ---------- signed out ----------
    const q = await page(w);
    await q.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(800);
    ok(await q.locator('.header .brand img.is-account').count() === 0, `${w}: signed out, the logo stays`);
    await q.locator('.header .is-panel-opener').click();
    await wait(900);
    const ways = await words(q, '#lq-side-left .gp-account button');
    ok(ways.join('|') === 'Sign in with email|Play for points|Use a code from another app', `${w}: the ways in: ${ways.join(', ')}`);
    await shot(q, `${w}-08-left-signed-out`);
    await q.getByRole('button', { name: 'Sign in with email' }).click();
    await wait(300);
    await q.locator('.gp-input').fill('you@example.com');
    await q.getByRole('button', { name: 'Send code' }).click();
    await wait(700);
    ok(await q.locator('.gp-step-title').innerText() === 'Check your email', `${w}: the code step follows the email`);
    await shot(q, `${w}-09-email-code`);
    await q.goto(APP + '/points.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(1500);
    ok(await q.locator('.points-sign-in').isVisible(), `${w}: the Points tab offers Sign in with email to a new player`);
    await shot(q, `${w}-10-points-new-player`);
    ok(q.errors.length === 0, `${w}: no page errors signed out (${q.errors.join(' | ')})`);
    await q.context().close();
  }
  await browser.close();
  require('fs').writeFileSync(`${OUT}/result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
