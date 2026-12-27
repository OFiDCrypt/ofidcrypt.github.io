// Pictures and checks of the app's header tools (Madden, Dec 27: "have the wallet and check out in the upper right of each tab.
// Wallet first, then Cart as it is. The shop keeps its lower right floating one"). Every tab at 360 and 412 px, dark, with two
// things in the cart; then Cart from the Points tab (opens the shop with its cart open) and Wallet from the Blinko tab.
// Apple's copy (no wallet there): Cart alone. Run by a branch-only workflow (shop-header-tools-shots.yml, left out at merge):
//   node header-tools.js <android app base url> <ios app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, IOS, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };
const CART = JSON.stringify([{ id: 1, q: 2 }, { id: 2, q: 1 }]);   // three things in the cart

(async () => {
  const browser = await chromium.launch();
  const page = async (w, platform = 'android', acct = null) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => '${platform}', Plugins: {} };`);
    await ctx.addInitScript((c) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('lq-cart-giddys', c); sessionStorage.setItem('seeded', '1'); } }, CART);
    if (acct) await ctx.addInitScript((a) => localStorage.setItem('lq:account-chip', JSON.stringify(a)), acct);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push('pageerror ' + e.message));
    p.on('response', (r) => { if (r.status() >= 400) log.push(`http ${r.status()} ${r.url().replace(APP, '').replace(IOS, '')}`); });
    return { ctx, p };
  };
  // The header's right end: what is shown there, left to right, and whether it all fits on one row inside the screen
  const header = (p) => p.evaluate(() => {
    const tools = document.querySelector('.header .tools');
    const shown = [...tools.children].filter((c) => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0)
      .map((c) => ({ c, r: c.getBoundingClientRect(), s: getComputedStyle(c).order }))
      .sort((a, b) => a.r.left - b.r.left);
    const brand = document.querySelector('.header .brand').getBoundingClientRect();
    return {
      names: shown.map(({ c }) => c.dataset.tool || (c.matches('.cartbtn') ? 'shop-cart' : c.matches('.acct-wrap') ? 'wallet-connect' : c.matches('.account-chip') ? 'account' : c.className)),
      right: Math.max(...shown.map(({ r }) => r.right)),
      left: Math.min(...shown.map(({ r }) => r.left)),
      icons: [...tools.querySelectorAll('.tool-btn svg')].map((g) => Math.round(g.getBoundingClientRect().width)),
      overlap: shown.some(({ r }, i) => i && r.left < shown[i - 1].r.right - 0.5),
      tight: document.documentElement.hasAttribute('data-header-tight'),
      nameShown: getComputedStyle(document.querySelector('.header .brand')).fontSize !== '0px',
      nameCut: [...document.querySelectorAll('.header .brand-words > span')].some((x) => x.scrollWidth > x.clientWidth + 1),
      oneRow: new Set(shown.map(({ r }) => Math.round(r.top + r.height / 2))).size === 1,
      brandRight: brand.right, brandLeft: brand.left,
      count: (document.querySelector('.header [data-tool="cart"] .count, .header .cartbtn .count') || {}).textContent || '',
      fits: document.scrollingElement.scrollWidth <= innerWidth + 1,
    };
  });
  const TABS = [['shop', '/shop.html'], ['wallet', '/wallet.html'], ['points', '/points.html'], ['blinko', '/blinko.html']];
  const WANT = { shop: ['wallet', 'shop-cart'], wallet: ['wallet-connect', 'cart'], points: ['wallet', 'cart'], blinko: ['wallet', 'cart'] };

  for (const w of [360, 412]) {
    for (const [tab, file] of TABS) {
      const { ctx, p } = await page(w);
      await p.goto(APP + file, { waitUntil: 'load' }); await wait(tab === 'wallet' ? 3000 : 2000);
      const h = await header(p);
      ok(JSON.stringify(h.names) === JSON.stringify(WANT[tab]), `${w} ${tab}: header right shows ${h.names.join(', ')} (want ${WANT[tab].join(', ')})`);
      ok(h.oneRow && !h.overlap, `${w} ${tab}: buttons on one row, none over another`);
      ok(h.icons.every((x) => x === 20), `${w} ${tab}: icons full size (${h.icons.join(', ')} px)`);
      ok(h.right <= w - 8 && h.fits, `${w} ${tab}: inside the screen (right edge ${Math.round(h.right)} of ${w})`);
      ok(h.left >= h.brandRight + 8, `${w} ${tab}: clear of the logo at top left (${Math.round(h.brandRight)} -> ${Math.round(h.left)}; name ${h.nameShown ? (h.nameCut ? 'cut short' : 'shown') : 'gives way'})`);
      ok(String(h.count).trim() === '3', `${w} ${tab}: cart shows 3`);
      if (tab === 'shop') ok(await p.locator('#bubble.is-on').count() === 1, `${w} shop: lower-right floating cart still shows`);
      await p.screenshot({ path: `${OUT}/${w}-${tab}-header.png`, clip: { x: 0, y: 0, width: w, height: 130 } });
      await p.screenshot({ path: `${OUT}/${w}-${tab}.png` });
      await ctx.close();
    }
    // Cart from the Points tab: the shop opens with its cart sheet open, and the address loses #cart
    {
      const { ctx, p } = await page(w);
      await p.goto(APP + '/points.html', { waitUntil: 'load' }); await wait(1500);
      await p.locator('.header [data-tool="cart"]').click(); await p.waitForURL(/shop\.html/); await wait(2000);
      ok(await p.locator('#cart.is-open').count() === 1, `${w} points -> Cart: the shop's cart is open`);
      ok(!/#cart/.test(p.url()), `${w} points -> Cart: #cart taken off the address`);
      await p.screenshot({ path: `${OUT}/${w}-cart-from-points.png` });
      await ctx.close();
    }
    // Wallet from the Blinko tab
    {
      const { ctx, p } = await page(w);
      await p.goto(APP + '/blinko.html', { waitUntil: 'load' }); await wait(1500);
      await p.locator('.header [data-tool="wallet"]').click(); await p.waitForURL(/wallet\.html/).catch(() => {}); await wait(1500);
      ok(/\/wallet\.html/.test(p.url()), `${w} blinko -> Wallet: the Wallet tab opens (${p.url().replace(APP, '')})`);
      await ctx.close();
    }
  }
  // Signed in (team 2's side panel: the account picture in the logo's place, page and account name taking turns)
  for (const w of [360, 412]) for (const [tab, file] of [['points', '/points.html'], ['wallet', '/wallet.html']]) {
    const { ctx, p } = await page(w, 'android', { name: 'Madden', picture: APP + '/media/giddys/collectibles/heroes/grampa.webp' });
    await p.goto(APP + file, { waitUntil: 'load' }); await wait(2500);
    const h = await header(p);
    ok(h.oneRow && !h.overlap && h.right <= w - 8 && h.left >= h.brandRight + 8, `${w} ${tab} signed in: fits, clear of the picture (name ${h.nameShown ? (h.nameCut ? 'cut short' : 'shown') : 'gives way'})`);
    await p.screenshot({ path: `${OUT}/${w}-${tab}-signed-in-header.png`, clip: { x: 0, y: 0, width: w, height: 130 } });
    await ctx.close();
  }
  // Apple's copy: Cart alone (no wallet), then the account pill
  if (IOS) for (const [tab, file] of [['shop', '/shop.html'], ['points', '/points.html']]) {
    const { ctx, p } = await page(360, 'ios');
    await p.goto(IOS + file, { waitUntil: 'load' }); await wait(2000);
    const h = await header(p);
    ok(!h.names.includes('wallet') && (h.names.includes('cart') || h.names.includes('shop-cart')), `360 ios ${tab}: ${h.names.join(', ')} (no wallet)`);
    ok(h.right <= 352 && h.fits && h.oneRow, `360 ios ${tab}: fits on one row`);
    await p.screenshot({ path: `${OUT}/360-ios-${tab}-header.png`, clip: { x: 0, y: 0, width: 360, height: 130 } });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
  fs.writeFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
