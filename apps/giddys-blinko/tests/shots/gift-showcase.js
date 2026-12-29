'use strict';
// Pictures only (branch gift-showcase-phones-pictures, never merged): the card gift reveal before and after the Dec 29 phone fixes.
//   node gift-showcase.js <base url of the app folder> <out dir> <label>
// For each phone (Android Chrome as a Galaxy S25, iPhone 16 Safari with its toolbars, and the iPhone 16 home-screen app) it saves:
//   frames: the reveal stopped at set moments (each animation set to that moment by hand, so before and after line up exactly)
//   end:    the end screen after the reveal has really played out, with a long message, to show the buttons fit
//   live:   (Android only) screenshots while it plays in real time with the graphics memory held low, where the breakup showed
// and prints what it saw (whether the buttons are on screen, the gate, and the browser's layer list size estimate).
const { chromium, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , base, out, label] = process.argv;
const MOMENTS = [['dark', 120], ['spots', 1200], ['pan-down', 1900], ['turn', 3450], ['logo', 4250], ['pads', 5300], ['picture', 6500], ['zoom-out', 7300]];
const LONG = 'Merry Christmas from all of us at Giddy\u2019s!\nThanks for playing every day. Here is a card for your collection, with a few more lines so the message box is full.';
const PHONES = [
  { name: 'android', engine: chromium, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
    ctx: { viewport: { width: 384, height: 832 }, deviceScaleFactor: 2.8125, isMobile: true, hasTouch: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 15; SM-S931W) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' } },
  { name: 'iphone-safari', engine: webkit, ctx: { viewport: { width: 393, height: 659 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' } },
  { name: 'iphone-app', engine: webkit, ctx: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148' } },
];
const log = (...a) => console.log(`[${label}]`, ...a);

/** Open the reveal; tap "Tap to open" if it asks. Returns whether it asked. */
async function open(page, opts) {
  await page.goto(`${base}/tests/shots/gift-showcase.html`);
  await page.waitForFunction(() => !!(window.GBlinko && GBlinko.GiftReveal));
  await page.evaluate(o => window.__go(o), opts);
  await page.waitForTimeout(250);
  const gate = await page.$('.gr-gate button');
  if (gate) { await page.screenshot({ path: path.join(out, `${opts.tag}-gate.png`) }); await gate.click({ force: true }); await page.waitForTimeout(120); }
  return !!gate;
}
/** Every animation on the page stopped at `t` ms after the reveal began (the ambient ones too). */
const freezeAt = (page, t) => page.evaluate(ms => {
  const list = document.getAnimations();
  const t0 = Math.min(...list.map(a => (a.startTime === null ? Infinity : a.startTime)).filter(Number.isFinite));
  list.forEach(a => { a.pause(); a.currentTime = ms + (Number.isFinite(t0) && a.startTime !== null ? a.startTime - t0 : 0); });
}, t);

async function phone(p) {
  const browser = await p.engine.launch({ args: p.args || [] });
  try {
    const ctx = await browser.newContext(p.ctx);
    const page = await ctx.newPage();
    page.on('pageerror', e => log(p.name, 'page error:', e.message));
    // ---- frames ----
    const gate = await open(page, { tag: `${p.name}` });
    log(p.name, 'asked to tap to open:', gate);
    for (const [name, t] of MOMENTS) {
      await freezeAt(page, t); await page.waitForTimeout(140);
      await page.screenshot({ path: path.join(out, `${p.name}-${name}.png`) });
    }
    // ---- the end, played for real, with a long message ----
    await open(page, { tag: `${p.name}-end`, message: LONG });
    await page.evaluate(() => { window.__hold = false; window.__runHeld(7000); });
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.__runHeld(0));
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `${p.name}-end.png`) });
    const fit = await page.evaluate(() => {
      const r = el => { const b = document.querySelector(el); return b ? b.getBoundingClientRect() : null; };
      const btn = r('.gr-btns'), head = r('.gr-head'), op = getComputedStyle(document.querySelector('.gr-btns')).opacity;
      return { screen: innerHeight, headTop: head && Math.round(head.top), buttonsBottom: btn && Math.round(btn.bottom), buttonsOpacity: op, cam: getComputedStyle(document.querySelector('.gr-camera')).transform };
    });
    log(p.name, 'end screen:', JSON.stringify(fit), fit.buttonsBottom <= fit.screen && fit.headTop >= 0 && +fit.buttonsOpacity > 0.99 ? 'FITS, buttons showing' : 'DOES NOT FIT or buttons hidden');
    // ---- live on the iPhone: the close-ups as they really play (the frame-driven lens), at set moments after the tap ----
    if (p.name === 'iphone-app') {
      await page.goto(`${base}/tests/shots/gift-showcase.html`);
      await page.waitForFunction(() => !!(window.GBlinko && GBlinko.GiftReveal));
      await page.evaluate(() => window.__go({}));
      await page.waitForTimeout(250);
      const g = await page.$('.gr-gate button'); if (g) await g.click({ force: true });
      const t0 = Date.now();
      for (const [name, t] of [['logo', 4300], ['pads', 5400], ['picture', 6600]]) {
        await page.waitForTimeout(Math.max(0, t - (Date.now() - t0)));
        const lens = await page.evaluate(() => { const l = document.querySelector('.gr-lens'); return l ? getComputedStyle(l).transform : 'none'; });
        log(p.name, `live ${name} at ${Date.now() - t0} ms, lens:`, lens);
        await page.screenshot({ path: path.join(out, `${p.name}-live-${name}.png`) });
      }
    }
    // ---- live, Android only: the reveal in real time, screenshots as it goes ----
    if (p.name === 'android') {
      await open(page, { tag: `${p.name}-live`, hold: false });
      const t0 = Date.now();
      for (let i = 0; i < 18; i++) {
        await page.screenshot({ path: path.join(out, `${p.name}-live-${String(i).padStart(2, '0')}.png`), scale: 'css' });
        const wait = 500 - ((Date.now() - t0) % 500); await page.waitForTimeout(wait);
      }
    }
    await ctx.close();
  } finally { await browser.close(); }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const p of PHONES) {
    const dir = path.join(out); fs.mkdirSync(dir, { recursive: true });
    try { await phone(p); } catch (e) { log(p.name, 'FAILED', e.message); }
  }
})();
