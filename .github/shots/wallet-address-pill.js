// Videos and pictures of the wallet's Get started button turning into the wallet address and back
// (liquidity/wallet/address-pill.js), next to the page before the change. Side branch wallet-address-morph only.
// Run by .github/workflows/wallet-address-pill-shots.yml:  node wallet-address-pill.js <after url> <before url> <out dir>
// No wallet is connected: the script calls the page's own module (the same one wallet.js uses) with a made-up address.
const { chromium } = require('playwright');
const [after, before, out] = process.argv.slice(2);
const ADDRESS = '7xKXtg...9vQp';   // what wallet.js shows for a connected wallet (first 6, ..., last 4); made up
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(browser, base, { video, width = 390, height = 844, reduced = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}),
  });
  const p = await ctx.newPage();
  await p.goto(base + '/wallet.html', { waitUntil: 'load' });
  await sleep(2500);
  await p.evaluate(() => { const b = document.getElementById('getStartedContainer'); window.scrollTo(0, b.getBoundingClientRect().top + scrollY - innerHeight * 0.45); });
  await sleep(600);
  return { ctx, p };
}
const connectNew = (p) => p.evaluate(async (a) => (await import('/liquidity/wallet/address-pill.js')).showWalletAddress(a), ADDRESS);
const disconnectNew = (p) => p.evaluate(async () => (await import('/liquidity/wallet/address-pill.js')).showGetStarted());
// The total above it, as wallet.js drives it: a spinner while the balance loads, then the balance; nothing once signed out
const total = (p, kind, text = '') => p.evaluate(async ([k, t]) => (await import('/liquidity/wallet/balance-total.js')).showTotal(k, t), [kind, text]);
const BALANCE = '$1,234.56';
// The page before: the address row appears under the card and Get started disappears at once
const connectOld = (p) => p.evaluate((a) => { document.getElementById('connectedStatus').classList.remove('hidden'); document.getElementById('connectedAddress').innerText = a; document.getElementById('getStartedContainer').classList.add('hidden'); }, ADDRESS);
const disconnectOld = (p) => p.evaluate(() => { document.getElementById('connectedStatus').classList.add('hidden'); document.getElementById('connectedAddress').innerText = ''; document.getElementById('getStartedContainer').classList.remove('hidden'); });

