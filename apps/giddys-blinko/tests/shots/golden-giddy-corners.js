// Pictures of Golden Giddy's corners: the card book's Originals and Heroes pages, the card viewer, and the gift reveal's end (calm version),
// at 320 and 412 px. Pictures branch only (golden-giddy-corners-pictures; CI, needs playwright), never merged.
// usage: node tests/shots/golden-giddy-corners.js <game url> <out dir> <label>
const { chromium } = require('playwright');
const [url, out, label] = process.argv.slice(2);
const OWNED = { bahbreh: 1, armoured: 1, laine: 1, 'hero-giddy': 1, 'hero-buster': 1, 'golden-giddy': 1 };
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of [320, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      let P;   // catch the Phaser.Game the page makes
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu' && s.cardBook; }, null, { timeout: 40000 });
    await p.waitForTimeout(9000);   // the Liquidity UX Games splash (CONFIG.splash, 6 s plus sponsors) plays over the menu first
    const shot = async name => { await p.screenshot({ path: `${out}/${label}-${w}-${name}.png` }); console.log(`ok ${label}-${w}-${name}`); };
    const page = async test => p.evaluate(([owned, t]) => {
      const s = window.__game.scene.getScene('Game'), bk = s.cardBook;
      bk.show(s.theme, owned, {});
      const i = bk.pages.findIndex(pg => t === 'wallet' ? pg.wallet : pg.id === t);
      bk.page = Math.max(0, i); bk.show(s.theme, owned, {});
      return { page: bk.pages[bk.page].name, kinds: bk.pages[bk.page].kinds.map(k => k.id) };
    }, [OWNED, test]);
    try {
      console.log(JSON.stringify(await page('wallet'))); await p.waitForTimeout(1200); await shot('book-originals');
      console.log(JSON.stringify(await page('heroes'))); await p.waitForTimeout(1200); await shot('book-heroes');
      await page('wallet');
      await p.evaluate(() => { const s = window.__game.scene.getScene('Game'), k = GBlinko.CONFIG.card.walletKinds.find(x => x.id === 'golden-giddy'); s.cardBook.showDetail(k, 1); });
      await p.waitForTimeout(3000);   // the card grows out of its tile (full front loading first), then turn it over at once (a tap does the same)
      await p.evaluate(() => { const v = window.__game.scene.getScene('Game').cardBook.viewer; if (v && !v.turned) v.flip(1); });
      await p.waitForTimeout(1800); await shot('viewer');   // before the viewer's idle timer puts the card back
      await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); s.cardBook.closeDetail(); s.cardBook.hide(); });
      await p.waitForTimeout(600);
      await p.evaluate(() => { const GB = GBlinko; GB.GiftReveal.show(Object.assign({ face: GB.sharedImages.cardGoldenGiddy, name: 'Golden Giddy', message: 'Test gift: Golden Giddy', from: 'From Giddy', isNew: true, ok: 'COLLECT', later: 'LATER', reduced: true }, GB.CardGifts.revealLook({ card: 'golden-giddy' }))); });
      await p.waitForTimeout(6000); await shot('award');
    } catch (e) { bad++; console.log(`FAIL ${label}-${w}: ${e.message}`); await shot('fail'); }
    await p.close();
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
