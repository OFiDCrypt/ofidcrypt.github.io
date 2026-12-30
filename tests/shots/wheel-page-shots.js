// Pictures of giddys.ca/wheel's guest view, dark (branch-only, wheel-page-shots.yml, never merged): laptops 1440x813, 1280x720,
// 1536x864, 1920x1080 (is the button above the bottom bar on the first view?) and phones 375 and 320 (unchanged?).
//   node wheel-page-shots.js <site url> <out>
'use strict';
const { chromium } = require('playwright');
const [SITE, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
(async () => {
  const browser = await chromium.launch();
  const sizes = [[1440, 813, 1], [1280, 720, 1], [1536, 864, 1], [1920, 1080, 1], [375, 760, 2], [320, 640, 2]];
  for (const [w, h, dpr] of sizes) {
    const mobile = w < 900;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile, colorScheme: 'dark' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push('pageerror ' + e.message));
    await p.route('**/v1/wheel/practice', (r) => r.fulfill({ json: { spin: { segment: 2, base: 100, multiplier: 2 } } }));   // test only: no engine call from CI
    await p.route('**/v1/wheel', (r) => r.fulfill({ json: { enabled: true, segments: [50, 75, 100, 150, 200, 300, 500], multipliers: [1, 2, 3, 5], segmentWeights: [34, 24, 18, 11, 7, 4, 2], multiplierWeights: [80, 12, 5, 3], spinsPerDay: 1, resetsAt: new Date(Date.now() + 9 * 36e5).toISOString(), needsAccount: true, signedIn: false, canSpin: false, today: [] } }));
    await p.goto(`${SITE}/wheel.html`, { waitUntil: 'load' }); await wait(2000);
    const m = await p.evaluate(() => {
      const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
      const btn = r('.lqw-actions > button'), have = r('.lqw-have'), bar = r('.tabs'), wheel = r('.lqw-wheelbox');
      return { btnBottom: Math.round(btn.bottom), haveBottom: have ? Math.round(have.bottom) : null, barTop: Math.round(bar.top), wheel: Math.round(wheel.width), heroLeft: Math.round(r('.wh-hero').left), playLeft: Math.round(r('.wh-play').left), scrollX: document.documentElement.scrollWidth > innerWidth };
    });
    const ok = mobile ? !m.scrollX : (m.btnBottom <= m.barTop && m.haveBottom <= m.barTop);
    log.push(`${ok ? 'ok' : (mobile ? 'FAIL' : 'FAIL')} ${w}x${h} ${JSON.stringify(m)}`);
    await p.screenshot({ path: `${OUT}/${w}x${h}-first.png` });
    if (mobile) await p.screenshot({ path: `${OUT}/${w}-full.png`, fullPage: true });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log(log.join('\n')); console.log('FAIL error', e.message); });
