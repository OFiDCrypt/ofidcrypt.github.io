// Phone pictures of the admin site's System status and Trivia setup pages (side branch admin-status-trivia only; nothing here
// builds or publishes). The admin API is a stand-in with sample data (.github/shots/admin-sample.json); every outside address is refused.
// node admin-status-trivia.js <base url> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [BASE, OUT] = process.argv.slice(2);
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'admin-sample.json'), 'utf8'));
const keysSrc = fs.readFileSync(path.join(__dirname, '../../cloudflare/functions-lib/status-checks.js'), 'utf8');
const lines = []; const note = s => { lines.push(s); console.log(s); };

async function phone(browser, width = 390) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const page = await ctx.newPage();
  page.on('pageerror', e => note('FAIL page error: ' + e.message));
  const keys = await (async () => { const f = path.join(OUT, '_checks.mjs'); fs.writeFileSync(f, keysSrc); return (await import(f)).KEYS; })();
  await page.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname !== 'localhost') return r.abort();
    const send = (body, delay = 0) => new Promise(ok => setTimeout(ok, delay)).then(() => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    if (u.pathname === '/admin/api/trivia') return send(sample.trivia);
    if (u.pathname === '/admin/api/trivia/draft') return send(sample.draft, 700);
    if (u.pathname.startsWith('/admin/api/trivia/')) return send(sample.trivia);
    if (u.pathname === '/admin/api/status') return send({ ...sample.status, keys: keys.map(k => ({ ...k, set: k.env === 'CF_STATUS_TOKEN' })) }, 400);
    return r.continue();
  });
  return page;
}
const shot = (page, name, opts = {}) => page.screenshot({ path: `${OUT}/${name}.png`, ...opts }).then(() => note(`ok ${name}`));
const el = (page, sel, name) => page.locator(sel).first().screenshot({ path: `${OUT}/${name}.png` }).then(() => note(`ok ${name}`));

(async () => {
  const browser = await chromium.launch();
  // ---- Trivia setup
  let page = await phone(browser);
  await page.goto(BASE + '/admin/trivia.html', { waitUntil: 'load' }); await page.waitForTimeout(600);
  await shot(page, '01-trivia-top');
  await page.locator('.z-open').first().click(); await page.waitForTimeout(200);
  await page.locator('.admin-quiz.is-open').scrollIntoViewIfNeeded();
  await el(page, '.admin-quiz.is-open', '02-trivia-quiz-open');
  await page.locator('.admin-quiz.is-open .q-edit').first().click(); await page.waitForTimeout(200);
  await el(page, '.admin-q-edit', '03-trivia-question-edit');
  await page.locator('.admin-quiz.is-open .q-cancel').first().click();
  await page.locator('#grokOpen').click(); await page.waitForTimeout(300);
  await page.locator('#grokCats label', { hasText: 'The OFiD Crew' }).click();
  await page.selectOption('#grokType', 'mixed'); await page.fill('#grokCount', '4'); await page.fill('#grokName', 'Crew and Blinko');
  await el(page, '#grokCard', '04-trivia-grok-settings');
  await page.locator('#grokGo').click(); await page.waitForSelector('#draftAdd'); await page.waitForTimeout(200);
  await el(page, '#grokCard', '05-trivia-grok-draft');
  await page.locator('#draftAdd').click(); await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollTo(0, document.getElementById('quizzes').getBoundingClientRect().top + window.scrollY - 90));
  await page.waitForTimeout(300);
  await shot(page, '06-trivia-new-quiz-unsaved');
  note(`save bar shown: ${await page.locator('#saveBar').isVisible()}`);
  await page.locator('#saveBank').click(); await page.waitForTimeout(300);
  await shot(page, '07-trivia-save-confirm');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('#undoAll').click();
  await page.locator('#game').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.getElementById('game').closest('.admin-card').getBoundingClientRect().top + window.scrollY - 70));
  await page.waitForTimeout(300);
  await shot(page, '08-trivia-game-points');
  await page.locator('#signup').evaluate(i => i.closest('.admin-card').scrollIntoView({ block: 'center' }));
  await el(page, '#signup >> xpath=ancestor::section', '09-trivia-signup-off');
  await page.locator('#signup + .admin-switch').click(); await page.waitForTimeout(300);
  await shot(page, '10-trivia-signup-confirm');
  await page.close();

  // ---- System status
  page = await phone(browser);
  await page.goto(BASE + '/admin/status.html', { waitUntil: 'load' }); await page.waitForTimeout(1000);
  await shot(page, '11-status-top');
  await el(page, '#groups .admin-card:nth-child(3)', '12-status-cloudflare');
  await el(page, '#groups .admin-card:nth-child(2)', '13-status-railway');
  await el(page, '.admin-card-quiet', '14-status-keys');
  await page.close();

  // ---- small phone
  for (const [file, name] of [['trivia', '15-trivia-320'], ['status', '16-status-320']]) {
    page = await phone(browser, 320);
    await page.goto(`${BASE}/admin/${file}.html`, { waitUntil: 'load' }); await page.waitForTimeout(1000);
    await shot(page, name);
    note(`${name}: wider than the screen: ${await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)}`);
    await page.close();
  }
  // ---- the admin home with the two new tools
  page = await phone(browser);
  await page.goto(BASE + '/admin/index.html', { waitUntil: 'load' }); await page.waitForTimeout(500);
  await shot(page, '00-admin-home');
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n'));
})().catch(e => { note('FAIL ' + e.stack); fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n')); process.exit(1); });
