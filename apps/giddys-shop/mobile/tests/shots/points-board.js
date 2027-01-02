// The Points tab's Leaderboard in the app's Android copy (www), 412 px, dark, with the engine's answers stood in (sample board, no
// account): the board and period buttons are the website Leaderboard's pills and no Linked apps card shows. Branch-only check
// (shop-linked-apps-shots.yml).   node points-board.js <app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };
const board = { rows: [
  { rank: 1, name: 'Bouncy fan', value: 4820 }, { rank: 2, name: 'Cheeky', value: 3910 }, { rank: 3, name: 'Rex', value: 2750 },
  { rank: 4, name: 'Buster', value: 1980 }, { rank: 5, name: 'Giddy', value: 1205 } ] };
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`pageerror ${e.message}`));
  await p.route(/\/health$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.route(/\/v1\/leaderboards\//, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(board) }));
  await p.route(/\/v1\/(catalog|me|apps)/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await p.goto(APP + '/points.html', { waitUntil: 'load' });
  await p.waitForSelector('#points .lq-tab', { timeout: 15000 }).catch(() => log.push('FAIL no board buttons'));
  await wait(2500);
  const v = await p.evaluate(() => {
    const t = [...document.querySelectorAll('#points .lq-tab')], s = t[0] && getComputedStyle(t[0]);
    return { tabs: t.map((x) => x.textContent), radius: s && s.borderRadius, font: s && s.fontSize, heads: [...document.querySelectorAll('#points .lq-card h3')].map((h) => h.textContent) };
  });
  log.push('board ' + JSON.stringify(v));
  ok(v.tabs.length >= 3 && parseFloat(v.radius) >= 100, `board buttons are pills (radius ${v.radius}, ${v.font})`);
  ok(!v.heads.some((h) => /linked apps/i.test(h)), 'no Linked apps card on the Points tab');
  const card = await p.$('#points .lq-card:has(> .lq-tabs)');
  if (card) await card.screenshot({ path: `${OUT}/points-leaderboard-card.png` });
  await p.screenshot({ path: `${OUT}/points-tab.png` });
  console.log(log.join('\n'));
  await browser.close();
})().catch((e) => { console.log('FAIL', e.message); process.exit(0); });
