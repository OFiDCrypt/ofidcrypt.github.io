// Pictures and checks for the Leaderboard page, its email sign-in and the account spot on every page (side branch
// leaderboard-site only; leave this file and its workflow out when merging). Usage: node leaderboard-site.js <site base> <out dir>
// The points engine and the account service are answered by stand-ins inside the browser (sample names), so nothing real is touched.
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, text) => console.log(`${ok ? 'ok' : 'FAIL'} ${text}`);
const ME = { profile: { name: 'Tokin', guest: false, points: 1250, level: 3, onLeaderboards: true }, lifetimePoints: 1250, apps: [{ id: 'a1', app: 'giddys-shop', provider: 'account', current: true }] };
const rows = (you) => ['Bluebird', 'CometKid', 'Tokin', 'StarGazer', 'Mylo fan', 'Rocket', 'Juniper', 'Nova'].map((name, i) => ({ rank: i + 1, name, value: 4200 - i * 410, isYou: you && name === 'Tokin' }));
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
const stand = async (ctx) => {
  let signedIn = false;
  await ctx.route(/points\.giddys\.ca/, (route) => {
    const u = route.request().url(); const m = route.request().method();
    if (m === 'OPTIONS') return json(route, {});
    if (/\/health/.test(u)) return json(route, { ok: true });
    if (/\/v1\/auth\/account/.test(u)) { signedIn = true; return json(route, { accessToken: 'e', refreshToken: 'r', playerKey: 'k', me: ME }); }
    if (/\/v1\/auth\/refresh/.test(u)) return signedIn ? json(route, { accessToken: 'e', refreshToken: 'r' }) : json(route, { error: { code: 'not_signed_in' } }, 401);
    if (/\/v1\/me\/apps/.test(u)) return json(route, { apps: ME.apps });
    if (/\/v1\/me/.test(u)) return signedIn ? json(route, ME) : json(route, { error: { code: 'not_signed_in' } }, 401);
    if (/\/v1\/leaderboards\//.test(u)) return json(route, { rows: rows(signedIn), you: null });
    if (/\/v1\/apps/.test(u)) return json(route, { apps: [{ id: 'giddys-shop', name: 'Giddy\u2019s Shop' }, { id: 'blinko', name: 'Giddy\u2019s Blinko' }] });
    return json(route, {});
  });
  await ctx.route(/accounts\.ofidcrypt\.com/, (route) => {
    const u = route.request().url();
    if (route.request().method() === 'OPTIONS') return json(route, {});
    if (/email\/verify/.test(u)) return json(route, { accessToken: 'acct' });
    if (/engine\/token/.test(u)) return json(route, { token: 't60' });
    return json(route, {});
  });
};
(async () => {
  const browser = await chromium.launch();
  const open = async (width, page, signedIn) => {
    const ctx = await browser.newContext({ viewport: { width, height: width < 900 ? 844 : 900 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    await stand(ctx);
    if (signedIn) await ctx.addInitScript(() => localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Tokin' })));
    const p = await ctx.newPage();
    await p.goto(`${base}/${page}`, { waitUntil: 'load' }); await sleep(1500);
    return { ctx, p };
  };
  const look = (p) => p.evaluate(() => {
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
    const nav = document.querySelector('.header .nav');
    return { chip: r(document.querySelector('.header .account-chip')), row: document.querySelector('#menu > .account-row')?.textContent.trim(), badge: !!document.querySelector('.menu-btn .account-badge'),
      brand: r(document.querySelector('.brand')), tools: r(document.querySelector('.header .tools')), vw: innerWidth,
      navOver: nav ? r(nav).r > r(document.querySelector('.header .tools')).x || [...nav.querySelectorAll('a')].some((a) => a.getBoundingClientRect().height > 48) : false,
      links: ['#menu', '.footer nav'].map((s) => [...document.querySelectorAll(s)].some((l) => l.querySelector('a[href="https://giddys.ca/leaderboard.html"]'))) };
  });
  const PAGES = ['leaderboard.html', 'shop.html', 'wallet.html', 'cashlinks.html', 'index.html', 'blog/index.html', 'tokens.html'];
  for (const width of [390, 320]) {
    for (const page of PAGES) {
      for (const signedIn of [false, true]) {
        const { ctx, p } = await open(width, page, signedIn);
        const h = await look(p);
        const name = `${width}-${page.replace(/\.html$/, '').replace('/', '-')}-${signedIn ? 'in' : 'out'}`;
        report(!h.chip || h.chip.w === 0, `${name}: no picture in the phone header`);
        report(signedIn ? /Tokin/.test(h.row) && h.badge : /Sign in/.test(h.row || '') && !h.badge, `${name}: menu row "${h.row}", badge ${h.badge}`);
        console.log(`info ${name}: brand ends ${h.brand && h.brand.r}, tools ${h.tools && h.tools.x}-${h.tools && h.tools.r}; Leaderboard link in menu/footer ${h.links}`);
        if (width === 390 && !signedIn) await p.screenshot({ path: `${out}/${name}.png` });
        if (width === 390 && signedIn && ['shop.html', 'index.html'].includes(page)) { await p.click('.menu-btn'); await sleep(500); await p.screenshot({ path: `${out}/${name}-menu.png` }); }
        await ctx.close();
      }
    }
  }
  for (const width of [1280, 1000, 900]) {
    for (const page of PAGES) {
      const { ctx, p } = await open(width, page, true);
      const h = await look(p);
      const name = `${width}-${page.replace(/\.html$/, '').replace('/', '-')}`;
      report(h.chip && h.chip.w === 36, `${name}: picture beside the links (${h.chip && h.chip.x}px)`);
      report(!h.navOver, `${name}: header links fit beside the picture`);
      if (width === 1280 && ['leaderboard.html', 'shop.html', 'index.html'].includes(page)) await p.screenshot({ path: `${out}/${name}.png` });
      if (width < 1280 && page === 'shop.html') await p.screenshot({ path: `${out}/${name}.png` });
      await ctx.close();
    }
  }
  // Email sign-in on the Leaderboard page, phone and desktop
  for (const width of [390, 1280]) {
    const { ctx, p } = await open(width, 'leaderboard.html', false);
    await p.screenshot({ path: `${out}/${width}-signin-1-email.png` });
    await p.fill('#signin input[type=email]', 'player@example.com'); await p.click('#signin button[type=submit]'); await sleep(600);
    const step2 = await p.evaluate(() => document.querySelector('#signin h3')?.textContent);
    report(step2 === 'Check your email', `${width} sign-in: code step (${step2})`);
    await p.screenshot({ path: `${out}/${width}-signin-2-code.png` });
    await p.fill('#signin input[aria-label="Code from the email"]', '123456'); await p.click('#signin button[type=submit]'); await sleep(2000);
    const done = await p.evaluate(() => ({ card: document.querySelector('#signin')?.textContent.trim(), chip: JSON.parse(localStorage.getItem('lq:account-chip') || 'null'), row: document.querySelector('#menu > .account-row')?.textContent.trim() }));
    report(/Signed in as Tokin/.test(done.card) && done.chip && done.chip.name === 'Tokin', `${width} sign-in: signed in (${done.card}; picture ${JSON.stringify(done.chip)}; menu ${done.row})`);
    await p.screenshot({ path: `${out}/${width}-signin-3-done.png`, fullPage: width < 900 });
    await p.click('#signin .lq-link'); await sleep(1200);
    const after = await p.evaluate(() => ({ chip: localStorage.getItem('lq:account-chip'), row: document.querySelector('#menu > .account-row')?.textContent.trim() }));
    report(!after.chip && /Sign in/.test(after.row), `${width} sign-out: picture cleared (${after.row})`);
    await ctx.close();
  }
  await browser.close();
})();
