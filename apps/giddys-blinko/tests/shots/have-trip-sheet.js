// Pictures of the "Have Trip Sheet? Use it instead" dialogs at phone widths (side branch blinko-trip-sheet-code; CI only, needs playwright).
// usage: node tests/shots/have-trip-sheet.js <game url> <out dir>
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const w of [320, 360, 412]) {
    const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => window.GBlinko && GBlinko.EngineHost, null, { timeout: 20000 });
    for (const which of ['email', 'save', 'code']) {
      await p.evaluate(which => {
        document.querySelectorAll('[data-shot]').forEach(n => n.remove());
        const ui = GBlinko.EngineHost.domUi(() => null), A = GBlinko.EngineHost.TRIP_SHEET_ALT;
        if (which === 'email') ui.prompt({ title: 'Sign in with email', body: 'Type your email address. We send you a 6-digit code. Kids: ask a parent to use their email.', placeholder: 'you@example.com', ok: 'SEND CODE', email: true, alt: A });
        if (which === 'save') ui.confirm({ alt: A, title: 'Save your progress', body: 'Add your email so your points and cards stay safe if this phone is lost or changed. It is optional, and you can keep playing without it. Kids: ask a parent to use their email.', ok: 'SAVE MY PROGRESS', cancel: 'NOT NOW' });
        if (which === 'code') ui.prompt({ title: 'Sign in with Trip Sheet', body: 'In Trip Sheet, open Giddy\u2019s points and tap Show a sign-in code under Linked apps. Type that 6-character code here.', placeholder: 'ABC-123', ok: 'SIGN IN' });
      }, which);
      await p.waitForTimeout(700);
      const m = await p.evaluate(() => {
        const btns = [...document.querySelectorAll('button')].filter(x => /HAVE TRIP SHEET|SEND CODE|SAVE MY PROGRESS|SIGN IN/.test(x.textContent));
        const r = btns.map(x => x.getBoundingClientRect());
        return { over: r.some(x => x.right > innerWidth + 0.5 || x.left < -0.5), alt: btns.some(x => /HAVE TRIP SHEET/.test(x.textContent)), scroll: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      const ok = !m.over && !m.scroll && (which === 'code' || m.alt);
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${which} ${w}px: alt ${m.alt}, outside ${m.over}, page wider ${m.scroll}`);
      await p.screenshot({ path: `${out}/${which}-${w}.png` });
      await p.keyboard.press('Escape').catch(() => {});
      await p.reload();
      await p.waitForFunction(() => window.GBlinko && GBlinko.EngineHost, null, { timeout: 20000 });
    }
    await p.close();
  }
  await b.close(); console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
