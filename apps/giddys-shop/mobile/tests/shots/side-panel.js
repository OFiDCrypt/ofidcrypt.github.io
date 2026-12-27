// Pictures and checks of the side panel (side branch shop-app-side-panel only; .github/workflows/shop-side-panel-shots.yml runs it).
//   node side-panel.js <app base url> <web base url> <out folder>
// App: the www copy that build-www.js makes, with a stand-in for Capacitor so the app's own scripts run as on an Android phone.
// Web: the repository served as it is; "panel on" adds the same tags the app gets, to show how the website could look later.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, WEB, OUT] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { results.push(`${cond ? 'ok' : 'FAIL'} ${what}`); console.log(`${cond ? 'ok' : 'FAIL'} ${what}`); };
const FAKE_ANDROID = `window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`;
const PANEL_TAGS = `<meta name="liquidity-side-panel" content="on">
  <link rel="stylesheet" href="/liquidity/side-panel/side-panel.css">
  <script type="module" src="/liquidity/side-panel/giddys-panel.js"></script>`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const page = async (width, { app = false, signedIn = false, panelOn = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900 });
    if (app) await ctx.addInitScript(FAKE_ANDROID);
    if (signedIn) await ctx.addInitScript(() => localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Madden', picture: '' })));
    if (panelOn) await ctx.route(/\/shop\.html$/, async (route) => {
      const res = await route.fetch();
      route.fulfill({ response: res, body: (await res.text()).replace(/<head>/i, '<head>\n  ' + PANEL_TAGS) });
    });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    p.errors = errors;
    return p;
  };
  const fits = async (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
  const shot = (p, name) => p.screenshot({ path: `${OUT}/${name}.png` });

  // ---------- the app ----------
  for (const w of [320, 412]) {
    const p = await page(w, { app: true });
    await p.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(800);
    ok(await p.locator('.header .brand.is-panel-opener').isVisible() && await p.locator('.header .account-chip').count() === 0, `app ${w}: the shop logo is the opener, no picture in the header`);
    ok(!(await p.locator('.header .menu-btn').isVisible()), `app ${w}: no menu button`);
    ok(await fits(p), `app ${w}: nothing wider than the screen`);
    await shot(p, `app-${w}-1-header`);
    await p.locator('.header .is-panel-opener').click();
    await wait(700);
    ok(await p.locator('#lq-side-left.open').count() === 1, `app ${w}: the picture opens the left panel`);
    const posts = await p.locator('#lq-side-left .gp-post').count();
    ok(posts > 0 && posts <= 5, `app ${w}: Read shows ${posts} Giddy's posts`);
    ok(await p.locator('#lq-side-left .gp-chips [aria-pressed="true"]').innerText() === "Giddy's", `app ${w}: Read opens on Giddy's`);
    ok(await p.locator('#lq-side-left .gp-out').count() > 0, `app ${w}: links that open the browser carry an arrow`);
    await shot(p, `app-${w}-2-panel`);
    await p.locator('#lq-side-left .gp-post').first().click();
    await wait(500);
    ok(await p.locator('#lq-side-left .gp-read h3').count() === 1, `app ${w}: a post opens its reading view in the panel`);
    await shot(p, `app-${w}-3-reading`);
    await p.locator('#lq-side-left .gp-back').click();
    await p.locator('#lq-side-left .gp-gear').click();
    await wait(700);
    ok(await p.locator('#lq-side-right.open').count() === 1 && await p.locator('#lq-side-left.open').count() === 0, `app ${w}: the gear opens Settings and closes the left panel`);
    ok((await p.locator('#lq-side-right').innerText()).includes('Delete my account'), `app ${w}: Settings has account deletion`);
    await shot(p, `app-${w}-4-settings`);
    ok(await p.evaluate(() => window.LiquiditySidePanel.closeAny()) && await p.locator('.lq-side.open').count() === 0, `app ${w}: Back (closeAny) closes the open panel`);
    if (w === 412) {
      await p.locator('.header .is-panel-opener').click(); await wait(600);
      await p.locator('#lq-side-left .gp-chips button', { hasText: 'OFiDCrypt' }).click(); await wait(400);
      await shot(p, `app-${w}-6-ofidcrypt-chip`);
    }
    ok(!p.errors.length, `app ${w}: no script errors${p.errors.length ? ': ' + p.errors.join(' | ') : ''}`);
    await p.context().close();

    const s = await page(w, { app: true, signedIn: true });
    await s.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(800);
    await shot(s, `app-${w}-5-signed-in-header`);
    await s.locator('.header .is-panel-opener').click(); await wait(700);
    ok((await s.locator('#lq-side-left .gp-me').innerText()).includes('Madden'), `app ${w}: signed in, the panel shows the name`);
    await shot(s, `app-${w}-5-signed-in-panel`);
    await s.context().close();
  }

  // ---------- the website ----------
  for (const w of [320, 412]) {
    const p = await page(w);
    await p.goto(WEB + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(600);
    ok(await p.locator('.header .menu-btn').isVisible() && await p.locator('#lq-side-left').count() === 0, `web ${w}: the website keeps its menu button (panel off)`);
    await shot(p, `web-${w}-1-shop-today`);
    await p.context().close();

    const q = await page(w, { panelOn: true });
    await q.goto(WEB + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(600);
    await q.locator('.header .is-panel-opener').click(); await wait(700);
    ok(await q.locator('#lq-side-left.open').count() === 1 && await q.locator('#lq-side-left .gp-chips [aria-pressed="true"]').innerText() === 'All', `web ${w}: with the panel on, it opens on All posts`);
    ok(await q.locator('#lq-side-left .gp-out').count() === 0, `web ${w}: no browser arrows on the website`);
    await shot(q, `web-${w}-2-panel-on`);
    ok(!q.errors.length, `web ${w}: no script errors${q.errors.length ? ': ' + q.errors.join(' | ') : ''}`);
    await q.context().close();

    const b = await page(w);
    await b.goto(WEB + '/blog/index.html?brand=giddys', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(500);
    const shown = await b.locator('.post-card:visible').count();
    ok(shown === 5, `web ${w}: the blog's Giddy's chip shows ${shown} posts`);
    await b.locator('.brand-chips button', { hasText: 'All' }).click(); await wait(200);
    ok(await b.locator('.post-card:visible').count() === 33, `web ${w}: All shows every post`);
    await b.locator('.brand-chips button', { hasText: "Giddy's" }).click(); await wait(200);
    await shot(b, `web-${w}-3-blog-giddys`);
    await b.context().close();
  }
  const d = await page(1280);
  await d.goto(WEB + '/blog/index.html?brand=giddys', { waitUntil: 'networkidle' }).catch(() => {});
  await wait(500);
  await shot(d, 'web-1280-blog-giddys');
  await d.context().close();

  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
