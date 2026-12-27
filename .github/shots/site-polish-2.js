// Pictures for the Leaderboard sign-in picture and the tokens page banner corners (side branch site-polish-2 only; leave this
// file and its workflow out when merging). Usage: node site-polish-2.js <site base> <out dir>
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, text) => console.log(`${ok ? 'ok' : 'FAIL'} ${text}`);
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
(async () => {
  const browser = await chromium.launch();
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 900 ? 844 : 900 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    await ctx.route(/points\.giddys\.ca/, (route) => {
      const u = route.request().url();
      if (/\/health/.test(u)) return json(route, { ok: true });
      if (/\/v1\/auth\/refresh|\/v1\/me/.test(u)) return json(route, { error: { code: 'not_signed_in' } }, 401);
      if (/\/v1\/leaderboards\//.test(u)) return json(route, { rows: [], you: null });
      return json(route, { apps: [] });
    });
    await ctx.route(/accounts\.ofidcrypt\.com/, (route) => json(route, {}));
    const p = await ctx.newPage();
    await p.goto(`${base}/leaderboard.html`, { waitUntil: 'load' }); await sleep(2500);
    const art = await p.evaluate(() => { const i = document.querySelector('.lb-signin-art img'); return i && { alt: i.alt, in: i.classList.contains('is-in'), w: i.naturalWidth, shown: Math.round(i.getBoundingClientRect().width) }; });
    report(art && art.in && art.w === 1080 && art.alt === 'Giddy on the moon', `${width} sign-in picture: ${JSON.stringify(art)}`);
    const sg = await p.$('#signin'); if (sg) await sg.screenshot({ path: `${out}/${width}-signin-card.png` });
    await p.goto(`${base}/tokens.html`, { waitUntil: 'load' }); await sleep(1500);
    const boxes = await p.$$('.media-own-corners');
    report(boxes.length === 3, `${width} tokens page: ${boxes.length} banners take their own corners`);
    let k = 0;
    for (const b of boxes) {
      await b.scrollIntoViewIfNeeded(); await sleep(900);
      await b.screenshot({ path: `${out}/${width}-token-banner-${++k}.png` });
      const r = await b.boundingBox();
      await p.screenshot({ path: `${out}/${width}-token-banner-${k}-corner.png`, clip: { x: r.x - 6, y: r.y - 6, width: 70, height: 50 } }).catch(() => {});
    }
    await p.goto(`${base}/blinko.html`, { waitUntil: 'load' }); await sleep(800);
    const how = await p.$('#how'); await how.scrollIntoViewIfNeeded(); await sleep(1500);
    const pic = await p.evaluate(() => { const i = document.querySelector('#how .media img'); return { src: i.getAttribute('src'), w: i.naturalWidth, shown: Math.round(i.getBoundingClientRect().width) }; });
    report(/kinnected-games-library\.webp$/.test(pic.src) && pic.w === 992, `${width} Blinko page picture above How to play: ${JSON.stringify(pic)}`);
    await how.screenshot({ path: `${out}/${width}-blinko-how.png` });
    await ctx.close();
  }
  await browser.close();
})();