(async () => {
  const browser = await chromium.launch();
  const report = (ok, what) => console.log(`${ok ? 'ok' : 'FAIL'} ${what}`);

  // Videos: sign in, a pause, sign out, a pause, twice
  for (const [name, base, on, off] of [['after', after, connectNew, disconnectNew], ['before', before, connectOld, disconnectOld]]) {
    const { ctx, p } = await page(browser, base, { video: `${out}/raw-${name}` });
    for (let i = 0; i < 2; i++) {
      await sleep(900); await on(p); await total(p, 'loading'); await sleep(1100); await total(p, 'value', BALANCE); await sleep(1600);
      await off(p); await total(p, 'empty'); await sleep(1000);
    }
    await ctx.close();
  }

  // Ask Giddy's drawer: open and close from the lower nav's chat button, before and after (it should leave through the bottom)
  for (const [name, base] of [['askg-after', after], ['askg-before', before]]) {
    const { ctx, p } = await page(browser, base, { video: `${out}/raw-${name}` });
    await p.evaluate(() => window.scrollTo(0, 0));
    const chat = p.locator('.tabs a[data-ask-giddy]').first();
    for (let i = 0; i < 2; i++) {
      await sleep(800); await chat.click(); await sleep(1400);
      await p.locator('.askg .tabs-drawer-line').click(); await sleep(1200);
    }
    if (name === 'askg-after') {
      // Where the closed drawer rests: its top below the bottom of the screen
      const top = await p.evaluate(() => { const d = document.querySelector('.askg'); return d ? d.getBoundingClientRect().top - innerHeight : null; });
      report(top !== null && top >= 0, `Ask Giddy closed: drawer rests below the screen (${top === null ? 'no drawer' : top.toFixed(0) + 'px below'})`);
    }
    await ctx.close();
  }

  // The app's token drawer (liquidity/wallet/token-drawer.js), opened from a card the way the app does, then swiped closed
  {
    const { ctx, p } = await page(browser, after, { video: `${out}/raw-token-drawer` });
    await p.evaluate(() => document.getElementById('card-EXPB').scrollIntoView({ block: 'center' }));
    await sleep(700);
    for (const id of ['card-EXPB', 'card-GIDDY']) {
      await p.evaluate((i) => window.LiquidityTokenDrawer.open(document.getElementById(i)), id);
      await sleep(1300);
      if (id === 'card-EXPB') await p.locator('.tdrawer').screenshot({ path: `${out}/token-drawer-expb.png` });
      const t = await p.evaluate(() => ({ name: document.querySelector('.tdrawer h2').textContent, buttons: [...document.querySelectorAll('.tdrawer-actions > *')].map((b) => b.textContent.trim()) }));
      report(t.name && t.buttons.length && !t.buttons.includes('Details'), `token drawer ${t.name}: ${t.buttons.join(', ')} (no Details link)`);
      const box = await p.locator('.tdrawer .tabs-drawer-line').boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + 2); await p.mouse.down();
      for (let k = 1; k <= 8; k++) { await p.mouse.move(box.x + box.width / 2, box.y + 2 + k * 30); await sleep(16); }
      await p.mouse.up(); await sleep(900);
    }
    const top = await p.evaluate(() => document.querySelector('.tdrawer').getBoundingClientRect().top - innerHeight);
    report(top >= 0, `token drawer swiped closed rests below the screen (${top.toFixed(0)}px below)`);
    await ctx.close();
  }

  // Ask Giddy still opens and closes on the shared drawer (checked above in the video); pictures of the new one next

  // Pictures of the new one: start, mid-change, address (centre check), at 390 and 320 px
  for (const width of [390, 320]) {
    const { ctx, p } = await page(browser, after, { width });
    const box = () => p.locator('#getStartedContainer');
    const card = () => p.locator('#walletTotalCard');
    await card().screenshot({ path: `${out}/${width}-1-get-started.png` });
    connectNew(p);
    await sleep(170); await box().screenshot({ path: `${out}/${width}-2-sucked-in.png`, animations: 'allow' });
    await sleep(200); await box().screenshot({ path: `${out}/${width}-3-typing.png`, animations: 'allow' });
    await sleep(900); await card().screenshot({ path: `${out}/${width}-4-address.png` });
    // The address's middle against the button's middle
    const d = await p.evaluate(() => {
      const b = document.getElementById('getStartedBtn').getBoundingClientRect();
      const r = document.createRange(); r.selectNodeContents(document.getElementById('connectedAddress')); const t = r.getBoundingClientRect();
      return { dx: (t.left + t.width / 2) - (b.left + b.width / 2), dy: (t.top + t.height / 2) - (b.top + b.height / 2), text: document.getElementById('connectedAddress').textContent };
    });
    report(Math.abs(d.dx) < 1 && Math.abs(d.dy) < 2 && d.text === ADDRESS, `${width}px address centred (dx ${d.dx.toFixed(2)}, dy ${d.dy.toFixed(2)}) and plain text "${d.text}"`);
    disconnectNew(p);
    await sleep(170); await box().screenshot({ path: `${out}/${width}-5-switching-off.png`, animations: 'allow' });
    await sleep(700); await card().screenshot({ path: `${out}/${width}-6-get-started-again.png` });
    const back = await p.evaluate(() => document.getElementById('getStartedContainer').dataset.state + '|' + document.getElementById('connectedAddress').textContent);
    report(back === 'start|', `${width}px back to Get started (${back})`);
    await ctx.close();
  }

  // The total: flag left and code right in each state, the balance between them at its old size
  for (const width of [390, 320]) {
    const { ctx, p } = await page(browser, after, { width });
    const row = () => p.locator('#totalAmount');
    // Nothing under the total moves between states: the split's top, measured in each state once the change has settled
    const splitTop = () => p.evaluate(() => document.querySelector('.split').getBoundingClientRect().top + scrollY);
    const tops = { empty: await splitTop() };
    // And frame by frame while the changes run (not just once settled): the split, the currency tiles and the address pill
    await p.evaluate(() => { const els = ['.split', '.cur-row', '#getStartedContainer'].map((q) => document.querySelector(q)).filter(Boolean);
      window.__still = { min: els.map(() => Infinity), max: els.map(() => -Infinity), on: true };
      const tick = () => { if (!window.__still.on) return; els.forEach((el, i) => { const y = el.getBoundingClientRect().top + scrollY; window.__still.min[i] = Math.min(window.__still.min[i], y); window.__still.max[i] = Math.max(window.__still.max[i], y); }); requestAnimationFrame(tick); };
      requestAnimationFrame(tick); });
    for (const [k, t] of [['loading', ''], ['value', '$1,234.56'], ['very large', '$123,456,789.12'], ['note', 'Balance could not load']]) {
      await total(p, k === 'very large' ? 'value' : k, t); await sleep(700); tops[k] = await splitTop();
    }
    await connectNew(p); await sleep(900); await disconnectNew(p); await sleep(900);
    await total(p, 'empty'); await sleep(700); tops['empty again'] = await splitTop();
    const spread = Math.max(...Object.values(tops)) - Math.min(...Object.values(tops));
    report(spread < 0.5, `${width}px the split under the total stays put in every state (moves ${spread.toFixed(2)}px)`);
    const still = await p.evaluate(() => { window.__still.on = false; return Math.max(...window.__still.max.map((m, i) => m - window.__still.min[i])); });
    report(still < 0.5, `${width}px nothing under the total moves during the animations, frame by frame (moves ${still.toFixed(2)}px)`);
    await row().screenshot({ path: `${out}/${width}-total-1-empty.png` });
    await total(p, 'loading'); await sleep(700); await row().screenshot({ path: `${out}/${width}-total-2-loading.png` });
    await total(p, 'value', BALANCE); await sleep(800); await row().screenshot({ path: `${out}/${width}-total-3-balance.png` });
    const m = await p.evaluate(() => {
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const f = r('totalFlag'), v = r('totalValue'), c = r('totalCurrency'), card = document.getElementById('walletTotalCard').getBoundingClientRect();
      return { order: f.right <= v.left + 1 && v.right <= c.left + 1, fits: c.right <= card.right, size: getComputedStyle(document.getElementById('totalValue')).fontSize };
    });
    report(m.order && m.fits, `${width}px total: flag, balance, code in order and inside the card (balance ${m.size})`);
    for (const amount of ['$12,345.67', '$1,234,567.89', '$123,456,789.12']) {
      await total(p, 'value', amount); await sleep(300);
      const big = await p.evaluate(() => { const r = (id) => document.getElementById(id).getBoundingClientRect(); const c = r('totalCurrency'), f = r('totalFlag'), v = r('totalValue'), card = r('walletTotalCard'); const row = r('totalAmount'), ve = document.getElementById('totalValue'), range = document.createRange(); range.selectNodeContents(ve); const t = range.getBoundingClientRect(); return { fits: c.right <= row.right + 0.5 && f.left >= row.left - 0.5 && t.right <= c.left + 0.5 && t.left >= f.right - 0.5 && range.getClientRects().length === 1 && Math.abs(f.top + f.height / 2 - (c.top + c.height / 2)) < 12, size: getComputedStyle(document.getElementById('totalAmount')).fontSize }; });
      report(big.fits, `${width}px ${amount} fits on one line (text ${big.size})`);
      if (amount.length > 12) await row().screenshot({ path: `${out}/${width}-total-very-large.png` });
    }
    await total(p, 'value', BALANCE); await sleep(300);
    await p.locator('.split').screenshot({ path: `${out}/${width}-split-coins.png` });
    await p.evaluate(async () => (await import('/liquidity/wallet/balance-total.js')).showSplit({ EXPB: '$1,234.56', GIDDY: '$87.20', SOL: '$12.00', USDC: '$5.00' }));
    await p.locator('.split').screenshot({ path: `${out}/${width}-split-coins-long.png` });
    const clash = await p.evaluate(() => [...document.querySelectorAll('.split-col p')].some((row) => { const n = row.querySelector('span').getBoundingClientRect(), b = row.querySelector('b').getBoundingClientRect(); return Math.abs(n.top - b.top) < 4 && n.right > b.left - 4; }));
    report(!clash, `${width}px split: no amount runs into its name`);
    const label = await p.evaluate(() => document.querySelector('.split-col h3').innerText);
    report(label === 'GIDDY MONEY', `${width}px split label reads ${label}`);
    await total(p, 'empty'); await sleep(800); await row().screenshot({ path: `${out}/${width}-total-4-empty-again.png` });
    await ctx.close();
  }

  // Less motion: the change is instant
  {
    const { ctx, p } = await page(browser, after, { reduced: true });
    await connectNew(p);
    const s = await p.evaluate(() => document.getElementById('getStartedContainer').dataset.state + '|' + document.getElementById('connectedAddress').textContent);
    report(s === `address|${ADDRESS}`, `reduced motion: address shown at once (${s})`);
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.log('FAIL ' + e.message); process.exit(1); });
