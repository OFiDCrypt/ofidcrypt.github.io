// Pictures of giddys.ca/wheel's guest view at 375 and 320 px, dark (branch-only, wheel-page-shots.yml, never merged):
// first view, after a practice spin, "Sign in" opened, and the page's end above the app bar.   node wheel-page-shots.js <site url> <out>
'use strict';
const { chromium } = require('playwright');
const [SITE, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
(async () => {
  const browser = await chromium.launch();
  for (const w of [375, 320]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push('pageerror ' + e.message));
    await p.route('**/v1/wheel/practice', (r) => r.fulfill({ json: { spin: { segment: 2, base: 100, multiplier: 2 } } }));   // test only: no engine call from CI
    await p.route('**/v1/wheel', (r) => r.fulfill({ json: { enabled: true, segments: [50, 75, 100, 150, 200, 300, 500], multipliers: [1, 2, 3, 5], segmentWeights: [34, 24, 18, 11, 7, 4, 2], multiplierWeights: [80, 12, 5, 3], spinsPerDay: 1, resetsAt: new Date(Date.now() + 9 * 36e5).toISOString(), needsAccount: true, signedIn: false, canSpin: false, today: [] } }));
    await p.goto(`${SITE}/wheel.html`, { waitUntil: 'load' }); await wait(2000);
    await p.screenshot({ path: `${OUT}/${w}-1-first.png` });
    log.push(`${w} sign-in line before practice: ${await p.isVisible('.lqw-have')}`);
    await p.click('.lqw-actions > button'); await wait(9000);
    await p.screenshot({ path: `${OUT}/${w}-2-after-practice.png` });
    await p.click('.lqw-link'); await wait(1200);
    log.push(`${w} card title after Sign in: ${await p.textContent('#wheel-signin h3')}`);
    await p.screenshot({ path: `${OUT}/${w}-3-signin.png`, fullPage: true });
    const m = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const a = r('#wheel-signin .lq-card'), b = r('.wh-info .lq-card');
      const h2 = getComputedStyle(document.querySelector('.wh-info h2')), h3 = getComputedStyle(document.querySelector('#wheel-signin h3'));
      const li = document.querySelector('#wheel-steps li'), num = li.querySelector('b').getBoundingClientRect(), t = li.querySelector('strong').getBoundingClientRect();
      return { cardsLeft: [Math.round(a.left), Math.round(b.left)], cardsRight: [Math.round(a.right), Math.round(b.right)], gapCards: Math.round(b.top - a.bottom),
        headings: [h2.fontSize + ' ' + h2.fontWeight + ' ' + h2.color, h3.fontSize + ' ' + h3.fontWeight + ' ' + h3.color],
        stepCentres: [Math.round(num.top + num.height / 2), Math.round(t.top + t.height / 2)], headingGap: Math.round(li.getBoundingClientRect().top - document.querySelector('.wh-info h2').getBoundingClientRect().bottom) };
    });
    log.push(`${w} ${JSON.stringify(m)}`);
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await wait(600);
    await p.screenshot({ path: `${OUT}/${w}-4-end.png` });
    await p.evaluate(() => document.querySelector('.wh-info .note').scrollIntoView({ block: 'end' })); await wait(400);
    const hidden = await p.evaluate(() => { const n = document.querySelector('.wh-info .note').getBoundingClientRect(), t = document.querySelector('.tabs').getBoundingClientRect(); return n.bottom > t.top; });
    log.push(`${w} disclaimer under the app bar when scrolled to it: ${hidden}`);
    await p.screenshot({ path: `${OUT}/${w}-5-disclaimer.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log(log.join('\n')); console.log('FAIL error', e.message); });
