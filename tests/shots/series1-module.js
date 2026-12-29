// Pictures and checks of the Blinko page's Series 1 module, before and after its Coming soon plate, title and first sentence
// moved above the pack picture (Madden, Dec 29). Website blinko.html and the Giddy's Shop app's Blinko tab (www, with a stand-in
// for Capacitor), at 320 and 412 px, dark. Branch-only (series1-module-shots.yml); never merged.
//   node series1-module.js <out folder> <label>=<page url> ...
'use strict';
const { chromium } = require('playwright');
const [OUT, ...pages] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);

(async () => {
  const browser = await chromium.launch();
  for (const item of pages) {
    const [label, url] = item.split('=');
    const app = label.startsWith('app');
    for (const w of [320, 412]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
      if (app) await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
      const p = await ctx.newPage();
      p.on('pageerror', (e) => log.push(`pageerror ${label} ${w} ${e.message}`));
      await p.goto(url, { waitUntil: 'load' }); await wait(1500);
      const mod = p.locator('.emotes').first();
      await mod.scrollIntoViewIfNeeded(); await wait(1800);
      // Pause the pack's sway and peek at their middle so before and after match
      await p.addStyleTag({ content: '.s1-tilt, .s1-card, .s1-foil::after { animation-play-state: paused !important; animation-delay: -2.3s !important; }' });
      await mod.evaluate((m) => m.scrollIntoView({ block: 'start' })); await p.evaluate(() => (document.querySelector('.blinko-scroll') || document.scrollingElement).scrollBy(0, -70)); await wait(900);
      await mod.screenshot({ path: `${OUT}/${label}-${w}-module.png` });
      await p.screenshot({ path: `${OUT}/${label}-${w}-screen.png` });
      const L = await p.evaluate(() => {
        const r = (s) => document.querySelector(s)?.getBoundingClientRect();
        const badge = document.querySelector('.emotes .badge');
        const cs = badge && getComputedStyle(badge);
        return {
          badgeTop: r('.emotes .badge')?.top, title: r('.emotes h3'), card: r('.s1-card'), pack: r('.s1-pack'),
          intro: r('.emotes-intro'), firstText: document.querySelector('.emotes-intro p, .emotes-copy p')?.textContent.trim(),
          plate: cs ? cs.backgroundImage.includes('gradient') : false, radius: cs?.borderTopLeftRadius,
          fits: document.scrollingElement.scrollWidth <= innerWidth + 1,
        };
      });
      ok(L.fits, `${label} ${w}: nothing wider than the screen`);
      ok(L.plate, `${label} ${w}: Coming soon is the metal plate (radius ${L.radius})`);
      ok(L.title.bottom <= L.card.top, `${label} ${w}: title above the pack picture (title bottom ${L.title.bottom.toFixed(1)}, card top ${L.card.top.toFixed(1)})`);
      if (L.intro) ok(L.card.top - L.intro.bottom >= 12, `${label} ${w}: first sentence to peeking card ${(L.card.top - L.intro.bottom).toFixed(1)} px`);
      log.push(`   ${label} ${w}: first words under the title: "${L.firstText?.slice(0, 60)}"`);
      await ctx.close();
    }
  }
  await browser.close();
  console.log(log.join('\n'));
})();
