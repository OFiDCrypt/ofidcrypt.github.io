// Phone pictures of the card gift feature and the admin pages it touches (side branch card-gifts-pictures only; nothing here builds or
// publishes). The admin API is a stand-in with sample data (.github/shots/admin-sample.json); every outside address is refused but the
// card pictures on giddys.ca/media, which the engine's catalog now points to (Dec 25 broken-picture fix).
// node card-gifts.js <base url> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const [BASE, OUT] = process.argv.slice(2);
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'admin-sample.json'), 'utf8'));
const lines = []; const note = s => { lines.push(s); console.log(s); };
const control = {
  switches: { nftCards: ['web', 'android'], nftCardsFrom: 'railway', testOneIn: 3, testOneInFrom: 'default' },
  railwayOnly: { awards: 'devnet', vault: 'DELAt1111111111111111111111111111111ZFQ', copies: 10 },
  testers: [{ playerId: sample.players.players[2].id, name: 'Tokin', enabled: true, source: 'railway', known: true, awardWallet: 'A1b2C3d4E5f6G7h8J9k1L2m3N4p5Q6r7S8t9U1v2W3x4', holding: 2 },
    { playerId: sample.players.players[1].id, name: 'Tiffany', enabled: true, source: 'railway', known: true, awardWallet: 'B9c8D7e6F5g4H3j2K1m9N8p7Q6r5S4t3U2v1W9x8Y7z6', holding: 1 }],
  audit: [],
};

async function phone(browser, width = 390, height = 844) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await ctx.newPage();
  page.on('pageerror', e => note('FAIL page error: ' + e.message));
  await page.route('**/*', async r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'giddys.ca' && u.pathname.startsWith('/media/giddys/collectibles/')) return r.continue();   // the card pictures, from where the engine now points
    if (u.hostname !== 'localhost') return r.abort();
    const send = (body, delay = 0) => new Promise(ok => setTimeout(ok, delay)).then(() => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }));
    if (u.pathname === '/admin/api/players') {
      const f = (u.searchParams.get('find') || '').toLowerCase();
      const list = sample.players.players.filter(p => !f || p.name.toLowerCase().includes(f) || p.id.toLowerCase().endsWith(f));
      return send({ ...sample.players, players: list, total: list.length, find: f }, 120);
    }
    if (u.pathname.startsWith('/admin/api/gifts')) return send(sample.gifts);
    if (u.pathname.startsWith('/admin/api/control')) return send(control);
    if (u.pathname === '/admin/api/status') return send({ ...sample.status, keys: [] }, 200);
    return r.continue();
  });
  return page;
}
const shot = (page, name, opts = {}) => page.screenshot({ path: `${OUT}/${name}.png`, ...opts }).then(() => note(`ok ${name}`));
const el = (page, sel, name) => page.locator(sel).first().screenshot({ path: `${OUT}/${name}.png` }).then(() => note(`ok ${name}`));
const wide = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

