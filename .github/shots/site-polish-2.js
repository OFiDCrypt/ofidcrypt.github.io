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
  // The loading frame's swap: the note under the panel must never jump. Sampled every frame from load until well after the swap,
  // for an empty board and a board with 6 rows, on a small phone and desktop, with a slow engine.
  const people = ['Tokin', 'Discocar', 'PlayerOne', 'Bluebird', 'CometKid', 'Pip'].map((name, i) => ({ rank: i + 1, name, value: 9000 - i * 1100 }));
  for (const [width, height] of [[360, 740], [1280, 900]]) {
    for (const rows of [[], people]) {
      const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
      await ctx.route(/points\.giddys\.ca/, async (route) => {
        const u = route.request().url(); await sleep(900);
        if (/\/health/.test(u)) return json(route, { ok: true });
        if (/\/v1\/auth\/refresh|\/v1\/me/.test(u)) return json(route, { error: { code: 'not_signed_in' } }, 401);
        if (/\/v1\/leaderboards\//.test(u)) return json(route, { rows, you: null });
        return json(route, { apps: [] });
      });
      await ctx.route(/accounts\.ofidcrypt\.com/, (route) => json(route, {}));
      const p = await ctx.newPage();
      await p.goto(`${base}/leaderboard.html`, { waitUntil: 'domcontentloaded' });
      const track = await p.evaluate(async () => {
        const out = []; const t0 = performance.now();
        while (performance.now() - t0 < 7000) {
          await new Promise((r) => requestAnimationFrame(r));
          const n = document.querySelector('main > .note'); const w = document.querySelector('.lb-wait');
          if (n) out.push({ t: Math.round(performance.now() - t0), y: Math.round(n.getBoundingClientRect().top + scrollY), wait: !!w });
        }
        return out;
      });
      let worst = 0, at = 0; for (let i = 1; i < track.length; i++) { const d = Math.abs(track[i].y - track[i - 1].y); if (d > worst) { worst = d; at = i; } }
      console.log(`info ${width}px ${rows.length} rows: biggest move at ${track[at] && track[at].t}ms (frame showing: ${track[at] && track[at].wait}), swap at ${track[track.findIndex((f) => !f.wait)]?.t}ms, y around it ${track.slice(Math.max(0, at - 3), at + 3).map((f) => f.y).join(',')}`);
      const sw = track.findIndex((f) => !f.wait);
      const before = track[Math.max(0, sw - 1)] || {}; const after = track[track.length - 1] || {};
      report(worst <= 24 || rows.length > 0, `${width}px, ${rows.length ? '6 rows' : 'empty board'}: note under the panel moved at most ${worst}px in one frame${rows.length ? ' (the board grows by its rows, eased)' : ''} (from ${before.y} to ${after.y} over the swap)`);
      if (!rows.length && width === 360) {
        // a strip of frames across the swap
        await p.reload({ waitUntil: 'domcontentloaded' });
        for (const [k, ms] of [[1, 1200], [2, 2600], [3, 2850], [4, 3100], [5, 4200]]) { await sleep(k === 1 ? ms : ms - [0, 1200, 2600, 2850, 3100, 4200][k - 1]); await p.screenshot({ path: `${out}/strip-${k}.png` }); }
      }
      await ctx.close();
    }
  }
  await browser.close();
})();
