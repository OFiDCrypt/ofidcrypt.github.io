// Pictures of the Account drawer's "Only on this phone" line at phone widths (side branch blinko-lasting-cards; CI only, needs playwright).
// usage: node tests/shots/phone-only-cards.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of [320, 360, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      localStorage.setItem('gb_cards', JSON.stringify({ bahbreh: 2, armoured: 1, laine: 1, 'hero-tokin-junior': 1 }));
      let P;   // catch the Phaser.Game the page makes, so the shot can open the drawer
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu' && s.account; }, null, { timeout: 40000 });
    await p.waitForTimeout(1500);
    const m = await p.evaluate(() => {
      const s = window.__game.scene.getScene('Game');
      s.bridge.setProfile({ id: 'p1', name: 'Pat', level: 3, points: 4200, canLink: true, canDelete: true, canShare: true, cards: { bahbreh: 1, 'hero-tokin-junior': 1 } });
      const said = []; const orig = s.account.say.bind(s.account);
      s.account.say = (x, y, t, o) => { const r = orig(x, y, t, o); if (String(t).startsWith('Only on this phone')) said.push(r); return r; };
      s.openDrawerScreen('profile');
      return true;
    });
    await p.waitForTimeout(1200);
    // scroll the drawer down to the Cards card
    const found = await p.evaluate(() => {
      const s = window.__game.scene.getScene('Game'), a = s.account;
      const t = (a.parts || []).concat(a.content ? a.content.list || [] : []).find(x => x && x.text && /^Only on this phone/.test(x.text));
      const all = []; const walk = o => { if (!o) return; if (o.text && /^Only on this phone/.test(o.text)) all.push(o); (o.list || []).forEach(walk); };
      s.children.list.forEach(walk);
      const hit = t || all[0];
      if (!hit) return { ok: false };
      if (s.drawers && s.drawers.wheel) s.drawers.wheel(5000);   // to the bottom of the drawer, where the Cards card is
      const bounds = hit.getBounds ? hit.getBounds() : null;
      return { ok: true, text: hit.text, right: bounds ? bounds.right : null, width: s.scale.width };
    });
    await p.waitForTimeout(800);
    const ok = found.ok && (found.right === null || found.right <= found.width + 1);
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}px: ${JSON.stringify(found)}`);
    await p.screenshot({ path: `${out}/account-${w}.png` });
    await p.close();
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
