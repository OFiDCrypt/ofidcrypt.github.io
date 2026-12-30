// Pictures and checks of the giddys.ca home's Say hello form (closed, open, sent) and the Merchant Services form after its
// styles moved to liquidity/contact/more-info.css (Madden, Dec 30), at 320 and 412 px, dark. Branch-only; never merged.
//   node giddys-contact-form.js <out folder> <before site> <after site>
'use strict';
const { chromium } = require('playwright');
const [OUT, BEFORE, AFTER] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);

async function open(browser, w, url) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`pageerror ${url} ${w} ${e.message}`));
  await p.route('**/api/more-info', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.goto(url, { waitUntil: 'load' }); await wait(1200);
  await p.addStyleTag({ content: '.reveal { opacity: 1 !important; transform: none !important; transition: none !important; } header.header { position: static !important; }' });
  return { ctx, p };
}

async function form(p, w, label, sel, btn, panel, fill) {
  const sec = p.locator(sel);
  await sec.scrollIntoViewIfNeeded(); await wait(300);
  await sec.screenshot({ path: `${OUT}/${label}-closed-${w}.png` });
  await p.click(btn); await wait(400);
  ok(await p.isVisible(panel), `${label} ${w}: form opens below the card`);
  const g = await p.evaluate(([panelSel]) => {
    const panel = document.querySelector(panelSel), card = panel.previousElementSibling;
    const send = panel.querySelector('button[type="submit"]').getBoundingClientRect(), box = panel.querySelector('textarea').getBoundingClientRect();
    const lab = getComputedStyle(panel.querySelector('label'));
    return { gap: panel.getBoundingClientRect().top - card.getBoundingClientRect().bottom, sendW: send.width, boxW: box.width, labelCaps: lab.textTransform, fits: document.scrollingElement.scrollWidth <= innerWidth + 1 };
  }, [panel]);
  ok(g.gap >= 10 && g.gap <= 20, `${label} ${w}: ${g.gap.toFixed(1)} px between card and form`);
  ok(Math.abs(g.sendW - g.boxW) < 1, `${label} ${w}: Send as wide as the boxes (${g.sendW.toFixed(0)})`);
  ok(g.labelCaps === 'uppercase', `${label} ${w}: label styles load (shared CSS)`);
  ok(g.fits, `${label} ${w}: nothing wider than the screen`);
  await sec.screenshot({ path: `${OUT}/${label}-open-${w}.png` });
  if (fill) {
    await fill(p);
    await wait(3200);   // the server refuses a send in the first 3 s (the stub doesn't, but keep it real)
    await p.click(`${panel} button[type="submit"]`); await wait(600);
    ok(await p.isVisible(`${panel} .more-info-done`), `${label} ${w}: thanks shows after a send`);
    await sec.screenshot({ path: `${OUT}/${label}-sent-${w}.png` });
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    // Before: the Giddy's home's last block (Explore Giddy's) with the footer under it
    { const { ctx, p } = await open(browser, w, `${BEFORE}/giddys/index.html`);
      const last = p.locator('main > section').last(); await last.scrollIntoViewIfNeeded(); await wait(300);
      await last.screenshot({ path: `${OUT}/giddys-before-last-block-${w}.png` }); await ctx.close(); }
    { const { ctx, p } = await open(browser, w, `${AFTER}/giddys/index.html`);
      await form(p, w, 'giddys', '#contact', '[data-more-info]', '#giddys-note', async (pg) => {
        await pg.fill('#gn-name', 'Sam'); await pg.fill('#gn-email', 'sam@example.com'); await pg.fill('#gn-message', 'Do the Giddy Tales books come in French?');
      });
      ok(!(await p.content()).toLowerCase().includes('gmail.com'), `giddys ${w}: no Gmail address on the page`);
      await ctx.close(); }
    { const { ctx, p } = await open(browser, w, `${AFTER}/pages/merchant-services.html`);
      await form(p, w, 'merchant', '#partner', '[data-more-info]', '#more-info', null); await ctx.close(); }
    for (const [label, site] of [['before', BEFORE], ['after', AFTER]]) {
      const { ctx, p } = await open(browser, w, `${site}/pages/merchant-services.html`);
      await p.click('[data-more-info]'); await wait(400);
      await p.locator('#partner').screenshot({ path: `${OUT}/merchant-open-${label}-${w}.png` }); await ctx.close();
    }
  }
  await browser.close();
  console.log(log.join('\n'));
})();
