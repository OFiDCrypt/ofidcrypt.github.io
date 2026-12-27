// Pictures of the app's account picture, now inside the side panel (the shop logo opens it). Run by a branch-only workflow.
//   node account-picture.js <app base url> <out folder>
// Signed out: the plain outline. Signed in before the fix: only the first letter (the Points tab read profile.picture, which the
// points engine never sends). Signed in after: the person's own picture (profile.avatarUrl). The header (no picture) and the side panel, 320 and 412 px.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, OUT] = process.argv.slice(2);
const results = [];
const ok = (cond, what) => { results.push(`${cond ? 'ok' : 'FAIL'} ${what}`); console.log(`${cond ? 'ok' : 'FAIL'} ${what}`); };
const PIC = 'https://giddys.ca/media/giddys/collectibles/heroes/giddy.webp';   // stands in for a player's own picture
const STATES = {
  'signed-out': null,
  'signed-in-before': { name: 'Madden', picture: '' },
  'signed-in-after': { name: 'Madden', picture: PIC },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) for (const [state, acct] of Object.entries(STATES)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    await ctx.addInitScript((a) => { if (a) localStorage.setItem('lq:account-chip', JSON.stringify(a)); else localStorage.removeItem('lq:account-chip'); }, acct);
    const p = await ctx.newPage();
    await p.goto(APP + '/shop.html', { waitUntil: 'networkidle' }).catch(() => {});
    await wait(1200);
    ok(await p.locator('.header .account-chip').count() === 0, `${w} ${state}: no account picture in the header`);
    await p.screenshot({ path: `${OUT}/${w}-${state}-header.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
    await p.locator('.header .brand').click(); await wait(700);
    ok(await p.locator('#lq-side-left.open').count() === 1, `${w} ${state}: the shop logo opens the panel`);
    const chip = p.locator('#lq-side-left .gp-me .account-chip');
    const hasOutline = await chip.locator('svg').count() === 1;
    const imgReady = await chip.locator('img.is-ready').count() === 1;
    if (state === 'signed-out') ok(hasOutline && !imgReady, `${w} signed out: plain outline in the panel`);
    if (state === 'signed-in-before') ok(!hasOutline && !imgReady && (await chip.innerText()).trim().startsWith('M'), `${w} signed in, no picture: first letter`);
    if (state === 'signed-in-after') ok(imgReady, `${w} signed in with a picture: the picture shows in the panel`);
    await p.screenshot({ path: `${OUT}/${w}-${state}-panel.png` });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, results.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
