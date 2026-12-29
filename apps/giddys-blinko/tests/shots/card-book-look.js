// Pictures of the card collection at phone width (side branch cards-giddys-look-pictures only, CI). usage: node card-book-look.js <url> <out> <tag>
const { chromium } = require('playwright');
const [url, out, tag] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[390, 844], [360, 640]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      localStorage.setItem('gb_cards', JSON.stringify({ bahbreh: 2, 'hero-giddy': 1, 'golden-giddy': 1 }));
      let P; Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    p.on('pageerror', e => console.log('pageerror', String(e).slice(0, 300)));
    p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text().slice(0, 200)); });
    p.on('requestfailed', r => console.log('requestfailed', r.url()));
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu'; }, null, { timeout: 40000 });
    await p.waitForTimeout(9000);
    await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); if (window.GBlinko.CardBookLook) window.GBlinko.CardBookLook.load(s); s.cardBook.show(s.theme, s.bridge.getCards(), {}); if (s.menu && s.menu.hide) s.menu.hide(); });
    await p.waitForTimeout(3000);
    for (const [name, pick] of [['emotes-1', 'p => p.id === "bouncy" && (p.part || 1) === 1'], ['emotes-2', 'p => p.id === "bouncy" && p.part === 2'], ['boosts', 'p => p.id === "boosts"'], ['heroes', 'p => p.id === "heroes"']]) {
      const ok = await p.evaluate(src => { const s = window.__game.scene.getScene('Game'), bk = s.cardBook; const i = bk.pages.findIndex(eval(src)); if (i < 0) return false; bk.page = i; bk.show(s.theme, s.bridge.getCards(), {}); return true; }, pick);
      if (!ok) continue;
      await p.waitForTimeout(2500);
      console.log(tag, w, name, JSON.stringify(await p.evaluate(() => { const s = window.__game.scene.getScene('Game'), bk = s.cardBook, pg = bk.pages[bk.page];
        return { loader: s.load.state, list: s.load.list.size, inflight: s.load.inflight.size, have: pg.kinds.map(k => s.textures.exists(window.GBlinko.texKey(s.theme, k.slot))), keys: pg.kinds.slice(0, 2).map(k => window.GBlinko.texKey(s.theme, k.slot)), strips: bk.strips.length }; })));
      await p.screenshot({ path: `${out}/${tag}-${w}-${name}.png` });
    }
    const acc = await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); s.cardBook.hide(); return true; });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); s.openDrawerScreen && s.openDrawerScreen('profile'); });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); if (s.drawers && s.drawers.wheel) s.drawers.wheel(5000); });
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/${tag}-${w}-account.png` });
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
