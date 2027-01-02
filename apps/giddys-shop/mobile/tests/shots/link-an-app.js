// Pictures and checks of the side panel's "Link an app" (the code from another app), before and after, in dark mode
// (side branch shop-app-link-an-app only; .github/workflows/shop-link-an-app-shots.yml runs it; leave both out when merging).
//   node link-an-app.js <web base url> <account-panel.js from before the change> <out folder>
// The shop page with the app's side panel turned on (the tags the app gets) and a stand-in points session, so no engine is
// called. "before" serves the app branch's account-panel.js in place of this branch's.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [WEB, BEFORE_FILE, OUT] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { results.push(`${cond ? 'ok' : 'FAIL'} ${what}`); console.log(`${cond ? 'ok' : 'FAIL'} ${what}`); };
const PANEL_TAGS = `<meta name="liquidity-side-panel" content="on">
  <link rel="stylesheet" href="/liquidity/side-panel/side-panel.css">
  <script type="module" src="/liquidity/side-panel/giddys-panel.js"></script>`;
// No player until a good code (GOOD12) is used; any other code is refused as the engine does (400).
const FAKE = () => {
  let me = null; const subs = []; window.__codes = [];
  window.LiquiditySignIn = { emailStart: () => Promise.reject({ status: 0 }), emailVerify: () => Promise.reject({ status: 0 }), engineToken: () => Promise.reject({ status: 0 }) };
  window.LiquiditySidePanelHost = { points: {
    ready: Promise.resolve(), me: () => me, hasAccount: () => !!me, refresh: () => Promise.resolve(me),
    isLinked: (a) => !!(me && me.apps.some((x) => x.app === a)),
    subscribe: (f) => { subs.push(f); return () => {}; },
    linkCode: () => Promise.resolve({ code: 'K7P2QD' }), linkToken: () => Promise.resolve({ token: 't' }),
    myApps: () => Promise.resolve([{ id: 1, app: 'giddys-shop', current: true, client: 'android', lastUsedAt: new Date().toISOString() },
      { id: 2, app: 'trip-sheet', client: 'android', canUnlink: true, lastUsedAt: new Date().toISOString() }]),
    redeemCode: (c) => {
      window.__codes.push(c);
      if (c !== 'GOOD12') return Promise.reject({ status: 400, code: 'bad_code' });
      me = { profile: { name: 'Madden', guest: false, onLeaderboards: false }, apps: [{ app: 'giddys-shop' }, { app: 'trip-sheet' }] };
      subs.forEach((f) => f(me)); return Promise.resolve({ me });
    },
  } };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const oneLine = (loc) => loc.evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b); const lh = parseFloat(getComputedStyle(b).fontSize) * 1.6;
  return { h: Math.round(b.getBoundingClientRect().height), one: r.getBoundingClientRect().height < lh }; });

(async () => {
  const browser = await chromium.launch();
  const before = fs.readFileSync(BEFORE_FILE, 'utf8');
  for (const which of ['before', 'after']) {
    const label = which === 'before' ? 'Use a code from another app' : 'Link an app';
    for (const w of [360, 412]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      await ctx.addInitScript(FAKE);
      await ctx.route(/\/shop\.html$/, async (route) => {
        const res = await route.fetch();
        route.fulfill({ response: res, body: (await res.text()).replace(/<head>/i, '<head>\n  ' + PANEL_TAGS) });
      });
      if (which === 'before') await ctx.route(/\/liquidity\/side-panel\/account-panel\.js(\?.*)?$/, (route) => route.fulfill({ contentType: 'text/javascript', body: before }));
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      const name = (n) => `${OUT}/${which}-${w}-${n}.png`;
      const t = `${which} ${w}:`;
      await p.goto(WEB + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
      await wait(600);
      await p.locator('.header .is-panel-opener').click(); await wait(700);
      const codeBtn = p.locator('#lq-side-left .gp-account button', { hasText: label });
      ok(await codeBtn.count() === 1, `${t} the signed-out panel's code button reads "${label}"`);
      const f = await oneLine(codeBtn);
      ok(f.one, `${t} "${label}" fits on one line (${f.h} px tall)`);
      await p.screenshot({ path: name('1-panel') });
      await codeBtn.click(); await wait(400);
      ok((await p.locator('#lq-side-left .gp-step-title').innerText()).trim() === label, `${t} the page it opens is titled "${label}"`);
      await p.locator('#lq-side-left .gp-input').fill('abc-123');
      await p.locator('#lq-side-left .gp-form button').click(); await wait(400);
      ok((await p.locator('#lq-side-left .gp-message').innerText()).includes('wrong, used or older than 10 minutes'), `${t} a refused code says so and stays on the page`);
      await p.screenshot({ path: name('2-code-refused') });
      await p.locator('#lq-side-left .gp-input').fill('good12');
      await p.locator('#lq-side-left .gp-form button').click(); await wait(600);
      ok(JSON.stringify(await p.evaluate(() => window.__codes)) === '["ABC123","GOOD12"]', `${t} the engine got ABC123 then GOOD12`);
      ok(await p.locator('#lq-side-left .gp-step').count() === 0 && (await p.locator('#lq-side-left .gp-account').innerText()).includes('Linked:'), `${t} a good code goes back to the account, with the Linked: line`);
      await p.locator('#lq-side-left .gp-account button', { hasText: 'Link another app' }).click(); await wait(600);
      const inner = p.locator('#lq-side-left .gp-step button', { hasText: label });
      ok(await inner.count() === 1, `${t} Link another app has the "${label}" button too`);
      const g = await oneLine(inner);
      ok(g.one, `${t} there it fits on one line (${g.h} px tall)`);
      if (which === 'after') ok(!/\bnull\b/.test(await p.locator('#lq-side-left .gp-apps-box').innerText()), `${t} the linked list shows no stray "null" line`);
      await p.screenshot({ path: name('3-link-another-app') });
      ok(!errors.length, `${t} no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
      await ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
