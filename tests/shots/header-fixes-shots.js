// Pictures of the header polish (branch-only, header-fixes-shots.yml, never merged): Leaderboard, Wallet and Daily Wheel at 375 px,
// dark, as a signed-in visitor. The points engine is answered with made-up test data here; no real account is used.
//   node header-fixes-shots.js <site url> <out>
'use strict';
const { chromium } = require('playwright');
const [SITE, OUT] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ME = { profile: { name: 'Tokin', points: 83599, lifetime: 83599, level: 17, guest: false, onLeaderboards: true }, level: { level: 17, next: 93000 }, account: { email: true }, apps: [] };
(async () => {
  const browser = await chromium.launch();
  for (const page of ['leaderboard.html', 'wallet.html', 'wheel.html']) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(() => { try {
      localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'test-key', refreshToken: 'test-refresh' }));
      localStorage.setItem('lq:giddys-shop:signed-in', '1');
      localStorage.setItem('lq:account-chip', JSON.stringify({ name: 'Tokin', picture: '' }));
    } catch (e) {} });
    await ctx.addInitScript((me) => { try { localStorage.setItem('lq:giddys-shop:me', JSON.stringify(me)); } catch (e) {} }, ME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push(page + ' pageerror ' + e.message));
    await p.route(/\/v1\//, (r) => {
      const u = new URL(r.request().url()).pathname;
      if (/\/v1\/auth\//.test(u)) return r.fulfill({ json: { accessToken: 'test-access', refreshToken: 'test-refresh', playerKey: 'test-key' } });
      if (u === '/v1/me' || u === '/v1/me/profile') return r.fulfill({ json: ME });
      if (u.startsWith('/v1/leaderboards')) return r.fulfill({ json: { rows: [{ rank: 1, name: 'Tokin', value: 26690, you: true }, { rank: 2, name: 'Tiffany', value: 7717 }] } });
      if (u === '/v1/wheel') return r.fulfill({ json: { enabled: true, segments: [50, 75, 100, 150, 200, 300, 500], multipliers: [1, 2, 3, 5], spinsPerDay: 1, resetsAt: new Date(Date.now() + 5 * 36e5).toISOString(), needsAccount: true, signedIn: true, canSpin: false, today: [{ day: 'x', segment: 1, base: 75, multiplier: 1, points: 75 }] } });
      return r.fulfill({ json: {} });
    });
    await p.goto(`${SITE}/${page}`, { waitUntil: 'load' }); await wait(3500);
    const m = await p.evaluate(() => {
      const bell = document.querySelector('[data-tool="bell"]'), svg = bell && bell.querySelector('svg');
      const b = bell && bell.getBoundingClientRect(), s = svg && svg.getBoundingClientRect();
      const badge = document.querySelector('.menu-btn .account-badge');
      const row = document.querySelector('.lb-signed');
      const order = row ? [...row.querySelectorAll('.lb-signed-dot, b, .lq-link, .hist-btn')].map((e) => e.className || e.tagName).join(' > ') : null;
      const online = document.querySelector('#points .lq-status.lq-online');
      return { bellOffset: b && s ? Math.round((s.top + s.height / 2) - (b.top + b.height / 2)) : null, badge: badge ? { text: badge.textContent, w: Math.round(badge.getBoundingClientRect().width), bg: getComputedStyle(badge).backgroundColor } : null,
        order, onlineShown: online ? getComputedStyle(online).display !== 'none' : null };
    });
    log.push(`${page} ${JSON.stringify(m)}`);
    await p.screenshot({ path: `${OUT}/375-${page.replace('.html', '')}.png` });
    if (page === 'leaderboard.html') await p.screenshot({ path: `${OUT}/375-leaderboard-full.png`, fullPage: true });
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log(log.join('\n')); console.log('FAIL error', e.message); });
