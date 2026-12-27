// Pictures and checks for the Leaderboard's loading frame and the swap sheet's coins on open (side branch site-polish only;
// leave this file and its workflow out when merging). Usage: node site-polish.js <site base> <out dir>
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, text) => console.log(`${ok ? 'ok' : 'FAIL'} ${text}`);
const rows = ['Tokin', 'Discocar', 'PlayerOne', 'Bluebird', 'CometKid', 'Pip'].map((name, i) => ({ rank: i + 1, name, value: 9000 - i * 1100, isYou: false }));
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
(async () => {
  const browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 900 ? 844 : 900 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    await ctx.route(/points\.giddys\.ca/, async (route) => {
      const u = route.request().url();
      if (route.request().method() === 'OPTIONS') return json(route, {});
      await sleep(700);   // a slow first answer, to see the frame
      if (/\/health/.test(u)) return json(route, { ok: true });
      if (/\/v1\/auth\/refresh|\/v1\/me/.test(u)) return json(route, { error: { code: 'not_signed_in' } }, 401);
      if (/\/v1\/leaderboards\//.test(u)) return json(route, { rows, you: null });
      if (/\/v1\/apps/.test(u)) return json(route, { apps: [{ id: 'giddys-shop', name: 'Giddy\u2019s Shop' }] });
      return json(route, {});
    });
    await ctx.route(/accounts\.ofidcrypt\.com/, (route) => json(route, {}));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('pageerror', e.message));
    await p.goto(`${base}/leaderboard.html`, { waitUntil: 'load' }); await sleep(400);
    const w1 = await p.evaluate(() => ({ wait: !!document.querySelector('.lb-wait'), shown: !!document.querySelector('#points > div:not([hidden]) .lq-panel'), rows: document.querySelectorAll('.lb-wait .lq-rows li').length }));
    report(w1.wait && !w1.shown && w1.rows === 6, `${width} leaderboard while loading: frame with 6 placeholder lines, panel out of sight (${JSON.stringify(w1)})`);
    await p.screenshot({ path: `${out}/${width}-leaderboard-loading.png`, fullPage: true });
    const h1 = await p.evaluate(() => document.querySelector('#points').getBoundingClientRect().height);
    await sleep(5000);
    const w2 = await p.evaluate(() => ({ wait: !!document.querySelector('.lb-wait'), status: document.querySelector('.lq-status')?.textContent, rows: document.querySelectorAll('.lq-panel .lq-rows li').length, h: document.querySelector('#points').getBoundingClientRect().height }));
    report(!w2.wait && /Online/.test(w2.status || ''), `${width} leaderboard loaded: frame gone, status ${w2.status}, ${w2.rows} rows`);
    console.log(`info ${width} leaderboard height while loading ${Math.round(h1)} -> loaded ${Math.round(w2.h)}`);
    await p.screenshot({ path: `${out}/${width}-leaderboard-loaded.png`, fullPage: true });
    const sg = await p.$('#signin');
    if (sg) await sg.screenshot({ path: `${out}/${width}-signin-card.png` });
    await ctx.close();
  }
  // Swap sheet: every coin is at full strength on each frame of the slide up (opened from a Sell button after the page settles)
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto(`${base}/wallet.html`, { waitUntil: 'load' }); await sleep(4000);
  const quick = await p.evaluate(() => [...document.querySelectorAll('.quick button')].map((b) => b.textContent.trim()));
  report(quick.length === 4 && !quick.some((t) => /claim/i.test(t)), `wallet top row: ${JSON.stringify(quick)}`);
  const qb = await p.$('.quick'); if (qb) await qb.screenshot({ path: `${out}/390-wallet-top-row.png` });
  const frames = await p.evaluate(async () => {
    if (!window.openSwap) return null;
    window.openSwap('SOL', 'EXPB', { sell: true });
    const seen = [];
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const ims = ['swapFromLogo', 'swapToLogo'].map((id) => document.getElementById(id)).filter(Boolean);
      seen.push(ims.map((im) => ({ op: Number(getComputedStyle(im).opacity), ready: im.complete && im.naturalWidth > 0 })));
    }
    return seen;
  });
  if (!frames) report(false, 'swap sheet: openSwap not on this page as served (needs the built site)');
  else {
    const dim = frames.filter((f) => f.some((c) => c.op < 0.99 || !c.ready)).length;
    report(dim === 0, `swap sheet slide-up: frames with a faded or missing coin ${dim} of ${frames.length}`);
  }
  await sleep(500);
  await p.screenshot({ path: `${out}/390-swap-open.png` });
  // The same sheet at desktop width, and Ask Giddy's drawer beside it for the shared shape
  const d = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const q = await d.newPage();
  await q.goto(`${base}/wallet.html`, { waitUntil: 'load' }); await sleep(3000);
  await q.evaluate(() => window.openSwap && window.openSwap('SOL', 'EXPB', { sell: true })); await sleep(800);
  await q.screenshot({ path: `${out}/1280-swap-open.png` });
  const sizes = await q.evaluate(() => { const r = document.querySelector('#swap-sheet .panel').getBoundingClientRect(); const cs = getComputedStyle(document.querySelector('#swap-sheet .panel')); return { w: Math.round(r.width), radius: cs.borderTopLeftRadius }; });
  console.log('info desktop swap panel', JSON.stringify(sizes));
  await p.evaluate(() => window.closeSwapSheet && window.closeSwapSheet()); await sleep(600);
  const drawerBtn = await p.$('[aria-controls*="drawer"], .tabs-ask, [data-tab="ask"]');
  if (drawerBtn) { await drawerBtn.click(); await sleep(700); await p.screenshot({ path: `${out}/390-ask-giddy-drawer.png` }); }
  await browser.close();
})();
