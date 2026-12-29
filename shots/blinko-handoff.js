// Pictures for Madden's Dec 29 "Start on all four": Points tab before/after, the "Open in the Blinko app?" question and the Settings
// switch, at 320 and 412 px, dark. Branch-only (blinko-handoff-shots): never merge.
//   node blinko-handoff.js <before|after> <base url> <out folder>
// The points engine is answered here (no real account): a player with no email yet, named Diamondra, level 1, 0 points (the tester's
// own Points tab). The Android parts are stand-ins: BlinkoApp says the Blinko app is installed and records what it would open.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [LABEL, BASE, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const say = (s) => { log.push(s); console.log(s); };
const ME = { profile: { id: 'pl_demo42', name: 'Diamondra', guest: false, onLeaderboards: false, level: 1, points: 0 }, lifetimePoints: 0,
  apps: [{ id: 'i1', app: 'giddys-shop', provider: 'key', client: 'android', linkedAt: '2026-12-28T10:00:00Z' }] };

async function engine(ctx) {
  await ctx.route('https://points.giddys.ca/**', (route) => {
    const u = new URL(route.request().url()), m = route.request().method();
    let body = {};
    if (u.pathname.startsWith('/v1/auth/')) body = { accessToken: 'demo', refreshToken: 'demo-r', me: ME };
    else if (u.pathname === '/v1/me' && m === 'GET') body = ME;
    else if (u.pathname.startsWith('/v1/leaderboards/')) body = { rows: [{ rank: 1, name: 'Rex', value: 4210 }, { rank: 2, name: 'Buster', value: 960 }] };
    else if (u.pathname === '/v1/me/apps') body = { apps: ME.apps };
    else if (u.pathname === '/v1/link/code') body = { code: 'AB12CD', expiresAt: '2026-12-29T18:00:00Z' };
    else if (u.pathname === '/v1/link/token') body = { token: 'lt_' + 'D'.repeat(43), for: 'blinko', expiresAt: '2026-12-29T18:00:00Z' };
    else if (u.pathname === '/v1/wheel') body = { available: false };
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
  });
}
const STUB = `window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
  BlinkoApp: { isInstalled: () => Promise.resolve({ installed: true }), open: (o) => { window.__opened = o.url; return Promise.resolve({ opened: true }); } },
  Browser: { open: (o) => { window.__browser = o.url; return Promise.resolve(); } },
  App: { addListener: () => Promise.resolve({ remove() {} }), exitApp() {} } } };`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h] of [[320, 640], [412, 880]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(STUB);
    await ctx.addInitScript((me) => {
      try {
        localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'demo-key', refreshToken: 'demo-r' }));
        localStorage.setItem('lq:giddys-shop:me', JSON.stringify(me));
        localStorage.setItem('lq:giddys-shop:wheel-offered', '2099-01-01');
      } catch (e) { /* no storage */ }
    }, ME);
    await engine(ctx);
    await ctx.route('**/native/capacitor.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));   // keep the stand-in
    const p = await ctx.newPage();
    p.on('pageerror', (e) => say(`pageerror ${LABEL} ${w} ${e.message}`));

    // 1. Points tab: the line under the heading (and, after, How points work opened)
    await p.goto(BASE + '/points.html', { waitUntil: 'load' }).catch(() => {});
    await wait(3500);
    const clipTo = async (sel, extra) => p.evaluate(([s, x]) => { const el = document.querySelector(s); const r = el ? el.getBoundingClientRect() : { bottom: 500 }; return Math.min(innerHeight, Math.ceil(r.bottom + window.scrollY + x)); }, [sel, extra]);
    await p.screenshot({ path: `${OUT}/1-points-${LABEL}-${w}.png`, clip: { x: 0, y: 0, width: w, height: await clipTo('.section-head', 230) } });
    const fits = await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
    say(`${fits ? 'ok' : 'FAIL'} ${LABEL} ${w}: Points tab fits the width`);
    if (LABEL === 'after') {
      const sum = p.locator('.points-how summary');
      if (await sum.count()) {
        await sum.click(); await wait(400);
        await p.screenshot({ path: `${OUT}/2-points-how-open-${w}.png`, clip: { x: 0, y: 0, width: w, height: await clipTo('.points-how', 40) } });
        say(`ok ${w}: How points work opens`);
      } else say(`FAIL ${w}: no How points work`);
      const buttons = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null && /sign in with email/i.test(b.textContent)).length);
      say(`${buttons === 0 ? 'ok' : 'FAIL'} ${w}: no Sign in with email for a player who already has an account (${buttons})`);

      // 2. Blinko tab: Play Blinko asks, then Just this once opens the Blinko app signed in
      await p.goto(BASE + '/blinko.html', { waitUntil: 'load' }).catch(() => {});
      await wait(2500);
      await p.locator('.blinko-play a').click();
      await wait(900);
      const asked = await p.locator('.bh-sheet.is-open').count();
      say(`${asked ? 'ok' : 'FAIL'} ${w}: Play Blinko asks "Open in the Blinko app?"`);
      await p.screenshot({ path: `${OUT}/3-open-in-app-question-${w}.png` });
      const sizes = await p.evaluate(() => [...document.querySelectorAll('.bh-buttons .btn')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
      say(`info ${w}: the two choices' sizes ${JSON.stringify(sizes)}`);
      if (asked) {
        await p.locator('.bh-sheet [data-choice="once"]').click();
        await wait(900);
        const opened = await p.evaluate(() => window.__opened || null);
        say(`${/^https:\/\/blinko\.giddys\.ca\/#link=lt_D{43}$/.test(opened || '') ? 'ok' : 'FAIL'} ${w}: Just this once opens the Blinko app with a link to the shop's account (not linked yet) (${opened})`);
      }

      // 3. Settings: the switch in the side panel's right panel
      await p.goto(BASE + '/shop.html', { waitUntil: 'load' }).catch(() => {});
      await wait(2500);
      const opener = p.locator('.is-panel-opener').first();
      if (await opener.count()) {
        await opener.click(); await wait(700);
        const gear = p.locator('#lq-side-left .gp-gear');
        if (await gear.count()) { await gear.click(); await wait(900); }
        const row = await p.evaluate(() => { const b = [...document.querySelectorAll('#lq-side-right button')].find((x) => /Open Blinko in the app/.test(x.textContent)); return b ? b.textContent : null; });
        say(`${row ? 'ok' : 'FAIL'} ${w}: Settings shows "${row}"`);
        await p.screenshot({ path: `${OUT}/4-settings-switch-${w}.png` });
      } else say(`FAIL ${w}: no side panel opener`);
    }
    await ctx.close();
  }
  await browser.close();
  fs.appendFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
