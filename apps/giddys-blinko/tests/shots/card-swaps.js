// Pictures of card swaps at 320 and 412 px. Step 1 (src/cardSwaps.js): SWAP under a card in the viewer, the first question, the swap code
// window, both cards before SWAP, and the result. Step 2 (src/offlineSwaps.js): QR codes. Step 3 (Dec 30): nearby by Bluetooth (the list of
// phones, the match code), and the card book's line while a swap waits for signal. CI only (needs playwright); the engine is not called: the windows are opened with the
// words the game uses. usage: node tests/shots/card-swaps.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of [320, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      localStorage.setItem('gb_cards', JSON.stringify({ laine: 1, bahbreh: 2 }));
      let P;
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    const errors = []; p.on('pageerror', e => errors.push(String(e && e.message || e)));
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu'; }, null, { timeout: 40000 });
    await p.waitForTimeout(1200);
    // 1. the card viewer with SWAP (the switch on for this pretend tester)
    await p.evaluate(() => {
      const GB = window.GBlinko, s = window.__game.scene.getScene('Game');
      GB.GameFeatures._set({ on: ['card-swaps'], tester: true });
      s.bridge.setProfile({ id: 'p1', name: 'Madden', level: 3, points: 4200, canLink: true, canDelete: true, cards: { laine: 1, bahbreh: 2 } });
      s.openCards();
    });
    await p.waitForFunction(() => { const b = window.__game.scene.getScene('Game').cardBook; return b && b.isOpen; }, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(1500);
    const opened = await p.evaluate(() => {
      const GB = window.GBlinko, b = window.__game.scene.getScene('Game').cardBook, kind = GB.CONFIG.card.kinds.find(k => k.id === 'laine');
      try { b.openViewer(kind, 1, null); return !!b.viewer; } catch (e) { return 'error: ' + e.message; }
    });
    console.log(`viewer opened: ${opened}`);
    await p.waitForTimeout(2500);   // the back with its countdown: SWAP shows while the card is small
    const btn = await p.evaluate(() => { const v = window.__game.scene.getScene('Game').cardBook.viewer; const t = v && (v.vaultParts || []).find(o => o.text); return t ? { text: t.text, x: Math.round(t.getBounds().centerX), y: Math.round(t.getBounds().centerY) } : null; });
    const okBtn = !!(btn && btn.text === 'SWAP');
    if (!okBtn) bad++;
    console.log(`${okBtn ? 'ok  ' : 'FAIL'} ${w}px viewer: ${JSON.stringify(btn)} ${errors.length ? 'page errors: ' + errors.slice(0, 3).join(' | ') : ''}`);
    await p.screenshot({ path: `${out}/1-viewer-swap-button-${w}.png` });
    // 2-5. the windows, one at a time, as the game opens them
    const steps = [
      ['2-first-question', "ui.confirm(W.start('King Laine'))"],
      ['3-swap-code', "ui.waiting(W.waitCode('K7PQ4M'))"],
      ['4-both-cards', "ui.swap(Object.assign(W.review('Tiffany'), { give: card('laine', 'King Laine', 9), get: card('bahbreh', 'Bahbreh', 2) }))"],
      ['5-waiting-for-yes', "ui.waiting(W.waitYes('Tiffany'))"],
      ['6-swapped', "ui.show(W.done('Bahbreh', 'Tiffany'))"],
      // step 2, offline: a code the size of a real offer (a public key in it), scanning, and the saved line
      ['7-offline-first-question', "ui.confirm(O.start('King Laine'))"],
      ['8-offline-my-code', "const code = GB.OfflineSwaps.pack({ t: 'o', id: 'swo_' + 'A'.repeat(16), until: Date.now() + 259200000, a: { player: 'p_' + 'x'.repeat(24), card: 'laine', copy: 9, name: 'Madden', key: 'M'.repeat(122) } }); ui.qr(Object.assign({}, O.offer, { svg: kcQR(code, { ecl: 'L' }).svg, copyText: code }))"],
      ['9-offline-scan', "ui.scan(O.scanAnswer)"],
      ['10-offline-saved', "ui.show(O.saved('Tiffany'))"],
      // step 3, nearby: the first question in the Play app, the list of phones (empty, then two found), the match code, the review with it
      ['11-nearby-first-question', "ui.confirm(O.nearby('King Laine'))"],
      ['12-nearby-looking', "ui.pick(Object.assign({}, O.finding, { items: [] }))"],
      ['13-nearby-found', "const l = ui.pick(Object.assign({}, O.finding, { items: [] })); setTimeout(() => l.update([{ id: '1', label: 'Tiffany' }, { id: '2', label: 'Sam' }]), 200)"],
      ['14-nearby-match-code', "ui.confirm(O.linked('Tiffany', 'K7PQ'))"],
      ['15-review-with-match-code', "ui.swap(Object.assign(O.review('Tiffany', 'K7PQ'), { give: card('laine', 'King Laine', 9), get: card('bahbreh', 'Bahbreh', 2) }))"],
      ['16-nearby-waiting', "ui.waiting(O.waitThem('Tiffany'))"],
    ];
    for (const [name, code] of steps) {
      await p.evaluate(code => {
        document.querySelectorAll('[role=dialog]').forEach(d => d.remove());
        const GB = window.GBlinko, ui = GB.EngineHost.domUi(() => null), W = GB.CardSwaps.WORDS, O = GB.OfflineSwaps.WORDS;
        const card = (id, n, copy) => ({ name: n, imageUrl: GB.CardGifts.pictureOf({ card: id }), copy: W.copyLine(copy) });
        new Function('ui', 'W', 'O', 'GB', 'card', code)(ui, W, O, GB, card);
      }, code);
      await p.waitForTimeout(900);
      const fit = await p.evaluate(() => { const d = document.querySelector('[role=dialog] > div'); const r = d && d.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight } : null; });
      const ok = !!fit && fit.left >= 0 && fit.right <= fit.vw && fit.bottom <= fit.vh;
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}px ${name}: ${JSON.stringify(fit)}`);
      await p.screenshot({ path: `${out}/${name}-${w}.png` });
    }
    // 17. the card book while a swap waits for signal: the line under the page number says so (the card isn't shown as yours yet)
    await p.evaluate(() => localStorage.setItem('giddys-blinko-swap-outbox', JSON.stringify([{ id: 'swo_shot', got: 'bahbreh', them: 'Tiffany' }])));
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu'; }, null, { timeout: 40000 });
    await p.waitForTimeout(1200);
    await p.waitForTimeout(4000);   // the Liquidity splash has gone
    await p.evaluate(() => window.__game.scene.getScene('Game').openCards());
    await p.waitForFunction(() => { const b = window.__game.scene.getScene('Game').cardBook; return b && b.isOpen; }, null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const line = await p.evaluate(() => window.GBlinko.OfflineSwaps.pendingLine());
    const okLine = line === 'Swap waiting for signal: Bahbreh from Tiffany';
    if (!okLine) bad++;
    console.log(`${okLine ? 'ok  ' : 'FAIL'} ${w}px 17-card-book-pending: ${line}`);
    await p.screenshot({ path: `${out}/17-card-book-pending-${w}.png` });
    await p.evaluate(() => localStorage.removeItem('giddys-blinko-swap-outbox'));
    await p.close();
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
