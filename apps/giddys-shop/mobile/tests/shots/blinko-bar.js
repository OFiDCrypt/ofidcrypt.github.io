// Pictures and checks of the Blinko tab's Play Blinko button against the lower nav (Madden, Dec 27: "It sits too high above lower
// nav when it didn't 3 or 4 builds ago"), at 360 and 412 px, with and without Demo mode, for one app copy. Run by a branch-only
// workflow (shop-blinko-bar-shots.yml, left out at merge):   node blinko-bar.js <app base url> <out folder> <label>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, OUT, LABEL] = process.argv.slice(2);
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // a made-up wallet for the pictures
const log = [];
(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 412]) for (const demo of [true, false]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    await ctx.addInitScript(([a, d]) => { try {
      localStorage.setItem('ofid_wallet', JSON.stringify({ address: a, walletName: 'Privy', signIn: true }));
      if (d) localStorage.setItem('lq-demo-wallet', a); else localStorage.removeItem('lq-demo-wallet');
    } catch (e) { /* frames with no storage */ } }, [ADDR, demo]);
    const p = await ctx.newPage();
    await p.goto(APP + '/blinko.html', { waitUntil: 'load' }); await new Promise((r) => setTimeout(r, 2000));
    const m = await p.evaluate(() => {
      const btn = document.querySelector('.blinko-play .btn').getBoundingClientRect();
      const nav = document.querySelector('body > .tabs').getBoundingClientRect();
      const tab = document.querySelector('.lq-demo-tab.on');
      const t = tab && tab.getBoundingClientRect();
      return { gap: Math.round(nav.top - btn.bottom), overTab: t ? Math.round(btn.bottom - t.top) : null };
    });
    log.push(`${LABEL} ${w} ${demo ? 'demo' : 'no-demo'}: button ${m.gap} px above the lower nav${m.overTab !== null ? `, ${m.overTab > 0 ? 'over the Demo tab by ' + m.overTab : 'clear of the Demo tab by ' + -m.overTab} px` : ''}`);
    await p.screenshot({ path: `${OUT}/${LABEL}-${w}-${demo ? 'demo' : 'no-demo'}.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
  fs.appendFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
