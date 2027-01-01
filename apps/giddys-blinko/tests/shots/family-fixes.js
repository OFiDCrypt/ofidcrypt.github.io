// Before and after pictures of three family fixes (Jan 1 2027) at 412 px, the family version turned on as familyMode.js loads:
// 1 the home screen (the crane under the trophy goes), 2 MY EMAIL SIGN-IN's question, 3 the new "Confirm your email" window (after only),
// 4 the delete page's email and reported-answers lines. CI only (needs playwright); no server is called.
// usage: node tests/shots/family-fixes.js <before base url> <after base url> <out dir>
const { chromium } = require('playwright');
const [before, after, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
  for (const [tag, base] of [['before', before], ['after', after]]) {
    const p = await b.newPage({ viewport: { width: 412, height: 800 }, deviceScaleFactor: 2 });
    await p.addInitScript(() => {
      const t = {};
      window.GBlinko = new Proxy(t, { set(o, k, v) { o[k] = v; if (k === 'Family' && v && v.turnOn) v.turnOn(); return true; } });
      let P;
      Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) {
        if (v && v.Game && !v.Game.__wrapped) { const G = v.Game; const W = function (c) { const g = new G(c); window.__game = g; return g; }; W.prototype = G.prototype; W.__wrapped = true; v.Game = W; }
        P = v; } });
    });
    const errors = []; p.on('pageerror', e => errors.push(String(e && e.message || e)));
    await p.goto(base + '/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => { const g = window.__game; const s = g && g.scene && g.scene.getScene && g.scene.getScene('Game'); return s && s.state === 'menu'; }, null, { timeout: 40000 });
    await p.waitForTimeout(1500);
    const crane = await p.evaluate(() => { const s = window.__game.scene.getScene('Game'); return !!(s.menu && s.menu.topBar && s.menu.topBar.builder); });
    check(tag === 'before' ? crane : !crane, `${tag}: crane ${crane ? 'shown' : 'gone'} in the family version`);
    await p.screenshot({ path: `${out}/1-home-${tag}.png` });

    const c = await p.evaluate(() => { const c = window.GBlinko.DataChoices.CHOICES.find(x => x.id === 'email'); return { title: c.title, body: c.body, ok: c.ok }; });
    await p.evaluate(c => { const ui = window.GBlinko.EngineHost.domUi(() => null); ui.confirm({ title: c.title, body: c.body, ok: c.ok, cancel: 'KEEP IT' }); }, c);
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/2-email-question-${tag}.png` });
    await p.evaluate(() => document.querySelectorAll('[role=dialog]').forEach(d => d.remove()));
    if (tag === 'after') {
      await p.evaluate(() => { const ui = window.GBlinko.EngineHost.domUi(() => null); ui.prompt({ title: 'Confirm your email', body: 'Type the email on this account. We send you a code to make sure it\u2019s yours.', placeholder: 'you@example.com', ok: 'SEND CODE', email: true }); });
      await p.waitForTimeout(800);
      await p.screenshot({ path: `${out}/3-confirm-email-after.png` });
      await p.evaluate(() => document.querySelectorAll('[role=dialog]').forEach(d => d.remove()));
    }
    console.log(errors.length ? `${tag} page errors: ${errors.slice(0, 3).join(' | ')}` : `${tag}: no page errors`);
    await p.close();

    const d = await b.newPage({ viewport: { width: 412, height: 800 }, deviceScaleFactor: 2 });
    await d.goto(base + '/delete-account.html', { waitUntil: 'load' });
    for (const [n, words] of [['4-page-email', 'Your email sign-in:'], ['5-page-reported', 'Reported Ask Giddy answers:']]) {
      const li = d.locator('li', { hasText: words }).first();
      await li.scrollIntoViewIfNeeded();
      await li.screenshot({ path: `${out}/${n}-${tag}.png` });
    }
    await d.close();
  }
  await b.close();
  console.log(bad ? `${bad} failed` : 'all ok');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
