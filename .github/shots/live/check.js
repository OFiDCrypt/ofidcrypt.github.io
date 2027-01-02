// Live check only (branch way-in-live-check, never merge): the live sites after "Publish way in and name", signed out, dark.
const { chromium } = require('playwright');
const path = require('node:path');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const go = async (name, url, w, h, { menu = false, clip = false } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: w < 900, hasTouch: w < 900, colorScheme: 'dark' });
    const p = await ctx.newPage();
    await p.goto(url, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    if (menu) { await p.locator('.menu-btn').first().click(); await p.waitForTimeout(700); }
    const info = await p.evaluate(() => ({ chip: document.querySelector('.header .account-chip')?.getAttribute('href') || null,
      row: document.querySelector('#menu .account-row small')?.textContent || null, store: [...document.querySelectorAll('.open-store')].map(a => a.href),
      player: !!document.querySelector('[data-f="player"]') }));
    if (clip) await p.screenshot({ path: path.join(out, `${name}-${w}.png`), clip: { x: 0, y: 0, width: w, height: 90 } });
    else await p.screenshot({ path: path.join(out, `${name}-${w}.png`) });
    console.log(name, w, JSON.stringify(info));
    await ctx.close();
  };
  for (const w of [320, 412]) {
    await go('ofidcrypt-menu', 'https://www.ofidcrypt.com/', w, 800, { menu: true });
    await go('giddys-menu', 'https://giddys.ca/', w, 800, { menu: true });
  }
  await go('ofidcrypt-header', 'https://www.ofidcrypt.com/', 1280, 700, { clip: true });
  await go('signup-player', 'https://www.ofidcrypt.com/pages/signup#player', 412, 860);
  const r = await (await fetch('https://www.ofidcrypt.com/liquidity/signup/signup.js?v=2027-01-02p')).text();
  const lp = await (await fetch('https://giddys.ca/liquidity/points/liquidity-panel.js?v=2027-01-02p')).text();
  console.log('signup.js has Player name:', r.includes("'Player name'"), '| panel has account link:', lp.includes('Change it on your OFiD account'));
  await b.close();
})();
