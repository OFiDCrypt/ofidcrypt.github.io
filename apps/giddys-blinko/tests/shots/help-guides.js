// Pictures of Help's How to play page with the Quick guides row, at phone widths, in Blinko's look and Trip Sheet's look
// (branch blinko-help-guides-shots only, never merged; CI only, needs playwright).   usage: node tests/shots/help-guides.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const look of ['legacy', 'liquidity']) for (const w of [320, 360, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 1100 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      let P;   // catch the Phaser.Game the page makes, so the shot can open the drawer
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    p.on('pageerror', e => console.log(`pageerror ${look} ${w} ${e.message}`));
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const sc = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return sc && sc.state === 'menu' && sc.helpScreen; }, null, { timeout: 40000 });
    await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelectorAll('.gbsp').forEach(n => n.remove()));   // the Liquidity UX Games intro, still over the game
    const m = await p.evaluate(look => {
      const sc = window.__game.scene.getScene('Game');
      if (sc.bridge && sc.bridge.setMenuLook) sc.bridge.setMenuLook(look);
      sc.openDrawerScreen('help');
      const h = sc.helpScreen, row = h.guidesRow;
      if (!row) return { row: false };
      h.drawer.scrollTo(1e6);   // scrolled to the bottom, so the row shows in the picture
      const texts = []; const walk = o => { if (!o) return; if (typeof o.text === 'string' && o.text) texts.push(o); (o.list || []).forEach(walk); }; walk(row);
      const label = t => texts.find(x => x.text === t);
      const one = label('1 MINUTE'), five = label('5 MINUTES');
      const btnW = (h.cw - 2 * h.u(12) - h.u(8)) / 2, room = btnW - 2 * h.u(14);
      return { row: true, cw: h.cw, btnW, room, one: one && one.width, five: five && five.width, over: texts.filter(t => t.width > h.cw + 1).map(t => t.text) };
    }, look);
    await p.waitForTimeout(1500);   // the drawer slides in and the page glides
    const ok = m.row && m.one <= m.room + 0.5 && m.five <= m.room + 0.5 && !m.over.length;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${look} ${w}px: ${JSON.stringify(m)}`);
    await p.screenshot({ path: `${out}/help-${look}-${w}.png` });
    await p.close();
  }
  await b.close(); console.log('bad ' + bad);
})();
