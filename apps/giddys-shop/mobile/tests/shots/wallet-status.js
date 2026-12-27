// Pictures and checks for the wallet chip on every tab, the centred header icons, the Demo mode tab and the page turn
// (Madden, Dec 27). Every tab at 360 and 412 px, dark: connected in Demo mode, and with no wallet. Run by a branch-only workflow
// (shop-wallet-status-shots.yml, left out at merge):
//   node wallet-status.js <android app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => { log.push(`${c ? 'ok' : 'FAIL'} ${w}`); };
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // a made-up test-list wallet for the pictures
const WALLET = JSON.stringify({ address: ADDR, walletName: 'Privy', signIn: true, savedAt: 1 });

(async () => {
  const browser = await chromium.launch();
  const page = async (w, { connected, demo }) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    await ctx.addInitScript(([wallet, addr, c, d]) => {
      try {   // once per test; frames with no storage (the sign-in frame) skip it
        if (!sessionStorage.getItem('seeded')) {
          if (c) localStorage.setItem('ofid_wallet', wallet); else localStorage.removeItem('ofid_wallet');
          if (d) localStorage.setItem('lq-demo-wallet', addr); else localStorage.removeItem('lq-demo-wallet');
          sessionStorage.setItem('seeded', '1');
        }
      } catch (e) { return; }
      // When the header's wallet spot and the Demo mode tab first appear, against the page's first paint
      window.__seen = {};
      new MutationObserver(() => {
        const t = performance.now();
        if (!window.__seen.chip && document.querySelector('.header .tools [data-tool="wallet"], .header .tools > .acct-wrap')) window.__seen.chip = t;
        if (!window.__seen.demo && document.querySelector('.lq-demo-tab')) window.__seen.demo = t;
      }).observe(document, { childList: true, subtree: true });
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (e.name === 'first-contentful-paint') window.__seen.paint = e.startTime; })).observe({ type: 'paint', buffered: true });
    }, [WALLET, ADDR, connected, demo]);
    const p = await ctx.newPage();
    // The wallet page asks the shop server which network this wallet is on: Demo mode (devnet) for the pictures
    await p.route('**/api/network/**', (r) => r.fulfill({ json: demo ? { network: 'devnet', tokens: [{ sym: 'SOL', mint: 'So11111111111111111111111111111111111111112', decimals: 9 }] } : { network: 'mainnet' } }));
    p.on('pageerror', (e) => log.push('pageerror ' + e.message));
    return { ctx, p };
  };
  const centred = (p) => p.evaluate(() => [...document.querySelectorAll('.header .tool-btn')].map((b) => {
    const r = b.getBoundingClientRect(), g = b.querySelector('svg').getBoundingClientRect();
    const hasCount = (b.querySelector('.count') || {}).textContent;
    return { tool: b.dataset.tool || 'shop-cart', dx: hasCount ? 0 : Math.abs((g.left + g.width / 2) - (r.left + r.width / 2)), dy: Math.abs((g.top + g.height / 2) - (r.top + r.height / 2)) };
  }));
  const TABS = [['shop', '/shop.html'], ['points', '/points.html'], ['blinko', '/blinko.html'], ['wallet', '/wallet.html']];

  for (const w of [360, 412]) {
    for (const [tab, file] of TABS) {
      // Connected, in Demo mode
      let { ctx, p } = await page(w, { connected: true, demo: true });
      await p.goto(APP + file, { waitUntil: 'load' }); await wait(tab === 'wallet' ? 3500 : 2000);
      const s = await p.evaluate(() => window.__seen);
      ok(s.chip !== undefined && (s.paint === undefined || s.chip <= s.paint), `${w} ${tab}: wallet spot drawn before the first contentful paint (${Math.round(s.chip)} ms, paint ${Math.round(s.paint)} ms)`);
      ok(s.demo !== undefined && (s.paint === undefined || s.demo <= s.paint), `${w} ${tab}: Demo mode tab drawn before the first contentful paint (${Math.round(s.demo)} ms)`);
      const label = await p.locator('.header .tools > .acct-wrap .acct').innerText();
      ok(/connected/i.test(label), `${w} ${tab}: header says ${label.trim()}`);
      ok(await p.locator('.lq-demo-tab.on').count() === 1, `${w} ${tab}: Demo mode tab up above the lower nav`);
      const tabBox = await p.locator('.lq-demo-tab').boundingBox(), navBox = await p.locator('body > .tabs').boundingBox();
      ok(tabBox && navBox && Math.abs((tabBox.y + tabBox.height) - navBox.y) <= 4 && Math.abs((tabBox.x + tabBox.width / 2) - (navBox.x + navBox.width / 2)) <= 1, `${w} ${tab}: tab sits on the lower nav, centred`);
      ok(await p.locator('#demoNote').count() === 0, `${w} ${tab}: no Demo line at the top`);
      (await centred(p)).forEach((c) => ok(c.dx <= 1 && c.dy <= 1, `${w} ${tab}: ${c.tool} icon centred (off by ${c.dx.toFixed(1)} / ${c.dy.toFixed(1)} px)`));
      await p.screenshot({ path: `${OUT}/${w}-${tab}-connected.png` });
      await p.screenshot({ path: `${OUT}/${w}-${tab}-connected-header.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
      // A tap opens the wallet menu, and the page stays
      const before = p.url();
      await p.locator('.header .tools > .acct-wrap .acct').click(); await wait(400);
      ok(p.url() === before, `${w} ${tab}: tap stays on the page`);
      const menu = tab === 'wallet' ? '#walletDropdown:not(.hidden)' : '.header .wdrop:not([hidden])';
      ok(await p.locator(menu).count() === 1, `${w} ${tab}: the wallet menu opens`);
      ok(await p.locator(`${menu} >> text=Disconnect`).count() === 1, `${w} ${tab}: Disconnect in the menu`);
      await p.screenshot({ path: `${OUT}/${w}-${tab}-menu.png`, clip: { x: 0, y: 0, width: w, height: 330 } });
      await ctx.close();

      // No wallet
      ({ ctx, p } = await page(w, { connected: false, demo: false }));
      await p.goto(APP + file, { waitUntil: 'load' }); await wait(tab === 'wallet' ? 3500 : 2000);
      const off = await p.locator('.header .tools > .acct-wrap .acct').innerText();
      ok(/add wallet/i.test(off), `${w} ${tab}: no wallet: header says ${off.trim()}`);
      ok(await p.locator('.lq-demo-tab.on').count() === 0, `${w} ${tab}: no wallet: no Demo mode tab`);
      await p.screenshot({ path: `${OUT}/${w}-${tab}-no-wallet-header.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
      if (tab === 'points') {   // a tap opens the Wallet tab with its Connect sheet
        await p.locator('.header .tools > .acct-wrap .acct').click(); await p.waitForURL(/wallet\.html/).catch(() => {}); await wait(3500);
        ok(/\/wallet\.html/.test(p.url()) && !/#connect/.test(p.url()), `${w} points -> Add wallet: the Wallet tab opens (${p.url().replace(APP, '')})`);
        ok(await p.evaluate(() => getComputedStyle(document.getElementById('create-signin-modal') || document.body).display === 'flex'), `${w} points -> Add wallet: its Connect sheet is open`);
        await p.screenshot({ path: `${OUT}/${w}-add-wallet-connect.png` });
      }
      await ctx.close();
    }
    // The page turn: Shop -> Points by the lower nav, frames while it turns
    {
      const { ctx, p } = await page(w, { connected: true, demo: true });
      await p.goto(APP + '/shop.html', { waitUntil: 'load' }); await wait(2000);
      const vt = await p.evaluate(() => CSS.supports('view-transition-name: a'));
      ok(vt, `${w}: this browser has page transitions`);
      await p.locator('body > .tabs a[href="/points.html"]').click();
      for (const ms of [40, 120, 220]) { await wait(ms === 40 ? 40 : 80); await p.screenshot({ path: `${OUT}/${w}-turn-${ms}ms.png` }).catch(() => {}); }
      await p.waitForURL(/points\.html/).catch(() => {}); await wait(800);
      ok(/points\.html/.test(p.url()), `${w}: Shop -> Points by the lower nav`);
      ok(await p.locator('.lq-demo-tab.on.is-still').count() === 1, `${w}: Demo mode tab stays up on the next page (no second rise)`);
      await ctx.close();
    }
  }
  // The Points tab's leaderboard in the other apps' sheet shapes, signed in, with a stand-in points engine (made-up players)
  for (const w of [360, 412]) {
    const { ctx, p } = await page(w, { connected: true, demo: false });
    await ctx.addInitScript(() => localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk_pictures_only' })));
    const me = { profile: { id: 'p1', name: 'Tokin', guest: false, level: 15, points: 56389, onLeaderboards: true }, lifetimePoints: 56389, level: { from: 50000, next: 60000 } };
    const rows = [{ rank: 1, name: 'Tokin', value: 750, isYou: true }, { rank: 2, name: 'Giddy fan', value: 420 }, { rank: 3, name: 'Buster', value: 120 }];
    await p.route('https://points.giddys.ca/**', (r) => {
      const u = new URL(r.request().url());
      const json = u.pathname === '/health' ? { ok: true }
        : u.pathname.startsWith('/v1/auth/') ? { accessToken: 'at_pictures_only', expiresIn: 3600 }
        : u.pathname === '/v1/me' ? me
        : u.pathname === '/v1/apps' ? { apps: [{ id: 'giddys-shop', name: 'Giddy\u2019s Shop' }, { id: 'blinko', name: 'Giddy\u2019s Blinko' }] }
        : u.pathname === '/v1/me/apps' ? { apps: [] }
        : u.pathname.startsWith('/v1/leaderboards/') ? { rows, you: rows[0] }
        : u.pathname === '/v1/catalog' ? { groups: [] } : {};
      return r.fulfill({ json, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    });
    await p.goto(APP + '/points.html', { waitUntil: 'load' }); await wait(3000);
    const board = p.locator('#points .lq-card:has(> .lq-tabs)');
    ok(await board.count() === 1, `${w} points: the leaderboard card shows`);
    const tabs = await p.$$eval('#points .lq-tab', (b) => b.map((x) => { const r = x.getBoundingClientRect(); return { t: x.textContent, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), on: x.classList.contains('lq-on') }; }));
    const rowsY = new Set(tabs.map((t) => t.y));
    ok(tabs.length === 4 && rowsY.size === 2 && new Set(tabs.map((t) => t.w)).size === 1, `${w} points: board buttons in two even columns (${tabs.map((t) => t.t + (t.on ? '*' : '')).join(', ')})`);
    ok(await p.locator('#points .lq-rows li.lq-you').count() === 1, `${w} points: your own row outlined`);
    ok(await p.locator('#points .lq-optin .lq-switch input').count() === 1, `${w} points: Show me on leaderboards switch`);
    ok(await p.locator('#points .lq-share .lq-btn').count() === 1, `${w} points: Share my rank card`);
    await board.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${OUT}/${w}-points-leaderboard.png`, fullPage: true });
    await board.screenshot({ path: `${OUT}/${w}-points-leaderboard-card.png` });
    await p.locator('#points .lq-share').screenshot({ path: `${OUT}/${w}-points-share-card.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
  fs.writeFileSync(`${OUT}/result.txt`, log.join('\n') + '\n');
})().catch((e) => { console.error(e); process.exit(1); });