(async () => {
  const browser = await chromium.launch();
  // ---- Blinko: the gift window the player sees, then what COLLECT shows
  let page = await phone(browser);
  await page.goto(BASE + '/.github/shots/gift-window.html', { waitUntil: 'load' });
  const golden = { id: 'g1', card: 'golden-giddy', name: 'Golden Giddy', award: true, message: sample.giftMessage };
  await page.evaluate(g => window.openGift(g, { card: 'golden-giddy', name: 'Golden Giddy', award: 'a1', edition: 3, of: 10 }), golden);
  await page.waitForTimeout(900);
  await shot(page, '01-blinko-gift-golden-giddy');
  await page.getByRole('button', { name: 'COLLECT' }).click(); await page.waitForTimeout(900);
  await shot(page, '02-blinko-after-collect-test-copy');
  await page.close();
  page = await phone(browser, 320, 640);
  await page.goto(BASE + '/.github/shots/gift-window.html', { waitUntil: 'load' });
  await page.evaluate(() => window.openGift({ id: 'g2', card: 'hero-giddy', name: 'Giddy', message: 'Sorry about the lost round yesterday. Here is a Giddy card for your collection. Merry Christmas!' }));
  await page.waitForTimeout(900);
  await shot(page, '03-blinko-gift-hero-320');
  await page.getByRole('button', { name: 'COLLECT' }).click(); await page.waitForTimeout(900);
  await shot(page, '04-blinko-after-collect-320');
  await page.close();

  // ---- Admin: Card gifts, with the shared player picker
  page = await phone(browser);
  await page.goto(BASE + '/admin/gifts.html', { waitUntil: 'load' }); await page.waitForTimeout(600);
  await shot(page, '05-gifts-top');
  await page.locator('#find').pressSequentially('disc', { delay: 40 }); await page.waitForTimeout(700);
  await shot(page, '06-gifts-picker-disc');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.locator('.admin-gift-card[data-id="golden-giddy"]').click();
  await page.fill('#message', sample.giftMessage); await page.locator('#message').dispatchEvent('input'); await page.waitForTimeout(200);
  await page.locator('#cards').scrollIntoViewIfNeeded();
  await el(page, '#giftForm', '07-gifts-form-filled');
  await el(page, '.admin-gift-phone', '08-gifts-preview');
  await page.locator('#send').click(); await page.waitForTimeout(300);
  await shot(page, '09-gifts-confirm');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.locator('#gifts').scrollIntoViewIfNeeded();
  await el(page, '#gifts', '10-gifts-list');
  note(`gifts page wider than the screen: ${await wide(page)}`);
  await page.close();

  // ---- Admin: Players
  for (const [w, name] of [[390, '11-players'], [320, '12-players-320']]) {
    page = await phone(browser, w);
    await page.goto(BASE + '/admin/players.html', { waitUntil: 'load' }); await page.waitForTimeout(600);
    await shot(page, name);
    note(`${name} page wider than the screen: ${await wide(page)}`);
    await page.close();
  }
  page = await phone(browser, 1100, 800);
  await page.goto(BASE + '/admin/players.html', { waitUntil: 'load' }); await page.waitForTimeout(600);
  await page.locator('.admin-copy').first().click(); await page.waitForTimeout(150);
  note(`copied: ${await page.evaluate(() => navigator.clipboard.readText().catch(e => 'no clipboard: ' + e.message))}`);
  await shot(page, '13-players-wide-copied');
  await page.fill('#find', 'disc'); await page.waitForTimeout(700);
  await shot(page, '14-players-search-disc');
  await page.close();

  // ---- Admin: Control panel's tester box uses the picker
  page = await phone(browser);
  await page.goto(BASE + '/admin/control.html', { waitUntil: 'load' }); await page.waitForTimeout(600);
  await page.locator('#newId').scrollIntoViewIfNeeded();
  await page.locator('#newId').pressSequentially('disc', { delay: 40 }); await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollBy(0, 200)); await page.waitForTimeout(200);
  await shot(page, '15-control-tester-picker');
  await page.close();

  // ---- Admin: System status, Websites folded, room under the pills, button-shaped pills
  page = await phone(browser);
  await page.goto(BASE + '/admin/status.html', { waitUntil: 'load' }); await page.waitForTimeout(900);
  await shot(page, '16-status-websites-folded');
  await page.locator('details[data-group="sites"] > summary').click(); await page.waitForTimeout(300);
  await shot(page, '17-status-websites-open');
  await page.close();

  page = await phone(browser);
  await page.goto(BASE + '/admin/index.html', { waitUntil: 'load' }); await page.waitForTimeout(400);
  await shot(page, '00-admin-home', { fullPage: true });
  await browser.close();
  fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n'));
})().catch(e => { note('FAIL ' + e.stack); fs.writeFileSync(`${OUT}/result.txt`, lines.join('\n')); process.exit(1); });
