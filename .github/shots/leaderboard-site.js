// Pictures and checks for the draft Leaderboard page and the header account chip (side branch leaderboard-site only;
// leave this file and its workflow out when merging). Usage: node leaderboard-site.js <site base> <out dir>
// The points engine is answered by a stand-in here (sample names), so the boards show without a real account.
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, text) => console.log(`${ok ? 'ok' : 'FAIL'} ${text}`);
const rows = ['Bluebird', 'CometKid', 'Pip', 'StarGazer', 'Mylo fan', 'Rocket', 'Juniper', 'Nova'].map((name, i) => ({ rank: i + 1, name, value: 4200 - i * 410, isYou: false }));
const engine = async (route) => {
  const u = route.request().url();
  const body = /\/health/.test(u) ? { ok: true } : /\/v1\/leaderboards\//.test(u) ? { rows, you: null } : /\/v1\/apps/.test(u) ? { apps: [{ id: 'giddys-shop', name: 'Giddy\u2019s Shop' }, { id: 'blinko', name: 'Giddy\u2019s Blinko' }] } : {};
  await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
};
(async () => {
  const browser = await chromium.launch();
  const open = async (width, page, signedIn) => {
    const ctx = await browser.newContext({ viewport: { width, height: width < 900 ? 844 : 900 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    await ctx.route(/points\.giddys\.ca/, engine);
    if (signedIn) await ctx.addInitScript(() => localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Tokin' })));
    const p = await ctx.newPage();
    await p.goto(`${base}/${page}`, { waitUntil: 'load' }); await sleep(1800);
    return { ctx, p };
  };
  const head = (p) => p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
    const chip = document.querySelector('[data-account-chip]');
    return { chip: r('[data-account-chip]'), brand: r('.brand'), tools: r('.header .tools'), label: chip && chip.getAttribute('aria-label'), text: chip && chip.textContent.trim(), vw: innerWidth };
  });
  for (const width of [390, 320]) {
    for (const page of ['leaderboard.html', 'shop.html', 'wallet.html', 'cashlinks.html']) {
      for (const signedIn of [false, true]) {
        const { ctx, p } = await open(width, page, signedIn);
        const h = await head(p);
        const name = `${width}-${page.replace('.html', '')}-${signedIn ? 'in' : 'out'}`;
        report(h.chip && h.chip.w === 0, `${name}: header chip hidden on phones (${h.chip && h.chip.w}x${h.chip && h.chip.h}) ${h.label}${h.text ? ' "' + h.text + '"' : ''}`);
        report(h.tools && h.tools.r <= h.vw && h.brand && h.brand.r < h.tools.x, `${name}: header fits (brand ends ${h.brand && h.brand.r}, tools ${h.tools && h.tools.x}-${h.tools && h.tools.r} of ${h.vw})`);
        await p.screenshot({ path: `${out}/${name}.png` });
        const row = await p.evaluate(() => { const r = document.querySelector('[data-account-row]'); return r && r.textContent.trim(); });
        const badge = await p.evaluate(() => !!document.querySelector('.menu-btn .account-badge'));
        report(row && badge === signedIn, `${name}: menu row "${row}", badge on the menu button ${badge}`);
        if (width === 390 && (page === 'shop.html' || page === 'leaderboard.html')) {
          await p.click('.menu-btn'); await sleep(500);
          await p.screenshot({ path: `${out}/${name}-menu.png` });
        }
        if (page === 'leaderboard.html' && !signedIn) {
          const n = await p.evaluate(() => document.querySelectorAll('.lq-rows li').length);
          report(n === rows.length, `${name}: leaderboard rows ${n}`);
          await p.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
        }
        await ctx.close();
      }
    }
  }
  for (const page of ['leaderboard.html', 'shop.html', 'wallet.html']) {
    const { ctx, p } = await open(1280, page, true);
    const h = await head(p);
    report(h.chip && h.chip.w === 36, `1280-${page}: chip in the header beside the links (${h.chip && h.chip.x}px)`);
    if (page === 'leaderboard.html') {
      const cols = await p.evaluate(() => { const b = document.querySelector('.lq-card:has(.lq-tabs)'), a = document.querySelector('.lq-panel > .lq-card'); return b && a ? [Math.round(a.getBoundingClientRect().left), Math.round(b.getBoundingClientRect().left)] : null; });
      report(cols && cols[1] > cols[0] + 200, `1280 leaderboard: boards in the right column (${cols})`);
    }
    await p.screenshot({ path: `${out}/1280-${page.replace('.html', '')}-in.png` });
    await ctx.close();
  }
  await browser.close();
})();
