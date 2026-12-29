// Pictures of the website Daily Wheel sheet (pictures-only branch web-daily-wheel-shots; never merge).
// A signed-in browser opens the home page; every points server call is answered here, so nothing real is touched.
const { chromium } = require('playwright');
const [, , base, out] = process.argv;
const wheel = { enabled: true, segments: [50, 75, 100, 150, 200, 300, 500], multipliers: [1, 2, 3, 5], segmentWeights: [34, 24, 18, 11, 7, 4, 2], multiplierWeights: [80, 12, 5, 3],
  spinsPerDay: 1, resetsAt: new Date(Date.now() + 9 * 3600e3).toISOString(), resetZone: 'America/Vancouver', needsAccount: true, signedIn: true, canSpin: true, today: [] };
(async () => {
  const b = await chromium.launch();
  for (const w of [412, 320]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 880 }, deviceScaleFactor: 2 });
    await ctx.addInitScript(() => {
      localStorage.setItem('lq:giddys-shop:signed-in', '1');
      localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'test', refreshToken: 'test' }));
    });
    let spun = false;
    await ctx.route(/\/v1\//, (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === '/v1/wheel/spin') { spun = true; return r.fulfill({ json: { alreadySpun: false, spin: { segment: 3, base: 150, multiplier: 2, points: 300, at: new Date().toISOString() }, resetsAt: wheel.resetsAt, points: 12645, lifetimePoints: 12645 } }); }
      if (u.pathname === '/v1/wheel') return r.fulfill({ json: spun ? { ...wheel, canSpin: false, today: [{ segment: 3, base: 150, multiplier: 2, points: 300, at: new Date().toISOString() }] } : wheel });
      return r.fulfill({ json: { accessToken: 'test', refreshToken: 'test', playerKey: 'test', profile: { name: 'Madden', points: 12345 } } });
    });
    const p = await ctx.newPage();
    await p.goto(base + '/index.html', { waitUntil: 'load' });
    try {
      await p.waitForSelector('.lqd-sheet.is-open', { timeout: 15000 });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${out}/daily-${w}-1-offer.png` });
      await p.click('.lqd-sheet .lqw-actions button');
      await p.waitForTimeout(9000);
      await p.screenshot({ path: `${out}/daily-${w}-2-spun.png` });
      console.log('ok', w);
    } catch (e) { await p.screenshot({ path: `${out}/daily-${w}-FAIL.png` }); console.log('FAIL', w, e.message); }
    // A guest sees nothing
    const g = await b.newContext({ viewport: { width: w, height: 880 } });
    await g.route(/\/v1\//, (r) => r.fulfill({ json: wheel }));
    const gp = await g.newPage(); await gp.goto(base + '/index.html', { waitUntil: 'load' }); await gp.waitForTimeout(5000);
    console.log(await gp.$('.lqd-sheet') ? 'FAIL guest saw the sheet' : 'ok guest sees nothing', w);
    await ctx.close(); await g.close();
  }
  await b.close();
})();
