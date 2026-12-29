// Frames of the Cash Wheel turning, before and after the still outer edge (pictures-only branch cash-wheel-rim-shots; never merge).
const { chromium } = require('playwright');
const [, , name, base, out] = process.argv;
(async () => {
  const b = await chromium.launch();
  for (const w of [412, 320]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
    await p.route(/recaptcha|gstatic|google/, (r) => r.abort());
    await p.goto(base + '/cashlinks.html', { waitUntil: 'load' });
    await p.waitForTimeout(1500);
    const box = await p.$('#spin-wheel-container');
    for (const deg of [0, 12, 24, 36]) {
      await p.evaluate((d) => { const el = document.getElementById('wheel'); el.style.transition = 'none'; el.style.transform = `rotate(${d}deg)`; }, deg);
      await p.waitForTimeout(150);
      await box.screenshot({ path: `${out}/${name}-${w}-${String(deg).padStart(2, '0')}.png` });
    }
    console.log('ok', name, w);
    await p.close();
  }
  await b.close();
})();
