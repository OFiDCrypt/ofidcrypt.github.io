// Pictures of the theme store's first screen, App look section and Card backs section at phone widths (side branch blinko-app-look; CI only, needs playwright).
// usage: node tests/shots/app-look.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
const LINKED = ['trip-sheet/original', 'trip-sheet/liquidity'];   // what the points engine opens for an account linked to Trip Sheet
const SHOTS = [
  { name: '1-first-screen', linked: false, look: 'legacy', view: 'home' },
  { name: '2-app-look-not-linked', linked: false, look: 'legacy', view: 'look' },
  { name: '3-app-look-linked', linked: true, look: 'legacy', view: 'look' },
  { name: '4-app-look-trip-sheet-in-use', linked: true, look: 'liquidity', view: 'look' },
  { name: '5-first-screen-trip-sheet-look', linked: true, look: 'liquidity', view: 'home', selected: 'trip-sheet/original' },
  { name: '6-card-backs-classic', linked: false, look: 'legacy', view: 'cards', tab: 0 },
  { name: '7-card-backs-partner-linked', linked: true, look: 'legacy', view: 'cards', tab: 1 },
];
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of [320, 360, 412]) {
    for (const s of SHOTS) {
      const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
      await p.addInitScript(() => {
        let P;   // catch the Phaser.Game the page makes, so the shot can open the drawer
        Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
          if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
          P = v; } });
      });
      await p.goto(url, { waitUntil: 'load' });
      await p.waitForFunction(() => { const g = window.__game; const sc = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return sc && sc.state === 'menu' && sc.themeStore; }, null, { timeout: 40000 });
      await p.waitForTimeout(1200);
      await p.evaluate(() => document.querySelectorAll('.gbsp').forEach(n => n.remove()));   // the Liquidity UX Games intro, still over the game
      const m = await p.evaluate(({ s, LINKED }) => {
        const sc = window.__game.scene.getScene('Game'), br = sc.bridge;
        br.setThemes({ unlocked: s.linked ? LINKED : [], prices: { 'trip-sheet/liquidity': 5000, 'trip-sheet/bronze': 5000, 'trip-sheet/ocean': 5000, 'trip-sheet/emerald': 5000, 'trip-sheet/rose': 5000, 'trip-sheet/violet': 5000, 'trip-sheet/ember': 5000, 'trip-sheet/graphite': 5000, 'trip-sheet/original': 5000, 'classic/royal-violet': 5000, 'classic/lagoon': 5000, 'classic/sunset': 5000, 'classic/emerald': 5000, 'classic/candy': 5000, 'classic/rose-gold': 5000, 'classic/aurora': 5000, 'classic/solar': 5000 }, selected: s.selected || 'classic/original' });
        br.setMenuLook(s.look);
        br.setThemes = () => {};   // the picture shows this state: a late answer from the live points server must not change it
        sc.openDrawerScreen('themes');
        const st = sc.themeStore;
        if (s.view !== 'home') st.show(s.view, s.tab);
        // every word on the page stays inside the drawer
        const W = st.cw, words = []; const walk = o => { if (!o) return; if (typeof o.text === 'string' && o.visible !== false && o.text) words.push(o); (o.list || []).forEach(walk); };
        walk(st.layer);
        const over = words.filter(t => t.width > W + 1).map(t => t.text);
        return { view: st.view, words: words.length, over };
      }, { s, LINKED });
      await p.waitForTimeout(1400);   // the drawer slides in and the page glides
      const ok = m.view === s.view && !m.over.length;
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${s.name} ${w}px: view ${m.view}, ${m.words} lines${m.over.length ? ', too wide: ' + m.over.join(' | ') : ''}`);
      await p.screenshot({ path: `${out}/${s.name}-${w}.png` });
      await p.close();
    }
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
