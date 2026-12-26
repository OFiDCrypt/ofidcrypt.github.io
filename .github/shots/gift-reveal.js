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
  // ---- stills: each beat rendered on the virtual clock (Golden Giddy, an Original: gold build-up)
  let { ctx, page } = await phone(browser);
  await page.evaluate(() => { window.useClock(); window.play('golden-giddy'); window.render(0); }); await page.waitForTimeout(800);   // pictures load
  const beats = [[150, '01-dark'], [700, '02-left-spotlight'], [1350, '03-right-spotlight'], [1800, '04-pan-down'], [2500, '05-shaded-card'], [2950, '06-glow-and-beams'], [3380, '07-turn'], [3700, '08-face'],
    [4250, '09-pan-logo'], [4830, '09b-bloom-between-close-ups'], [5050, '10-pan-strip-left-pad'], [5390, '10b-glide-between-pads'], [5750, '11-pan-strip-right-pad'], [6500, '12-pan-picture'],
    [7250, '13-zoom-out-refocus'], [7600, '14-tiles'], [8600, '15-end-card-and-message'], [9150, '15b-end-peel-hint-lifted'], [9420, '15c-end-peel-hint-springs-back']];
  for (const [t, name] of beats) { await page.evaluate(ms => window.render(ms), t); await shot(page, name); }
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
  await page.evaluate(() => window.play('hero-giddy')); await page.waitForTimeout(9200);
  await shot(page, '17-end-320');
  note(`320 wider than the screen: ${await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)}`);
  await page.close(); await ctx.close();
  ({ ctx, page } = await phone(browser, { reduced: true }));
  await page.evaluate(() => window.play('golden-giddy')); await page.waitForTimeout(450);
  await shot(page, '18-reduced-motion-fading');
  await page.waitForTimeout(1600);
  await shot(page, '19-reduced-motion-end');
  await page.close(); await ctx.close();
  // ---- the recording, frame by frame: 60 frames a second on the virtual clock, at the phone's full sharpness (780 x 1688)
  ({ ctx, page } = await phone(browser));
  const FPS = 60, LAST = 11200;   // to the end of the second peel lift
  await page.evaluate(s => { window.useClock(); window.useAudio(s); window.play('golden-giddy'); window.render(0); }, LAST / 1000 + 0.2);
  await page.waitForTimeout(1500);   // pictures load, the voice clip decodes
  fs.mkdirSync(`${OUT}/frames`, { recursive: true });
  let n = 0;
  for (let t = 0; t <= LAST; t += 1000 / FPS, n++) {
    await page.evaluate(ms => window.render(ms), t);
    await page.screenshot({ path: `${OUT}/frames/f${String(n).padStart(4, '0')}.png` });
  }
  note(`ok ${n} frames at ${FPS} fps`);
  fs.writeFileSync(`${OUT}/frames/audio.wav`, Buffer.from(await page.evaluate(() => window.renderAudio()), 'base64'));
  fs.writeFileSync(`${OUT}/frames/effects-only.wav`, Buffer.from(await page.evaluate(s => window.renderEffectsOnly(s, 'golden-giddy'), LAST / 1000 + 0.2), 'base64'));
  note('ok sound: game sounds with the voice, and the game sounds alone');
  await page.close(); await ctx.close();
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n'));
})().catch(e => { note('FAIL ' + e.stack); fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n')); process.exit(1); });
