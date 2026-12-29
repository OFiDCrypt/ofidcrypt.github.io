// Pictures of Plinko after every round for testers, full screen, with a card's gift reveal and the results panel, and the world builder
// button lit and grey (side branch plinko-every-round-pictures; CI only, needs playwright). The points engine is never reached: its
// address is blocked, and the switches and the engine's three drops are handed to the game in the page, as the engine would send them.
// usage: node tests/shots/plinko-every-round.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
const PLAN = { roundId: 'rd_pictures', counted: true, points: { earned: 510, paid: 510 }, cardCopies: [{ card: 'hero-buster', copy: 7 }],
  drops: [
    { ball: 1, tier: 'rare', cup: 1, prize: { id: 'card', name: 'A card' }, points: 0, card: { id: 'hero-buster', name: 'Buster', rarity: 'uncommon', copy: 7, isNew: true } },
    { ball: 2, tier: 'small', cup: 4, prize: { id: 'points10', name: '10 points' }, points: 10 },
    { ball: 3, tier: 'rare', cup: 11, prize: { id: 'gold', name: 'Gold coin' }, points: 500 } ] };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch(); let bad = 0;
  const log = (ok, m) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${m}`); };
  for (const [w, h, full] of [[390, 844, true], [375, 667, false]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.route(/points\.giddys\.ca|accounts\.ofidcrypt\.com|railway\.app/, r => r.abort());
    await p.addInitScript(() => {
      let P;   // catch the Phaser.Game the page makes
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const sc = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return sc && sc.state === 'menu'; }, null, { timeout: 40000 });
    await sleep(1500);
    await p.evaluate(() => document.querySelectorAll('.gbsp').forEach(n => n.remove()));
    const tag = `${w}`;
    if (full) {
      await p.evaluate(() => GBlinko.GameFeatures._set({ on: ['plinko-bonus', 'builder', 'plinko-every-round'], tester: true }));
      await sleep(500); await p.screenshot({ path: `${out}/1-home-builder-on-${tag}.png` });
      const lit = await p.evaluate(() => { const t = window.__game.scene.getScene('Game').menu.topBar; return { on: t.builderOn, a: t.builder.bg.alpha, y: t.builder.bg.y, ty: t.leaderboard.bg.y, s: t.builder.bg.displayWidth, ts: t.leaderboard.bg.displayWidth }; });
      log(lit.on && lit.a === 1 && lit.y - lit.ty === 48 && lit.s === lit.ts, `builder lit, under the trophy (${JSON.stringify(lit)})`);
      await p.evaluate(() => GBlinko.GameFeatures._set({ on: ['plinko-bonus', 'plinko-every-round'], tester: true }));
      await sleep(400); await p.screenshot({ path: `${out}/2-home-builder-off-${tag}.png` });
      log(await p.evaluate(() => window.__game.scene.getScene('Game').menu.topBar.builder.bg.alpha < 1), 'builder grey when off');
    }
    await p.evaluate(plan => {
      GBlinko.GameFeatures._set({ on: ['plinko-bonus', 'plinko-every-round'], tester: true });
      GBlinko.PlinkoBonus.useEngine({ state: () => ({ outbox: [] }), request: async () => JSON.parse(JSON.stringify(plan)), refreshMe: async () => ({}) });
      window.__done = GBlinko.PlinkoBonus.show({ seed: 4242, roundId: 'rd_pictures' });
    }, PLAN);
    await sleep(900); await p.screenshot({ path: `${out}/3-plinko-intro-${tag}.png` });
    await p.click('.gb-pkb-play');
    await sleep(2500); await p.screenshot({ path: `${out}/4-plinko-full-screen-${tag}.png` });
    const fit = await p.evaluate(() => { const f = document.querySelector('.gb-pkb-frame'), r = f.getBoundingClientRect(); const c = f.contentDocument.getElementById('board').getBoundingClientRect(); return { fw: r.width, fh: r.height, cw: c.width, ch: c.height }; });
    log(fit.fw === w && fit.fh === h && fit.cw === w && fit.ch === h, `full screen at ${w}x${h}: ${JSON.stringify(fit)}`);
    // three taps across the top, as a player would
    const k = Math.min(w / 360, h / 640), oy = (h - 640 * k) / 2;
    for (const x of [0.3, 0.5, 0.7]) { await p.mouse.click(w * x, oy + 140 * k); await sleep(250); }
    await sleep(900); await p.screenshot({ path: `${out}/5-plinko-dropping-${tag}.png` });
    await p.waitForSelector('.gr-stage', { state: 'attached', timeout: 90000 }).then(() => log(true, 'the card won opens the gift reveal'), () => log(false, 'no gift reveal'));
    await sleep(3300); if (full) await p.screenshot({ path: `${out}/6-card-reveal-turn-${tag}.png` });
    // the end: COLLECT can be pressed once its buttons have faded in
    await p.waitForFunction(() => { const b = document.querySelector('.gr-btns'); return b && +getComputedStyle(b).opacity > 0.99; }, null, { timeout: 40000 }).catch(() => log(false, 'the reveal did not reach its end'));
    await sleep(600); await p.screenshot({ path: `${out}/7-card-reveal-end-${tag}.png` });
    const later = await p.evaluate(() => { const l = document.querySelector('.gr-btns .later'); return l ? getComputedStyle(l).display : 'none'; });
    log(later === 'none', 'one button on the reveal (COLLECT)');
    await p.click('.gr-btns .collect');
    const f = p.frames().find(x => /plinko\/index\.html/.test(x.url()));
    await f.waitForSelector('.pk-score.pk-in', { timeout: 90000 }).catch(() => {});
    await sleep(700);
    const sc = await f.evaluate(() => { const s = document.querySelector('.pk-score'); return s ? s.innerText : null; });
    log(!!sc && /Gold coin/.test(sc) && /10 points/.test(sc) && /Buster/.test(sc) && /510 pts/.test(sc), `results panel: ${String(sc).replace(/\s+/g, ' ')}`);
    await p.screenshot({ path: `${out}/8-plinko-results-${tag}.png` });
    if (sc) await f.click('.pk-s-go');
    await sleep(800);
    log(await p.evaluate(() => !document.querySelector('.gb-pkb')), 'Continue closes it');
    await p.close();
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
