// Pictures and checks of the bell (liquidity/notify/, Dec 30): the header with Wallet, Cart, the bell and the account spot at
// 320, 360 and 412 px, dark, on the Shop, Points and Wallet tabs, then the list opened. A made-up notice (test only, here) stands
// in for the daily spin, which needs a signed-in account. Branch-only (shop-bell-shots.yml, left out at merge):
//   node bell-web.js <android app base url> <out folder>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);
const DEMO = (state) => `(() => {
  const w = { enabled: true, canSpin: ${state === 'ready'}, today: ${state === 'ready' ? '[]' : '[{}]'}, resetsAt: new Date(Date.now() + 5 * 36e5 + 12 * 6e4).toISOString() };
  const css = (u) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = u; document.head.append(l); };
  (window.LiquidityNoticeSources = window.LiquidityNoticeSources || []).push({ load: () => [{
    id: 'demo-${state}', counts: ${state === 'ready'},
    title: ${state === 'ready' ? "'Your daily spin is ready'" : "'Today\\u2019s spin is done'"},
    text: ${state === 'ready' ? "'One free spin for points, until midnight Pacific.'" : "'A new free spin opens at midnight Pacific.'"},
    badge: (el) => { css('/brands/ofidcrypt/wheel/look.css'); css('/liquidity/wheel/wheel.css'); const s = document.createElement('script'); s.src = '/liquidity/wheel/wheel-badge.js'; s.onload = () => LiquidityWheelBadge.mount(el, { load: () => Promise.resolve(w) }); document.head.append(s); },
    action: ${state === 'ready' ? "{ label: 'Spin now', run: () => {} }" : 'null'},
  }] });
})()`;

(async () => {
  const browser = await chromium.launch();
  const page = async (w, state) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    await ctx.addInitScript(() => { try { localStorage.setItem('lq-cart-giddys', JSON.stringify([{ id: 1, q: 2 }])); localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Tokin' })); sessionStorage.setItem('giddys-shop:intro-played', '1'); } catch (e) {} });
    await ctx.addInitScript(DEMO(state));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push('pageerror ' + e.message));
    return { ctx, p };
  };
  const header = (p) => p.evaluate(() => {
    const tools = document.querySelector('.header .tools');
    const shown = [...tools.children].filter((c) => getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0).map((c) => ({ c, r: c.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
    const brand = document.querySelector('.header .brand').getBoundingClientRect();
    return { names: shown.map(({ c }) => c.dataset.tool || c.className.split(' ')[0]), right: Math.round(Math.max(...shown.map(({ r }) => r.right))), width: innerWidth,
      overlap: shown.some(({ r }, i) => i && r.left < shown[i - 1].r.right - 0.5), oneRow: new Set(shown.map(({ r }) => Math.round(r.top + r.height / 2))).size === 1,
      brandOverlap: brand.right > Math.min(...shown.map(({ r }) => r.left)) + 0.5, small: shown.filter(({ r }) => r.height < 40 || r.width < 40).map(({ c }) => c.dataset.tool || c.className),
      bell: (document.querySelector('[data-tool="bell"] .count') || {}).textContent, label: (document.querySelector('[data-tool="bell"]') || { getAttribute: () => null }).getAttribute('aria-label') };
  });
  for (const w of [320, 360, 412]) {
    for (const tab of ['shop.html', 'points.html', 'wallet.html']) {
      const { ctx, p } = await page(w, 'ready');
      await p.goto(`${APP}/${tab}`, { waitUntil: 'load' }); await wait(2500);
      const h = await header(p);
      log.push(`${w} ${tab} ${JSON.stringify(h)}`);
      ok(h.names.includes('bell') && h.oneRow && !h.overlap && !h.brandOverlap && h.right <= w && !h.small.length, `${w} ${tab}: header fits, bell shown`);
      ok(h.bell === '1', `${w} ${tab}: bell count 1`);
      await p.screenshot({ path: `${OUT}/${w}-${tab.replace('.html', '')}-header.png`, clip: { x: 0, y: 0, width: w, height: 90 } });
      if (tab === 'shop.html' || w === 360) {
        await p.click('[data-tool="bell"]'); await wait(1200);
        const st = await p.evaluate(() => ({ open: !!document.querySelector('.ntc-drawer.open'), locked: !!(window.LiquidityPageLock && LiquidityPageLock.isLocked()), rows: document.querySelectorAll('.ntc').length, count: document.querySelector('[data-tool="bell"] .count').textContent, badge: (document.querySelector('.ntc .lqw-badge') || {}).textContent }));
        ok(st.open && st.locked && st.rows === 1 && st.count === '' && st.badge === 'Spin ready', `${w} ${tab}: list opens, page locked, count cleared ${JSON.stringify(st)}`);
        await p.screenshot({ path: `${OUT}/${w}-${tab.replace('.html', '')}-bell-open.png` });
      }
      await ctx.close();
    }
  }
  const { ctx, p } = await page(360, 'done');
  await p.goto(`${APP}/shop.html`, { waitUntil: 'load' }); await wait(2500);
  ok((await header(p)).bell === '', '360 done: nothing counted');
  await p.click('[data-tool="bell"]'); await wait(1500);
  ok(/^\d+h \d+m$/.test(await p.evaluate(() => (document.querySelector('.ntc .lqw-badge') || {}).textContent)), '360 done: countdown badge');
  await p.screenshot({ path: `${OUT}/360-shop-bell-done.png` });
  await ctx.close();
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log(log.join('\n')); console.log('FAIL error', e.message); });
