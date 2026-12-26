// Phone stills and a recording of the gifted card reveal (side branch gift-reveal-pictures only; nothing here builds or publishes).
// node gift-reveal.js <base url> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const [BASE, OUT] = process.argv.slice(2);
const lines = []; const note = s => { lines.push(s); console.log(s); };
const URL_ = BASE + '/.github/shots/gift-reveal.html';

async function phone(browser, { width = 390, height = 844, video = false, reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark',
    reducedMotion: reduced ? 'reduce' : 'no-preference', ...(video ? { recordVideo: { dir: OUT, size: { width, height } } } : {}) });
  const page = await ctx.newPage();
  page.on('pageerror', e => note('FAIL page error: ' + e.message));
  await page.route('**/*', r => (new URL(r.request().url()).hostname === 'localhost' ? r.continue() : r.abort()));
  await page.goto(URL_, { waitUntil: 'load' });
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).then(() => note(`ok ${name}`));

(async () => {
  const browser = await chromium.launch();
  // ---- stills: the timeline frozen at each beat (Golden Giddy, an Original: gold build-up)
  let { ctx, page } = await phone(browser);
  await page.evaluate(() => { window.freeze(); window.play('golden-giddy'); }); await page.waitForTimeout(400);
  const beats = [[150, '01-dark'], [700, '02-left-spotlight'], [1350, '03-right-spotlight'], [1800, '04-pan-down'], [2500, '05-shaded-card'], [2950, '06-glow-and-beams'], [3380, '07-turn'], [3700, '08-face'],
    [3920, '09-pan-logo'], [4440, '10-pan-strip-left-pad'], [4720, '11-pan-strip-right-pad'], [5080, '12-pan-picture'], [5470, '13-zoom-out-refocus'], [5900, '14-tiles']];
  for (const [t, name] of beats) { await page.evaluate(ms => window.at(ms), t); await page.waitForTimeout(120); await shot(page, name); }
  await page.close(); await ctx.close();
  // the end, played in real time
  ({ ctx, page } = await phone(browser));
  await page.evaluate(() => window.play('golden-giddy')); await page.waitForTimeout(7300);
  await shot(page, '15-end-card-and-message');
  await page.waitForTimeout(450);
  await shot(page, '15b-end-peel-hint');
  await page.close(); await ctx.close();
  // a tap skips to the end
  ({ ctx, page } = await phone(browser));
  await page.evaluate(() => window.play('laine', { isNew: false })); await page.waitForTimeout(1200);
  await page.mouse.click(200, 300); await page.waitForTimeout(900);
  await shot(page, '16-tap-to-skip-already-owned');
  await page.getByRole('button', { name: 'COLLECT' }).click(); await page.waitForTimeout(400);
  note(`COLLECT answered: ${await page.evaluate(() => window.result)}`);
  await page.close(); await ctx.close();
  // small phone and reduced motion
  ({ ctx, page } = await phone(browser, { width: 320, height: 640 }));
  await page.evaluate(() => window.play('hero-giddy')); await page.waitForTimeout(7200);
  await shot(page, '17-end-320');
  note(`320 wider than the screen: ${await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)}`);
  await page.close(); await ctx.close();
  ({ ctx, page } = await phone(browser, { reduced: true }));
  await page.evaluate(() => window.play('golden-giddy')); await page.waitForTimeout(450);
  await shot(page, '18-reduced-motion-fading');
  await page.waitForTimeout(1600);
  await shot(page, '19-reduced-motion-end');
  await page.close(); await ctx.close();
  // ---- the recording, in real time
  ({ ctx, page } = await phone(browser, { video: true }));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.play('golden-giddy')); await page.waitForTimeout(8500);
  const v = page.video(); await page.close(); await ctx.close();
  if (v) { fs.renameSync(await v.path(), `${OUT}/gift-reveal.webm`); note('ok gift-reveal.webm'); }
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n'));
})().catch(e => { note('FAIL ' + e.stack); fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n')); process.exit(1); });
