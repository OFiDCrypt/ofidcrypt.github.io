// Pictures, a recording and checks of the side panel's Read list loading and changing tabs (side branch
// shop-app-read-placeholders only; .github/workflows/shop-read-list-shots.yml runs it).
//   node read-list.js <web base url> <out folder>
// The repository served as it is, with the side panel's tags added to shop.html as the app adds them (build-www.js), the blog
// list held back 1.8 s and each picture up to 1.2 s, so the placeholders and the fades can be seen.
'use strict';
const { chromium } = require('playwright');
const [WEB, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (cond, what) => console.log(`${cond ? 'ok' : 'FAIL'} ${what}`);
const TAGS = `<link rel="stylesheet" href="/liquidity/loading.css">
  <meta name="liquidity-side-panel" content="on">
  <link rel="stylesheet" href="/liquidity/side-panel/side-panel.css">
  <script>window.LiquiditySidePanelHost = { blogBrand: "giddys", version: "1.0.52", name: "Giddy\\u2019s Shop" };</script>
  <script type="module" src="/liquidity/side-panel/giddys-panel.js"></script>`;
const rows = (p) => p.evaluate(() => [...document.querySelectorAll('#lq-side-left .gp-posts > *')].map((n) => n.dataset.key));

(async () => {
  const browser = await chromium.launch();
  for (const motion of ['no-preference', 'reduce']) {
    const tag = motion === 'reduce' ? 'calm' : 'motion';
    const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: motion,
      ...(motion === 'reduce' ? {} : { recordVideo: { dir: OUT, size: { width: 412, height: 860 } } }) });
    await ctx.route(/\/shop\.html$/, async (route) => {
      const res = await route.fetch();
      route.fulfill({ response: res, body: (await res.text()).replace(/<head>/i, '<head>\n  ' + TAGS) });
    });
    await ctx.route(/\/blog\/latest\.json/, async (r) => { await wait(1800); r.continue(); });
    await ctx.route(/blog\.ofidcrypt\.com\/media\//, async (r) => { await wait(300 + Math.random() * 900); r.continue(); });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(WEB + '/shop.html', { waitUntil: 'domcontentloaded' });
    await wait(1200);
    await p.locator('.is-panel-opener').first().click();
    await wait(450);
    const list = p.locator('#lq-side-left .gp-posts');
    ok(await p.locator('#lq-side-left .gp-post--wait').count() === 5, `${tag}: five placeholder rows while the list is on its way`);
    ok((await list.getAttribute('class')).includes('lq-loader--holo-pass') === (motion !== 'reduce'), `${tag}: the holo pass runs ${motion === 'reduce' ? 'only with motion on' : 'over them'}`);
    await p.screenshot({ path: `${OUT}/${tag}-1-placeholders.png` });
    const h0 = await list.evaluate((n) => n.getBoundingClientRect().height);
    await wait(1500);
    await p.screenshot({ path: `${OUT}/${tag}-2-arriving.png` });
    await wait(1600);
    await p.screenshot({ path: `${OUT}/${tag}-3-loaded.png` });
    const h1 = await list.evaluate((n) => n.getBoundingClientRect().height);
    ok(await p.locator('#lq-side-left .gp-post--wait').count() === 0 && await p.locator('#lq-side-left .gp-post').count() > 0, `${tag}: the posts replaced the placeholders`);
    console.log(`  list height: placeholders ${h0.toFixed(0)} px, posts ${h1.toFixed(0)} px`);
    const giddys = await rows(p);
    await p.locator('#lq-side-left .gp-chips button[data-brand="all"]').click();
    await wait(140);
    await p.screenshot({ path: `${OUT}/${tag}-4-changing-tab.png` });
    const mid = await p.evaluate(() => [...document.querySelectorAll('#lq-side-left .gp-posts > *')].map((n) => ({ key: n.dataset.key, moving: !!n.style.transform, leaving: n.classList.contains('sl-leave'), arriving: n.classList.contains('lq-reveal') })));
    if (motion !== 'reduce') ok(mid.some((r) => r.moving || r.leaving || r.arriving), `${tag}: changing tab slides, fades or brings in rows (${mid.filter((r) => r.moving).length} sliding, ${mid.filter((r) => r.arriving).length} arriving, ${mid.filter((r) => r.leaving).length} leaving)`);
    else ok(!mid.some((r) => r.moving || r.leaving || r.arriving), `${tag}: changing tab swaps the rows with no motion`);
    await wait(900);
    await p.screenshot({ path: `${OUT}/${tag}-5-all.png` });
    const all = await rows(p);
    ok(giddys.filter((k) => all.includes(k)).length >= 0 && all.length === 5, `${tag}: All shows 5 posts (${all.filter((k) => giddys.includes(k)).length} kept from Giddy's)`);
    await p.locator('#lq-side-left .gp-chips button[data-brand="ofidcrypt"]').click();
    await wait(1000);
    await p.screenshot({ path: `${OUT}/${tag}-6-ofidcrypt.png` });
    await p.locator('#lq-side-left .gp-chips button[data-brand="giddys"]').click();
    await wait(1000);
    await p.evaluate(() => { document.querySelector('#lq-side-left .gp-post').__kept = 1; });
    await p.keyboard.press('Escape');
    await wait(600);
    await p.locator('.is-panel-opener').first().click();
    await wait(800);
    ok(await p.evaluate(() => document.querySelector('#lq-side-left .gp-post').__kept === 1), `${tag}: opening the panel again keeps the rows and their pictures`);
    await p.locator('#lq-side-left .gp-post').first().click();
    await wait(400);
    await p.locator('#lq-side-left .gp-back').click();
    await wait(400);
    ok(await p.evaluate(() => document.querySelector('#lq-side-left .gp-post').__kept === 1), `${tag}: Back from a post keeps the rows`);
    ok(errors.length === 0, `${tag}: no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close();
})();
