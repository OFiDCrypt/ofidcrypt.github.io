// Pictures, a recording and checks of the side panels' tabs, as in Trip Sheet's left drawer (side branch shop-app-drawer-tab only;
// .github/workflows/shop-side-panel-motion-shots.yml runs it). Madden, Jan 2, 2027: the left tab should be attached to the drawer
// and act like Trip Sheet's; the right drawer's tab shows only while it is open, so it says it can be slid closed.
//   node drawer-tabs.js <web base url> <out folder>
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

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, recordVideo: { dir: OUT, size: { width: 412, height: 860 } } });
  await ctx.route(/\/shop\.html$/, async (route) => {
    const res = await route.fetch();
    route.fulfill({ response: res, body: (await res.text()).replace(/<head>/i, '<head>\n  ' + TAGS) });
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(WEB + '/shop.html', { waitUntil: 'domcontentloaded' });
  await wait(1500);
  const box = (sel) => p.locator(sel).evaluate((n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, h: r.height, o: +getComputedStyle(n).opacity }; });
  const L = '.lq-side-tab--left', R = '.lq-side-tab--right';
  let t = await box(L);
  ok(t.l < 1 && t.o > 0.3 && t.o < 0.6, `left tab rests muted on the screen edge (x ${t.l.toFixed(0)}, opacity ${t.o})`);
  t = await box(R);
  ok(t.o === 0, `right tab is not shown while Settings is closed (opacity ${t.o})`);
  await p.screenshot({ path: `${OUT}/1-closed.png` });

  // Drag the left tab toward the middle: the menu follows the finger, then opens on letting go
  t = await box(L);
  const y = t.t + t.h / 2;
  await p.mouse.move(t.l + 3, y);
  await p.mouse.down();
  for (let x = 3; x <= 160; x += 12) { await p.mouse.move(x, y); await wait(16); }
  await wait(60);
  const mid = await box('#lq-side-left');
  const tabMid = await box(L);
  ok(mid.r > 120 && mid.r < 200, `the menu follows the finger (its edge at ${mid.r.toFixed(0)} px)`);
  ok(Math.abs(tabMid.l - mid.r) < 2, `the tab stays on the menu's edge under the finger (${tabMid.l.toFixed(0)} px)`);
  await p.screenshot({ path: `${OUT}/2-pulling.png` });
  await p.mouse.up();
  await wait(700);
  const open = await box('#lq-side-left');
  t = await box(L);
  ok(await p.locator('#lq-side-left.open').count() === 1, 'letting go past a quarter opens the menu');
  ok(Math.abs(t.l - open.r) < 2 && t.o === 1, `open, the tab rides on the menu's edge at full colour (${t.l.toFixed(0)} px, opacity ${t.o})`);
  ok(await p.locator(L).getAttribute('aria-label') === 'Close menu' && await p.locator(L).getAttribute('aria-expanded') === 'true', 'the tab now says it closes the menu');
  await p.screenshot({ path: `${OUT}/3-menu-open.png` });

  // Tap the tab: the menu closes and the tab slides back with it
  await p.locator(L).click({ force: true });
  await wait(150);
  const sliding = await box(L);
  await wait(600);
  t = await box(L);
  ok(await p.locator('#lq-side-left.open').count() === 0 && t.l < 1, `a tap on the tab closes the menu, and the tab slides back with it (${sliding.l.toFixed(0)} px mid-way, then ${t.l.toFixed(0)} px)`);

  // Open again, then push it out by the tab
  await p.locator(L).click({ force: true });
  await wait(600);
  t = await box(L);
  await p.mouse.move(t.l + 3, y);
  await p.mouse.down();
  for (let x = t.l + 3; x >= t.l - 200; x -= 14) { await p.mouse.move(x, y); await wait(16); }
  await p.mouse.up();
  await wait(700);
  ok(await p.locator('#lq-side-left.open').count() === 0, 'a drag on the tab toward the edge pushes the menu out');

  // A short pull springs back
  t = await box(L);
  await p.mouse.move(t.l + 3, y); await p.mouse.down();
  for (let x = 3; x <= 50; x += 8) { await p.mouse.move(x, y); await wait(30); }
  await wait(150); await p.mouse.up(); await wait(700);
  t = await box(L);
  ok(await p.locator('#lq-side-left.open').count() === 0 && t.l < 1 && t.o < 0.6, 'a short, slow pull springs back, the tab muted on the edge again');

  // Settings: its tab appears as it slides out, on its left edge
  await p.locator(L).click({ force: true });
  await wait(600);
  await p.locator('#lq-side-left .gp-gear').click();
  await wait(700);
  const set = await box('#lq-side-right');
  t = await box(R);
  ok(await p.locator('#lq-side-right.open').count() === 1 && Math.abs(t.r - set.l) < 2 && t.o === 1, `open, Settings shows its tab on its left edge (${t.r.toFixed(0)} px, panel at ${set.l.toFixed(0)} px)`);
  t = await box(L);
  ok(await p.locator('#lq-side-left.open').count() === 0 && t.l < 1, 'the menu closed as Settings opened, and its tab went back to the edge');
  await p.screenshot({ path: `${OUT}/4-settings-open.png` });
  t = await box(R);
  await p.mouse.move(t.l + 3, y); await p.mouse.down();
  for (let x = t.l + 3; x <= t.l + 220; x += 14) { await p.mouse.move(x, y); await wait(16); }
  await p.mouse.up(); await wait(700);
  t = await box(R);
  ok(await p.locator('#lq-side-right.open').count() === 0 && t.o === 0, 'dragging the Settings tab toward its edge slides Settings closed, and its tab goes with it');
  await p.screenshot({ path: `${OUT}/5-closed-again.png` });
  ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await ctx.close();
  await browser.close();
})();
