// Pictures and checks of the OFiDCrypt footer (Wallet, Commerce, Patrons stores, Cards) and the Merchant Services
// more-info form (Madden, Dec 29), before and after, at 320 and 412 px, dark. Branch-only (footers-more-info-shots.yml).
//   node footers-more-info.js <out folder> <before site> <after site>
// The form's /api/more-info is answered inside the browser (sent, or not set up yet): no mail is sent.
'use strict';
const { chromium } = require('playwright');
const [OUT, BEFORE, AFTER] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);

async function page(browser, w, url, api) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`pageerror ${url} ${w} ${e.message}`));
  if (api) await p.route('**/api/more-info', (r) => r.fulfill({ status: api.status, contentType: 'application/json', body: JSON.stringify(api.body) }));
  await p.goto(url, { waitUntil: 'load' }); await wait(1200);
  // Show every .reveal block at once, so pictures don't catch a block mid-fade
  await p.addStyleTag({ content: '.reveal { opacity: 1 !important; transform: none !important; transition: none !important; } header.header { position: static !important; }' });   // the bar that sticks to the top would cover part of a block's picture
  return { ctx, p };
}

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    // 1. Footers: OFiDCrypt home before and after, Giddy's home after (for comparing the two)
    for (const [label, url] of [['ofidcrypt-before', `${BEFORE}/index.html`], ['ofidcrypt-after', `${AFTER}/index.html`], ['giddys', `${AFTER}/giddys/index.html`]]) {
      const { ctx, p } = await page(browser, w, url);
      const f = p.locator('footer.site-footer:not([hidden])').first();
      await f.scrollIntoViewIfNeeded(); await wait(400);
      await f.screenshot({ path: `${OUT}/footer-${label}-${w}.png` });
      const L = await f.evaluate((el) => ({ heads: [...el.querySelectorAll('.sf-head')].map((h) => h.textContent), links: [...el.querySelectorAll('nav a')].map((a) => a.textContent) }));
      log.push(`   ${label} ${w}: ${L.heads.map((h, i) => h).join(' | ')} :: ${L.links.join(', ')}`);
      if (label !== 'ofidcrypt-before') ok(L.links.includes('Wallet'), `${label} ${w}: Wallet in the footer`);
      ok(await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1), `${label} ${w}: nothing wider than the screen`);
      await ctx.close();
    }
    // 2. Merchant Services partner card: before, after (closed), after (open), after (sent), after (not set up)
    const shots = [['before', BEFORE, null, false], ['closed', AFTER, null, false], ['open', AFTER, null, true],
      ['sent', AFTER, { status: 200, body: { ok: true } }, 'send'], ['not-set-up', AFTER, { status: 503, body: { ok: false, fallback: true, error: 'The form isn’t sending right now.' } }, 'send']];
    for (const [label, site, api, act] of shots) {
      const { ctx, p } = await page(browser, w, `${site}/pages/merchant-services.html`, api);
      const sec = p.locator('#partner');
      await sec.scrollIntoViewIfNeeded(); await wait(300);
      if (act) {
        await p.click('[data-more-info]'); await wait(400);
        ok(await p.isVisible('#more-info'), `form ${w}: opens below the card`);
        const g = await p.evaluate(() => {
          const card = document.querySelector('#partner .card').getBoundingClientRect(), panel = document.getElementById('more-info').getBoundingClientRect();
          const btn = document.querySelector('#more-info button[type="submit"]').getBoundingClientRect(), box = document.getElementById('mi-message').getBoundingClientRect();
          return { gap: panel.top - card.bottom, btnW: btn.width, boxW: box.width, btnGap: btn.top - box.bottom, btnH: btn.height };
        });
        ok(g.gap >= 10 && g.gap <= 20, `form ${w}: ${g.gap.toFixed(1)} px between the card and the form`);
        ok(w > 600 || Math.abs(g.btnW - g.boxW) < 1, `form ${w}: Send ${g.btnW.toFixed(0)} px wide like the boxes (${g.boxW.toFixed(0)}), ${g.btnH.toFixed(0)} px tall`);
        log.push(`   form ${w}: Send sits ${g.btnGap.toFixed(1)} px under the message box`);
        if (act === 'send') {
          await p.fill('#mi-name', 'Dana'); await p.fill('#mi-email', 'dana@example.com'); await p.fill('#mi-business', 'Dana Woodcraft');
          await p.fill('#mi-message', 'I sell furniture and would like a small shop site.');
          await p.click('#more-info button[type="submit"]'); await wait(600);
          if (label === 'sent') ok(await p.isVisible('.more-info-done'), `form ${w}: thanks shows after a send`);
          else ok(await p.isVisible('[data-fallback]'), `form ${w}: the email address shows when the form can't send`);
        }
      }
      await sec.screenshot({ path: `${OUT}/form-${label}-${w}.png` });
      await ctx.close();
    }
  }
  await browser.close();
  console.log(log.join('\n'));
})();
