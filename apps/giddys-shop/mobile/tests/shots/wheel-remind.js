// Pictures of the daily spin reminder (pictures branch wheel-remind-pictures only; .github/workflows/wheel-remind-shots.yml runs it).
//   node wheel-remind.js <app base url> <web base url> <out folder> <before|after>
// App: the www copy that build-www.js makes, with a stand-in for Capacitor so the app's scripts run as on an Android phone.
// Web: the repository served as it is. Both signed in to a made-up account; every points engine call is answered here, so nothing
// real is used: the wheel has today's spin waiting, and "Don't remind me" only changes the answer this script gives back.
'use strict';
const { chromium } = require('playwright');
const [APP, WEB, OUT, LABEL] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { const line = `${cond ? 'ok' : 'FAIL'} ${LABEL} ${what}`; results.push(line); console.log(line); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FAKE_ANDROID = `window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`;
const ACCOUNT = JSON.stringify({ playerKey: 'pk_test_picture', refreshToken: 'rt_test_picture' });
const ME = { app: 'giddys-shop', profile: { id: 'p_pic', name: 'Madden', guest: false, nameChosen: true, avatarUrl: null, level: 3, points: 1240, onLeaderboards: true },
  lifetimePoints: 1240, level: { level: 3, from: 1000, next: 2500 }, owned: {}, unlocked: [], unlockedThemes: [], menuThemes: [], unlockedCards: [], unlockedIds: [],
  choices: {}, games: {}, activities: {}, apps: [{ id: 'i1', provider: 'device', app: 'giddys-shop', client: 'android', linkedAt: '2026-12-20T00:00:00.000Z' }, { id: 'i2', provider: 'account', app: 'accounts', client: 'web', linkedAt: '2026-12-20T00:00:00.000Z' }] };

async function engine(ctx, state) {
  await ctx.route(/\/v1\//, async (route) => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname, m = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (/\/v1\/auth\/(refresh|player-key)$/.test(path)) return json({ accessToken: 'at_pic', refreshToken: 'rt_test_picture', playerKey: 'pk_test_picture' });
    if (path === '/v1/me') return json(ME);
    if (path === '/v1/wheel') return json({ enabled: true, segments: [25, 50, 75, 100, 150, 250, 500, 50], multipliers: [1, 2, 3, 5], segmentWeights: [20, 18, 15, 14, 12, 10, 3, 8], multiplierWeights: [60, 25, 10, 5],
      spinsPerDay: 1, resetsAt: new Date(Date.now() + 5 * 3600e3).toISOString(), resetZone: 'America/Vancouver', needsAccount: true, signedIn: true, canSpin: true,
      ...(state.engineKnowsRemind ? { remind: state.remind } : {}), today: [] });
    if (path === '/v1/wheel/remind' && m === 'POST') { const b = JSON.parse(req.postData() || '{}'); state.remind = !!b.on; state.posts.push(b.on); return json({ remind: state.remind }); }
    if (/leaderboards/.test(path)) return json({ board: 'giddys', rows: [], me: null });
    if (/\/v1\/me\/apps/.test(path)) return json({ apps: ME.apps });
    return json({ error: { code: 'not_found', message: 'not in the picture script' } }, 404);
  });
}

