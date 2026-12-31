// Pictures of the family version (src/familyMode.js, Dec 30) at 320 and 412 px: Ask Giddy's greeting and REPORT, DELETE SOME DATA in the
// Account drawer and its list, a card swap with no names, Giddy Drop's first window, its board and its end, and the two coins.
// CI only (needs playwright); the engine and the chat server are not called: windows are opened with the words the game uses, and the
// family version is turned on as familyMode.js loads (as mobile/native/family-build.js does in the app).
// usage: node tests/shots/family.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
const dropUrl = url.replace(/index\.html.*$/, 'plinko/drop.html');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
  for (const w of [320, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      // the family version on, as the app's build does: the moment familyMode.js sets GB.Family
      const t = {};
      window.GBlinko = new Proxy(t, { set(o, k, v) { o[k] = v; if (k === 'Family' && v && v.turnOn) v.turnOn(); return true; } });
      let P;
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    const errors = []; p.on('pageerror', e => errors.push(String(e && e.stack || e && e.message || e)));
    p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await p.goto(url, { waitUntil: 'load' });
    try {
      await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu'; }, null, { timeout: 40000 });
    } catch (e) {
      console.log(`FAIL ${w}px the game didn't reach its menu. Page errors: ${errors.slice(0, 5).join(' || ') || 'none'}`);
      await p.screenshot({ path: `${out}/0-stuck-${w}.png` });
      throw e;
    }
    await p.waitForTimeout(1200);
    check(await p.evaluate(() => window.GBlinko.Family.on() && window.GBlinko.CONFIG.chat.place === 'blinko-family'), `${w}px family version on`);

    // 1. Ask Giddy: the family greeting, one question and answer, and REPORT under the answer
    await p.evaluate(() => {
      const s = window.__game.scene.getScene('Game'), chat = s.chatPanel();
      chat.talk.checkService = async () => 'online';
      chat.talk.said.push({ who: 'me', text: 'How do I win?' }, { who: 'giddy', text: 'Catch 30 balls before your lives run out. Crates give extra lives!', links: [] });
      chat.open(s.theme, {});
    });
    await p.waitForTimeout(1800);
    await p.screenshot({ path: `${out}/1-ask-giddy-report-${w}.png` });
    check(await p.evaluate(() => { const c = window.__game.scene.getScene('Game').chat; return c.family === true && c.talk.words.hello === window.GBlinko.Family.WORDS.chatHello; }), `${w}px Ask Giddy family greeting and REPORT`);
    await p.evaluate(() => { const c = window.__game.scene.getScene('Game').chat; c.close ? c.close() : null; });
    await p.waitForTimeout(800);

    // 2. the Account drawer, signed in: DELETE SOME DATA above DELETE ACCOUNT
    await p.evaluate(() => {
      const s = window.__game.scene.getScene('Game');
      s.bridge.setProfile({ id: 'p1', name: 'Madden', level: 3, points: 4200, canLink: true, canDelete: true, canDeleteSome: true, emailSignedIn: true, cards: { laine: 1 } });
      s.account.show(s.theme);
    });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { const a = window.__game.scene.getScene('Game').account; if (a.drawer && a.drawer.scrollTo) a.drawer.scrollTo(a.drawer.maxScroll || 0); });
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/2-account-delete-some-data-${w}.png` });
    await p.evaluate(() => { const a = window.__game.scene.getScene('Game').account; a.close ? a.close() : null; });
    await p.waitForTimeout(700);

    // 3. to 5. windows the game opens: the DELETE SOME DATA list, one choice's question, a card swap with no names
    const shots = [
      ['3-delete-some-data-list', "GB.DataChoices.create({ request: async () => ({}), ui, profile: () => ({ emailSignedIn: true }) }).open()"],
      ['4-delete-name-question', "const c = GB.DataChoices.CHOICES[0]; ui.confirm({ title: c.title, body: c.body, ok: c.ok, cancel: 'KEEP IT' })"],
      ['5-swap-first-question', "ui.confirm(GB.CardSwaps.startWords('King Laine'))"],
      ['6-swap-no-names', "const card = (id, n, c) => ({ name: n, imageUrl: GB.CardGifts.pictureOf({ card: id }), copy: GB.CardSwaps.WORDS.copyLine(c) }); ui.swap(Object.assign(GB.CardSwaps.WORDS.review(GB.CardSwaps.themOf({ name: 'Tiffany' })), { give: card('laine', 'King Laine', 9), get: card('bahbreh', 'Bahbreh', 2) }))"],
    ];
    for (const [name, code] of shots) {
      await p.evaluate(c => { document.querySelectorAll('[role=dialog]').forEach(d => d.remove()); const GB = window.GBlinko, ui = GB.EngineHost.domUi(() => null); new Function('GB', 'ui', c)(GB, ui); }, code);
      await p.waitForTimeout(900);
      // the window fits the screen (no side or bottom cut off)
      const fit = await p.evaluate(() => { const d = document.querySelector('[role=dialog] > div'); const r = d && d.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight } : null; });
      check(!!fit && fit.left >= 0 && fit.right <= fit.vw && fit.bottom <= fit.vh, `${w}px ${name}: ${JSON.stringify(fit)}`);
      await p.screenshot({ path: `${out}/${name}-${w}.png` });
      await p.evaluate(() => document.querySelectorAll('[role=dialog]').forEach(d => d.remove()));
    }
    // 7. Giddy Drop's first window (the bonus round in the family version)
    await p.evaluate(() => { window.GBlinko.PlinkoBonus.show({ seed: 7 }); });
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/7-giddy-drop-first-window-${w}.png` });
    check(await p.evaluate(() => /Giddy Drop/.test(document.querySelector('.gb-pkb-card h2') ? document.querySelector('.gb-pkb-card h2').textContent : '')), `${w}px Giddy Drop window`);
    console.log(errors.length ? `page errors at ${w}px: ${errors.slice(0, 3).join(' | ')}` : `no page errors at ${w}px`);
    await p.close();

    // 8. and 9. the Giddy Drop board, mid-drop and at the end
    const d = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    const derr = []; d.on('pageerror', e => derr.push(String(e && e.stack || e))); d.on('console', m => { if (m.type() === 'error') derr.push('console: ' + m.text()); });
    await d.goto(dropUrl, { waitUntil: 'load' });
    await d.waitForTimeout(1500);
    await d.mouse.click(w / 2, 300);
    await d.waitForTimeout(250);
    await d.screenshot({ path: `${out}/8-giddy-drop-board-${w}.png` });
    for (let i = 0; i < 3; i++) { await d.waitForTimeout(1800); await d.mouse.click(w / 2, 300); }
    await d.waitForTimeout(3200);
    await d.screenshot({ path: `${out}/9-giddy-drop-end-${w}.png` });
    check(await d.evaluate(() => !document.getElementById('end').hidden), `${w}px Giddy Drop end panel: ${await d.evaluate(() => JSON.stringify(window.GiddyDrop.state && window.GiddyDrop.state()))} ${derr.slice(0, 3).join(' || ')}`);
    await d.close();
  }
  // 10. the two family coins, side by side
  const c = await b.newPage({ viewport: { width: 420, height: 220 }, deviceScaleFactor: 2 });
  await c.setContent(`<body style="margin:0;background:#1a0f2e;display:flex;gap:24px;align-items:center;justify-content:center;height:220px">
    <img src="${url.replace(/index\.html.*$/, 'assets/shared/coins/family/coin_gold.webp')}" width="160"><img src="${url.replace(/index\.html.*$/, 'assets/shared/coins/family/coin_silver.webp')}" width="160"></body>`);
  await c.waitForTimeout(600);
  await c.screenshot({ path: `${out}/10-family-coins.png` });
  await b.close();
  console.log(bad ? `${bad} failed` : 'all ok');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
