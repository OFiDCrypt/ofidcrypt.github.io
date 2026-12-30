// Pictures for Madden's Dec 29 ask ("Signed in as [account]" in place of Sign in with email on the Leaderboard), before and after,
// at 320 and 412 px, dark. Branch-only (points-signed-in-shots): never merge.
//   node points-signed-in.js <label> <base url> <app|web> <out folder>
// The points engine is answered here (no real account): a player signed in with an email, named Madden.
'use strict';
const playwright = require('playwright');
const engineName = process.env.BROWSER || 'chromium';   // webkit = the engine of iPhone Safari
const fs = require('fs');
const [LABEL, BASE, KIND, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const say = (s) => { log.push(s); console.log(s); };
const ME = { profile: { id: 'p-demo', name: 'Madden', guest: false, onLeaderboards: true, level: 4, points: 1820 },
  apps: [{ app: 'giddys-shop', provider: 'device' }, { app: 'accounts', provider: 'account' }] };
const BOARD = { rows: [{ rank: 1, name: 'Rex', value: 4210 }, { rank: 2, name: 'Madden', value: 1820, isYou: true }, { rank: 3, name: 'Buster', value: 960 }] };

async function engine(ctx) {
  await ctx.route('https://points.giddys.ca/**', (route) => {
    const u = new URL(route.request().url()), m = route.request().method();
    let body = {};
    if (u.pathname.startsWith('/v1/auth/')) body = { accessToken: 'demo', refreshToken: 'demo-r' };
    else if (u.pathname === '/v1/me' && m === 'GET') body = ME;
    else if (u.pathname.startsWith('/v1/leaderboards/')) body = BOARD;
    else if (u.pathname === '/v1/me/apps') body = { apps: ME.apps };
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await playwright[engineName].launch();
  for (const [w, h] of [[320, 640], [412, 880]]) {
    for (const signedIn of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: engineName !== 'firefox', hasTouch: true, colorScheme: 'dark' });
      if (KIND === 'app') await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      await ctx.addInitScript((a) => {
        try {
          if (!a) return;
          localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'demo-key', refreshToken: 'demo-r' }));
          localStorage.setItem('lq:giddys-shop:me', JSON.stringify(a.me));
          localStorage.setItem('lq:giddys-shop:signed-in', '1');   // the website's "signed in with an email" mark (site-board.js)
          localStorage.setItem('lq:account-chip', JSON.stringify({ name: a.me.profile.name, picture: '' }));
        } catch (e) { /* no storage */ }
      }, signedIn ? { me: ME } : null);
      await engine(ctx);
      // The real Capacitor runtime would replace the Android stand-in above with its browser version (not native), and then the
      // app's own scripts (shop-native.js, app-panel.js) stay off, as in a plain browser. The stand-in is the phone here.
      if (KIND === 'app') await ctx.route('**/native/capacitor.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
      const p = await ctx.newPage();
      p.on('pageerror', (e) => say(`pageerror ${LABEL} ${w} ${e.message}`));
      const tag = `${KIND}-${LABEL}-${w}-${signedIn ? 'signed-in' : 'signed-out'}`;
      if (KIND === 'web' && !signedIn) { await ctx.close(); continue; }   // only the signed-in row changed
      await p.goto(BASE + (KIND === 'app' ? '/points.html' : '/leaderboard.html'), { waitUntil: 'load' }).catch(() => {});
      await wait(3500);
      const info = await p.evaluate(() => {
        const t = (s) => { const n = document.querySelector(s); return n && !n.hidden && n.offsetParent !== null ? n.textContent.trim().replace(/\s+/g, ' ') : null; };
        return { button: [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null && /sign in with email/i.test(b.textContent)).length,
          who: t('.points-who') || t('#signin'), fits: document.scrollingElement.scrollWidth <= innerWidth + 1 };
      });
      say(`info ${tag}: Sign in with email buttons ${info.button}, line "${info.who}", fits ${info.fits}`);
      if (KIND === 'web' && signedIn) {   // Sign out on the same line as the name, at the right edge (centres within 2 px, right gap like the left)
        const m = await p.evaluate(() => {
          const row = document.querySelector('#signin .lq-between'); if (!row) return null;
          const name = row.querySelector('span'), out = row.querySelector('.lq-link');
          const R = row.getBoundingClientRect(), N = name.getBoundingClientRect(), O = out.getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(out); const T = range.getBoundingClientRect();
          return { centreGap: Math.round(Math.abs((N.top + N.bottom) / 2 - (T.top + T.bottom) / 2) * 10) / 10, leftGap: Math.round(N.left - R.left), rightGap: Math.round(R.right - T.right), rowH: Math.round(R.height) };
        });
        say(`info ${tag} row: ${JSON.stringify(m)}`);
        if (m && /^after/.test(LABEL)) say(`${m.centreGap <= 2 && Math.abs(m.rightGap - m.leftGap) <= 3 ? 'ok' : 'FAIL'} ${tag}: Sign out on the name's line, right gap ${m.rightGap} vs left ${m.leftGap}`);
      }
      if (LABEL === 'after' && KIND === 'app') say(`${signedIn ? (info.button === 0 && /Signed in as Madden/.test(info.who || '') ? 'ok' : 'FAIL') : (info.button === 1 ? 'ok' : 'FAIL')} ${tag}`);
      const top = await p.evaluate(() => { const el = document.querySelector('#points'); const r = el ? el.getBoundingClientRect() : { top: 400 }; return Math.min(innerHeight, Math.ceil(r.top + window.scrollY + 300)); });
      await p.screenshot({ path: `${OUT}/${tag}.png`, clip: { x: 0, y: 0, width: w, height: top } });
      if (signedIn && LABEL === 'after' && KIND === 'app') {   // Account opens the side panel
        say(`info ${tag} panel parts: ` + JSON.stringify(await p.evaluate(() => ({ signIn: typeof window.LiquiditySignIn, host: !!window.LiquiditySidePanelHost, points: !!(window.LiquiditySidePanelHost && window.LiquiditySidePanelHost.points), api: Object.keys(window.LiquiditySidePanel || {}), left: !!document.getElementById('lq-side-left') }))));
        const acct = p.locator('.points-who .lq-link');
        if (await acct.count()) { await acct.click(); await wait(900); say(`${await p.locator('#lq-side-left.open').count() === 1 ? 'ok' : 'FAIL'} ${tag}: Account opens the side panel`);
          if (!await p.locator('#lq-side-left.open').count()) say(`info ${tag} openAccount() answers ` + await p.evaluate(() => String(window.LiquiditySidePanel.openAccount())) + `, open now ${await p.locator('#lq-side-left.open').count()}`); await p.screenshot({ path: `${OUT}/${tag}-account-opens-panel.png` }); }
        else say(`FAIL ${tag}: no Account link`);
      }
      await ctx.close();
    }
  }
  await browser.close();
  fs.appendFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