(async () => {
  const browser = await chromium.launch();
  const page = async (width, { app = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const state = { remind: true, posts: [], engineKnowsRemind: LABEL === 'after' };
    if (app) await ctx.addInitScript(FAKE_ANDROID);
    await ctx.addInitScript(({ acc, app }) => {
      if (sessionStorage.getItem('pic:set')) return;   // once per context, so a tick stays through a reload
      sessionStorage.setItem('pic:set', '1');
      sessionStorage.setItem('giddys-shop:intro-played', '1');   // no intro video over the shop
      localStorage.setItem('lq:giddys-shop:account', acc);
      localStorage.setItem('lq:giddys-shop:signed-in', '1');
      localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Madden', picture: '' }));
      if (app) localStorage.setItem('giddys-shop:blinko-open', 'ask');
    }, { acc: ACCOUNT, app });
    await engine(ctx, state);
    const p = await ctx.newPage();
    p.errors = [];
    p.on('pageerror', (e) => p.errors.push(e.message));
    p.state = state;
    return p;
  };
  const shot = (p, name, opts = {}) => p.screenshot({ path: `${OUT}/${LABEL}-${name}.png`, ...opts });
  const fits = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);

  for (const w of [320, 412]) {
    // ---------- the app: the sheet slides up by itself, then Settings ----------
    const a = await page(w, { app: true });
    await a.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(4500);
    const sheet = a.locator('#daily-wheel.is-open');
    ok(await sheet.count() === 1, `app ${w}: the daily spin sheet slid up by itself`);
    await shot(a, `app-${w}-1-sheet`);
    const box = a.locator('#daily-wheel .lq-remind input');
    if (await box.count()) {
      await box.check(); await wait(500);
      ok(a.state.posts[0] === false, `app ${w}: ticking Don't remind me tells the account`);
      await shot(a, `app-${w}-2-sheet-ticked`);
      await box.uncheck(); await wait(300);
    } else ok(LABEL === 'before', `app ${w}: no Don't remind me box (before)`);
    await a.locator('#daily-wheel .cancel').click().catch(() => {}); await wait(600);
    await a.locator('.header .is-panel-opener').click().catch(() => {}); await wait(800);
    await a.locator('#lq-side-left .gp-gear').click().catch(() => {}); await wait(900);
    ok(await a.locator('#lq-side-right.open').count() === 1, `app ${w}: Settings opened`);
    await shot(a, `app-${w}-3-settings`);
    const sw = a.locator('#lq-side-right button', { hasText: 'Spin reminder' });
    if (await sw.count()) {
      ok((await sw.innerText()).includes('On'), `app ${w}: Settings shows Spin reminder: On`);
      await sw.click(); await wait(600);
      ok((await sw.innerText()).includes('Off') && a.state.remind === false, `app ${w}: the switch turns it off on the account`);
      await shot(a, `app-${w}-4-settings-off`);
    } else ok(LABEL === 'before', `app ${w}: no Spin reminder switch (before)`);
    ok(await fits(a), `app ${w}: nothing wider than the screen`);
    ok(!a.errors.length, `app ${w}: no script errors${a.errors.length ? ': ' + a.errors.join(' | ') : ''}`);
    // After "Off", a new open shows no sheet (the account said Don't remind me)
    if (LABEL === 'after') {
      await a.evaluate(() => localStorage.removeItem('lq:giddys-shop:wheel-offered'));
      await a.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {}); await wait(4000);
      ok(await a.locator('#daily-wheel.is-open').count() === 0, `app ${w}: with the reminder off, the sheet stays shut on the next open`);
    }
    await a.context().close();

    // ---------- the website: the slide-out on the home page, then the Leaderboard page's Notifications card ----------
    const s = await page(w);
    await s.goto(WEB + '/index.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(5000);
    ok(await s.locator('#daily-wheel.is-open').count() === (LABEL === 'after' ? 1 : 0), `web ${w}: the daily spin ${LABEL === 'after' ? 'slides out by itself' : 'does not slide out (bell only)'}`);
    await shot(s, `web-${w}-1-home`);
    const wbox = s.locator('#daily-wheel .lq-remind input');
    if (await wbox.count()) { await wbox.check(); await wait(500); ok(s.state.posts[0] === false, `web ${w}: ticking tells the account`); await shot(s, `web-${w}-2-home-ticked`); }
    await s.goto(WEB + '/leaderboard.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(2500);
    const card = s.locator('.lb-remind');
    ok((await card.count()) === (LABEL === 'after' ? 1 : 0), `web ${w}: Notifications card ${LABEL === 'after' ? 'under Signed in as' : 'not there (before)'}`);
    if (await card.count()) ok((await card.innerText()).includes(LABEL === 'after' ? 'Spin reminder: Off' : ''), `web ${w}: the card shows the account's choice (Off after the tick)`);
    await shot(s, `web-${w}-3-leaderboard`);
    ok(await fits(s), `web ${w}: nothing wider than the screen`);
    ok(!s.errors.length, `web ${w}: no script errors${s.errors.length ? ': ' + s.errors.join(' | ') : ''}`);
    await s.context().close();
  }
  await browser.close();
  require('fs').writeFileSync(`${OUT}/${LABEL}-result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
