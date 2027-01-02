// Pictures only (branch shop-signin-previews-shots, never merge): the Shop app 1.0.57 side panel as it is ("before") and with
// shop-app-signin-wording's change applied to it ("after": "Link with a code from another app" and the button wrap rule).
// Copied from shop-app-signin-wording's signin-wording.js; .github/workflows/shop-signin-previews-shots.yml runs it.
//   node signin-previews.js <web base url> <1.0.57 account-panel.js> <1.0.57 side-panel.css> <out folder>
// "before" serves 1.0.57's own files; "after" serves the changed copies the workflow put in the branch's place.
// The website's shop page with the app's side panel turned on (the same tags the app gets) and a stand-in points session,
// so no engine is called. "before" serves the old account-panel.js and side-panel.css in place of the branch's; "after" serves the branch's.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [WEB, BEFORE_FILE, BEFORE_CSS, OUT] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { results.push(`${cond ? 'ok' : 'FAIL'} ${what}`); console.log(`${cond ? 'ok' : 'FAIL'} ${what}`); };
const PANEL_TAGS = `<meta name="liquidity-side-panel" content="on">
  <link rel="stylesheet" href="/liquidity/side-panel/side-panel.css">
  <script type="module" src="/liquidity/side-panel/giddys-panel.js"></script>`;
// The stand-in session: no player until a good code (GOOD12) is used; any other code is refused as the engine does (400).
const FAKE = () => {
  let me = null; const subs = []; window.__codes = [];
  window.LiquiditySignIn = { emailStart: () => Promise.reject({ status: 0 }), emailVerify: () => Promise.reject({ status: 0 }), engineToken: () => Promise.reject({ status: 0 }) };
  window.LiquiditySidePanelHost = { points: {
    ready: Promise.resolve(), me: () => me, hasAccount: () => !!me, refresh: () => Promise.resolve(me),
    isLinked: (a) => !!(me && me.apps.some((x) => x.app === a)),
    subscribe: (f) => { subs.push(f); return () => {}; },
    redeemCode: (c) => {
      window.__codes.push(c);
      if (c !== 'GOOD12') return Promise.reject({ status: 400, code: 'bad_code' });
      me = { profile: { name: 'Madden', guest: false, onLeaderboards: false }, apps: [{ app: 'giddys-shop', provider: 'code' }, { app: 'blinko' }] };
      subs.forEach((f) => f(me)); return Promise.resolve({ me });
    },
  } };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const before = fs.readFileSync(BEFORE_FILE, 'utf8'), beforeCss = fs.readFileSync(BEFORE_CSS, 'utf8');
  for (const which of ['before', 'after']) {
    for (const w of [360, 412]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      await ctx.addInitScript(FAKE);
      await ctx.route(/\/shop\.html$/, async (route) => {
        const res = await route.fetch();
        route.fulfill({ response: res, body: (await res.text()).replace(/<head>/i, '<head>\n  ' + PANEL_TAGS) });
      });
      if (which === 'before') await ctx.route(/\/liquidity\/side-panel\/account-panel\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: before }));
      if (which === 'before') await ctx.route(/\/liquidity\/side-panel\/side-panel\.css$/, (route) => route.fulfill({ contentType: 'text/css', body: beforeCss }));
      const p = await ctx.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      const name = (n) => `${OUT}/${which}-${w}-${n}.png`;
      await p.goto(WEB + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
      await wait(600);
      await p.locator('.header .is-panel-opener').click(); await wait(700);
      const label = which === 'before' ? 'Use a code from another app' : 'Link with a code from another app';
      const codeBtn = p.locator('#lq-side-left .gp-account button', { hasText: label });
      ok(await p.locator('#lq-side-left .gp-account button', { hasText: 'Sign in with email' }).count() === 1, `${which} ${w}: Sign in with email is the first way in`);
      ok(await codeBtn.count() === 1, `${which} ${w}: the code button reads "${label}"`);
      const fit = await codeBtn.evaluate((b) => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), o = b.getBoundingClientRect();
        return { h: Math.round(o.height), lines: Math.round(t.height / parseFloat(getComputedStyle(b).lineHeight || 16)), room: Math.round(Math.min(t.top - o.top, o.bottom - t.bottom)) }; });
      ok(fit.room >= 6, `${which} ${w}: the code button's label has room inside it (${fit.lines} line(s), ${fit.h} px tall, ${fit.room} px clear top and bottom)`);
      await p.screenshot({ path: name('1-panel') });
      await codeBtn.click(); await wait(400);
      ok((await p.locator('#lq-side-left .gp-step-title').innerText()).trim() === label, `${which} ${w}: the step's title matches the button`);
      await p.locator('#lq-side-left .gp-input').fill('abc-123');
      await p.locator('#lq-side-left .gp-form button').click(); await wait(400);
      ok((await p.locator('#lq-side-left .gp-message').innerText()).includes('wrong, used or older than 10 minutes'), `${which} ${w}: a refused code says so and stays on the step`);
      await p.screenshot({ path: name('2-code-refused') });
      await p.locator('#lq-side-left .gp-input').fill('good12');
      await p.locator('#lq-side-left .gp-form button').click(); await wait(600);
      const codes = await p.evaluate(() => window.__codes);
      ok(JSON.stringify(codes) === '["ABC123","GOOD12"]', `${which} ${w}: the engine got ${JSON.stringify(codes)}`);
      ok(await p.locator('#lq-side-left .gp-step').count() === 0 && (await p.locator('#lq-side-left .gp-account').innerText()).includes('Linked:'), `${which} ${w}: a good code goes back to the account, which shows the Linked: line`);
      await p.screenshot({ path: name('3-linked') });
      ok(!errors.length, `${which} ${w}: no script errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
      await ctx.close();
    }
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
