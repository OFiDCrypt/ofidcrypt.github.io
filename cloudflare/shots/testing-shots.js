// Pictures of the admin Testing page (admin.giddys.ca/testing, Dec 29) at phone widths, with the admin API answered by sample data
// (Playwright routes; nothing reaches the engine). Run by .github/workflows/testing-panel-shots.yml on the side branch only.
//   node cloudflare/shots/testing-shots.js http://localhost:8138 /tmp/shots
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);

const VIEW = {
  mode: { awards: 'devnet', demo: true, live: false, nftCards: ['web'] },
  owner: 'p_VToHnPIFJVkyjvK6',
  testers: [
    { playerId: 'p_VToHnPIFJVkyjvK6', owner: true, panel: true, railway: false, enabled: true, name: 'Tokin', known: true, awardWallet: 'H5BFAKgk8yd8UsoQkTVGs6QNcHKmL8wfqvnbXYaLFXqc', holding: 2 },
    { playerId: 'p_rGNELskF9Q1gH5dO', owner: false, panel: true, railway: false, enabled: true, name: 'Discocar', known: true, awardWallet: null, holding: 3 },
    { playerId: 'p_a9y39leZilwdI300', owner: false, panel: true, railway: false, enabled: true, name: 'Tiffany', known: true, awardWallet: null, holding: 0 },
  ],
  railwayList: { entries: [], resolved: [] },
  drops: { on: true, oneIn: 3, holdMax: 3, network: 'devnet', live: true },
  faucet: { drip: [
    { id: 'giddy', symbol: 'tGIDDY', name: 'GIDDY Dollar (Test)', amount: 25, default: 25, max: 250 },
    { id: 'cadg', symbol: 'tCADG', name: 'GIDDY Gold (Test)', amount: 25, default: 25, max: 250 },
    { id: 'expb', symbol: 'tEXPB', name: 'eXPB (Test)', amount: 800000, default: 800000, max: 8000000 },
  ] },
  series: [
    { id: 'heroes', name: 'Launch heroes', app: 'blinko', cards: 5, found: 212, state: 'live' },
    { id: 'challengers', name: 'Challengers', app: 'blinko', cards: 3, found: 64, state: 'live' },
    { id: 'emotes-s1', name: 'Series 1 emotes', app: 'blinko', cards: 100, found: 0, state: 'preview' },
    { id: 'emotes-s2', name: 'Series 2 emotes', app: 'blinko', cards: null, found: 0, state: 'hidden' },
    { id: 'bonus', name: 'Bonus cards', app: 'blinko', cards: null, found: 0, state: 'hidden' },
    { id: 'nft-test', name: 'NFT test (Originals)', app: 'blinko', cards: 1, found: 4, state: 'live' },
  ],
  features: [
    { id: 'plinko-bonus', name: 'Plinko bonus round', app: 'blinko', state: 'everyone', links: [{ label: 'Test board', url: 'https://blinko.giddys.ca/plinko/' }, { label: 'Bonus after the next game', url: 'https://blinko.giddys.ca/?plinko=1' }] },
    { id: 'builder', name: 'World builder', app: 'blinko', state: 'testers', links: [{ label: 'Open the builder', url: 'https://blinko.giddys.ca/builder/' }] },
  ],
  nft: [{ id: 'golden-giddy', name: 'Golden Giddy', collection: 'originals', mint: 'J8yoqYQsa4F64gVU3htcU1LAT5Ca9d1VqYYPfgiiDpPh', real: true, awardOneIn: 100, testCopies: 10, class: 'real' }],
  audit: [
    { at: '2026-12-29T04:43:00Z', who: 'admin', action: 'tester', detail: { playerId: 'p_VToHnPIFJVkyjvK6', after: { enabled: true } } },
    { at: '2026-12-29T05:30:00Z', who: 'admin', action: 'testing-owner', detail: { after: 'p_VToHnPIFJVkyjvK6' } },
    { at: '2026-12-29T21:00:00Z', who: 'engine', action: 'testing-railway-import', detail: { copied: ['p_a9y39leZilwdI300'], skipped: ['p_k3Y24BSlslyW2iaM'] } },
  ],
};
const HISTORY = {
  playerId: 'p_VToHnPIFJVkyjvK6', exists: true, name: 'Tokin', owner: true,
  ways: [
    { kind: 'account', app: 'blinko', client: 'web', device: null, place: 'blinko.giddys.ca', lastUsedAt: '2026-12-29T02:35:00Z', linkedAt: '2026-12-24T21:56:00Z' },
    { kind: 'player-key', app: 'blinko', client: 'android', device: 'Galaxy S25', place: null, lastUsedAt: '2026-12-29T00:53:00Z', linkedAt: '2026-12-25T01:30:00Z' },
    { kind: 'player-key', app: 'trip-sheet', client: 'web', device: 'iPhone 16', place: 'app.trip-sheet.com', lastUsedAt: '2026-12-28T18:28:00Z', linkedAt: '2026-12-28T18:22:48Z' },
  ],
  merges: [{ id: 'mg_x', kept: 'p_VToHnPIFJVkyjvK6', removed: 'p_k3Y24BSlslyW2iaM', via: 'link-token', at: '2026-12-28T18:26:07Z' }],
};

(async () => {
  const browser = await chromium.launch();
  for (const width of [320, 412]) {
    const ctx = await browser.newContext({ viewport: { width, height: 860 }, deviceScaleFactor: 2, colorScheme: 'dark' });
    const page = await ctx.newPage();
    await page.route('**/admin/api/testing/history/**', r => r.fulfill({ json: HISTORY }));
    await page.route('**/admin/api/testing', r => r.fulfill({ json: VIEW }));
    await page.route('**/admin/api/shop-settings/testers', r => r.fulfill({ json: { testers: [{ name: 'Madden', wallet: 'H7Y27MGoWa3MBUyvgcv1KNVbLPv1b5NEpiHZdnhwAo6C', active: true }] } }));
    await page.goto(`${base}/admin/testing.html#testers`); await page.waitForSelector('.admin-tester'); await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${out}/${width}-1-testers.png`, fullPage: true }); console.log('ok testers', width);
    await page.click('.admin-tester .t-history'); await page.waitForSelector('.admin-ways li');
    await page.locator('.admin-tester').first().screenshot({ path: `${out}/${width}-2-devices-and-joins.png` }); console.log('ok history', width);
    for (const [i, tab] of [[3, 'drops'], [4, 'tokens'], [5, 'cards']]) {
      await page.click(`[data-tab="${tab}"]`);
      await page.screenshot({ path: `${out}/${width}-${i}-${tab}.png`, fullPage: true }); console.log('ok', tab, width);
    }
    await page.goto(`${base}/admin/index.html`); await page.waitForSelector('.admin-modepill');
    await page.screenshot({ path: `${out}/${width}-6-admin-home.png`, fullPage: true }); console.log('ok home', width);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
