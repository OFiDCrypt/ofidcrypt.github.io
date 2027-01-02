// Pictures and checks for the web forms that replace links opening the mail app (Madden, Jan 1), at 320 and 412 px,
// dark. Branch web-forms-shots only; never merged. /api/more-info is stubbed: nothing is mailed.
//   node web-forms.js <out folder> <before site> <after site>
'use strict';
const { chromium } = require('playwright');
const [OUT, BEFORE, AFTER] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);

async function open(browser, w, url) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log.push(`FAIL pageerror ${url} ${w} ${e.message}`));
  await p.route('**/api/more-info', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
  await p.goto(url, { waitUntil: 'load' }); await wait(1200);
  await p.addStyleTag({ content: '.reveal { opacity: 1 !important; transform: none !important; transition: none !important; } header.header { position: static !important; }' });
  return { ctx, p };
}
const shot = async (p, sel, file) => { const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await wait(300); await l.screenshot({ path: `${OUT}/${file}` }); };
const fits = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) {
    // Contact page (new): always open, topic preset from the address
    { const { ctx, p } = await open(browser, w, `${AFTER}/pages/contact.html?topic=listing`);
      await shot(p, '#contact', `contact-${w}.png`);
      const g = await p.evaluate(() => {
        const f = document.querySelector('#contact-form'), r = (s) => f.querySelector(s).getBoundingClientRect();
        return { topic: f.querySelector('select').value, selH: r('select').height, inH: r('#cf-name').height, sendW: r('button[type=submit]').width, boxW: r('textarea').width };
      });
      ok(g.topic === 'listing', `contact ${w}: ?topic=listing presets the list`);
      ok(Math.abs(g.selH - g.inH) < 2, `contact ${w}: the list is as tall as the boxes (${g.selH.toFixed(0)} / ${g.inH.toFixed(0)})`);
      ok(Math.abs(g.sendW - g.boxW) < 1, `contact ${w}: Send as wide as the boxes`);
      ok(await fits(p), `contact ${w}: nothing wider than the screen`);
      await p.fill('#cf-name', 'Sam'); await p.fill('#cf-email', 'sam@example.com'); await p.fill('#cf-message', 'I run a bakery and would like to be listed.');
      await wait(3200); await p.click('#contact-form button[type=submit]'); await wait(600);
      ok(await p.isVisible('#contact-form .more-info-done'), `contact ${w}: thanks shows after a send (no button needed to open it)`);
      await shot(p, '#contact', `contact-sent-${w}.png`);
      await ctx.close(); }
    // Blinko: Ask to join the test
    for (const [label, site] of [['before', BEFORE], ['after', AFTER]]) {
      const { ctx, p } = await open(browser, w, `${site}/blinko.html`);
      await shot(p, '#get article.card.phone', `blinko-${label}-${w}.png`);
      if (label === 'after') {
        await p.click('[aria-controls="blinko-test"]'); await wait(400);
        ok(await p.isVisible('#blinko-test'), `blinko ${w}: form opens in the Android card`);
        const g = await p.evaluate(() => {
          const f = document.querySelector('#blinko-test'), r = (s) => f.querySelector(s).getBoundingClientRect();
          const acts = [...document.querySelectorAll('#get article.card.phone .actions .btn')].map((b) => b.getBoundingClientRect());
          return { sendW: r('button[type=submit]').width, boxW: r('textarea').width, labelCaps: getComputedStyle(f.querySelector('label')).textTransform,
            gap: f.getBoundingClientRect().top - document.querySelector('#get article.card.phone .actions').getBoundingClientRect().bottom,
            actH: acts.map((a) => Math.round(a.height)) };
        });
        ok(Math.abs(g.sendW - g.boxW) < 1, `blinko ${w}: Send as wide as the boxes`);
        ok(g.labelCaps === 'uppercase', `blinko ${w}: form styles load`);
        ok(g.gap >= 8 && g.gap <= 24, `blinko ${w}: ${g.gap.toFixed(1)} px between the buttons and the form`);
        ok(g.actH[0] === g.actH[1], `blinko ${w}: Ask to join and Get it on Google Play are the same height (${g.actH.join(' / ')})`);
        ok(await fits(p), `blinko ${w}: nothing wider than the screen`);
        await shot(p, '#get article.card.phone', `blinko-open-${w}.png`);
        await p.fill('#bt-name', 'Sam'); await p.fill('#bt-email', 'sam@gmail.example');
        await wait(3200); await p.click('#blinko-test button[type=submit]'); await wait(600);
        ok(await p.isVisible('#blinko-test .more-info-done'), `blinko ${w}: thanks shows after a send`);
        await shot(p, '#get article.card.phone', `blinko-sent-${w}.png`);
      }
      await ctx.close();
    }
    // Footer Questions line, Partners contact card, Patrons stores
    for (const [label, site] of [['before', BEFORE], ['after', AFTER]]) {
      let { ctx, p } = await open(browser, w, `${site}/pages/about.html`);
      await shot(p, '.site-footer .sf-bottom', `footer-${label}-${w}.png`); await shot(p, '#contact', `about-${label}-${w}.png`); await ctx.close();
      ({ ctx, p } = await open(browser, w, `${site}/kincommunity.html`));
      await shot(p, '#contact', `partners-${label}-${w}.png`); if (label === 'after') ok(await fits(p), `partners ${w}: nothing wider than the screen`); await ctx.close();
      ({ ctx, p } = await open(browser, w, `${site}/promote/client-directory.html`));
      await shot(p, 'section:has-text("Get listed")', `patrons-${label}-${w}.png`); await ctx.close();
    }
  }
  await browser.close();
  console.log(log.join('\n'));
})();
