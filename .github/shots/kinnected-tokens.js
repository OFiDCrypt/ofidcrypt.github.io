// Checks and pictures for the Kinnected token library, the swap sheet's Show all switch and the token-name ticker.
// Side branch kinnected-tokens only. Run by .github/workflows/kinnected-tokens-shots.yml:  node kinnected-tokens.js <url> <out dir>
const { chromium } = require('playwright');
const [base, out] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = (ok, what) => console.log(`${ok ? 'ok' : 'FAIL'} ${what}`);

(async () => {
  const browser = await chromium.launch();
  for (const width of [390, 320]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base + '/wallet.html', { waitUntil: 'load' });
    await sleep(2500);
    report(errors.length === 0, `${width}px no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);

    // The library: 15 rows under ONE KIN, opened by its header; every coin fades in
    const rows = await p.$$eval('#kinnected-content .trow', (r) => r.map((x) => x.id.replace('card-', '')));
    report(rows.length === 15, `${width}px Kinnected tokens: ${rows.length} rows (${rows.join(' ')})`);
    const order = await p.$$eval('section.group .ghead h2', (h) => h.map((x) => x.textContent.trim()));
    report(order.indexOf('Kinnected tokens') === order.indexOf('ONE KIN community') + 1, `${width}px Kinnected tokens sits right under ONE KIN community (${order.join(' > ')})`);
    await p.click('#kinnected-header');
    await sleep(900);
    await p.evaluate(() => document.getElementById('kinnected-header').scrollIntoView({ block: 'start' }));
    await p.waitForFunction(() => [...document.querySelectorAll('#kinnected-content img[data-fade]')].every((i) => i.classList.contains('is-ready')), null, { timeout: 8000 }).catch(() => {});
    const coins = await p.$$eval('#kinnected-content img[data-fade]', (imgs) => imgs.map((i) => ({ ok: i.classList.contains('is-ready'), id: i.closest('.trow').id })));
    const missing = coins.filter((c) => !c.ok).map((c) => c.id);
    report(missing.length === 0, `${width}px every library coin loaded and faded in${missing.length ? ' (not yet: ' + missing.join(', ') + ')' : ''}`);
    await p.screenshot({ path: `${out}/${width}-library.png` });

    const lists = () => p.evaluate(() => {
      const s = document.getElementById('swapFrom');
      return { groups: [...s.querySelectorAll('optgroup')].map((g) => g.label), options: [...s.options].map((o) => o.value),
        checked: document.getElementById('swapShowAll').getAttribute('aria-checked'), disabled: document.getElementById('swapShowAll').getAttribute('aria-disabled'),
        names: [document.getElementById('swapFromName').textContent, document.getElementById('swapToName').textContent],
        values: [s.value, document.getElementById('swapTo').value] };
    });


    // A picture of the From list as it opens (a native list can't be photographed, so it is drawn open in place)
    const showList = async (name) => {
      await p.evaluate(() => {
        const s = document.getElementById('swapFrom');
        s.dataset.preview = s.getAttribute('style') || '';
        s.size = Math.min(16, s.options.length + s.querySelectorAll('optgroup').length);
        s.style.cssText = 'color: var(--ink); position: fixed; left: 16px; right: 16px; top: 60px; max-height: 78vh; z-index: 99; background: var(--surface-strong); border: 2px solid var(--line); border-radius: 14px; padding: 8px; font: 700 15px/1.6 var(--font); background-image: none';
      });
      await sleep(200);
      await p.screenshot({ path: `${out}/${width}-${name}.png` });
      await p.evaluate(() => { const s = document.getElementById('swapFrom'); s.size = 0; s.removeAttribute('size'); s.setAttribute('style', s.dataset.preview); });
    };

    // A ONE KIN row's Swap: its own lists (ONE KIN and Worldwide), no headings, Show all off
    await p.evaluate(() => openSwap('ONE', 'SOL'));
    await sleep(700);
    let l = await lists();
    report(l.checked === 'false' && l.disabled === 'false' && l.groups.length === 0 && l.options.join(' ') === 'SOL USDC ONE KIN DOBBY MYLO DUNO CPT SINU', `${width}px ONE's Swap: own lists only, Show all off (${l.options.join(' ')})`);
    report(l.names.join('|') === 'ONE|SOL' && l.values.join('|') === 'ONE|SOL', `${width}px tile names match the pair (${l.names.join(' / ')})`);
    await p.screenshot({ path: `${out}/${width}-swap-own-lists.png` });
    await showList('list-one-default');

    // Show all on: every token under four headings, in order
    await p.click('#swapShowAll');
    await sleep(400);
    l = await lists();
    report(l.checked === 'true' && l.groups.join('|') === 'Giddy Money|Worldwide|ONE KIN tokens|Kinnected tokens' && l.options.length === 27, `${width}px Show all on: ${l.groups.join(', ')} (${l.options.length} tokens)`);
    await p.screenshot({ path: `${out}/${width}-swap-show-all.png` });
    await showList('list-show-all');
    await p.click('#swapShowAll');
    await sleep(300);
    l = await lists();
    report(l.checked === 'false' && l.groups.length === 0, `${width}px Show all back off`);
    await p.evaluate(() => closeSwapSheet());


    // A Kinnected row's Swap: its own lists (Kinnected and Worldwide)
    await p.evaluate(() => openSwap('RENDER', 'SOL'));
    await sleep(700);
    l = await lists();
    report(l.checked === 'false' && l.groups.length === 0 && l.options.includes('RENDER') && l.options.includes('SOL') && l.options.length === 17, `${width}px RENDER's Swap: Kinnected and Worldwide only (${l.options.length} tokens)`);
    await p.screenshot({ path: `${out}/${width}-swap-kinnected-default.png` });
    await showList('list-kinnected-default');
    await p.evaluate(() => closeSwapSheet());

    // Lock value: Giddy Money only
    await p.evaluate(() => openSwap('EXPB', 'GIDDY'));
    await sleep(600);
    l = await lists();
    report(l.options.join(' ') === 'EXPB GIDDY CADG', `${width}px Lock value lists Giddy Money only (${l.options.join(' ')})`);
    await p.screenshot({ path: `${out}/${width}-swap-lock-value.png` });
    await showList('list-lock-default');
    await p.evaluate(() => closeSwapSheet());

    // The main Swap button: Show all on and greyed out; a tap changes nothing
    await p.evaluate(() => document.querySelector('.quick button[onclick*="all: true"]').click());
    await sleep(600);
    l = await lists();
    await p.click('#swapShowAll', { force: true });   // greyed out (aria-disabled): a real tap still lands on it
    await sleep(300);
    const after = await lists();
    report(l.checked === 'true' && l.disabled === 'true' && after.checked === 'true' && after.groups.length === 4, `${width}px main Swap: Show all on and greyed out, a tap leaves it on`);
    await p.screenshot({ path: `${out}/${width}-swap-main-menu.png` });
    await showList('list-main-swap');

    // Long names: the tile cuts a long one off, so it scrolls; a short one stays still
    await p.evaluate(() => { const s = document.getElementById('swapFrom'); s.value = 'JITOSOL'; s.dispatchEvent(new Event('change')); });
    await sleep(700);
    await p.evaluate(() => { const s = document.getElementById('swapTo'); s.value = 'RENDER'; s.dispatchEvent(new Event('change')); });
    await sleep(800);
    const tick = await p.evaluate(() => ['swapFromName', 'swapToName'].map((id) => { const b = document.getElementById(id); return { id, cut: b.scrollWidth > b.clientWidth + 2, ticking: b.classList.contains('is-ticking'), anim: b.firstElementChild?.getAnimations().length || 0, text: b.textContent }; }));
    for (const t of tick) report(t.cut === t.ticking && (t.ticking ? t.anim === 1 : t.anim === 0), `${width}px ${t.text}: ${t.cut ? 'cut off, scrolls' : 'fits, stays still'}`);
    await p.screenshot({ path: `${out}/${width}-swap-long-names-a.png` });
    await sleep(1600);
    await p.screenshot({ path: `${out}/${width}-swap-long-names-b.png` });
    await p.evaluate(() => closeSwapSheet());


    // Every token, once picked in From, shows its coin on the tile (in the app only eXPB, GIDDY and CADG did)
    await p.evaluate(() => openSwap('SOL', 'EXPB', { all: true }));
    await sleep(600);
    const syms = await p.$$eval('#swapFrom option', (o) => o.map((x) => x.value));
    const noCoin = [];
    for (const sym of syms) {
      await p.evaluate((v) => { const s = document.getElementById('swapFrom'); s.value = v; s.dispatchEvent(new Event('change')); }, sym);
      const ok = await p.waitForFunction((v) => { const i = document.getElementById('swapFromLogo'); return document.getElementById('swapFrom').value === v && !i.hidden && i.complete && i.naturalWidth > 0 && i.getAttribute('src'); }, sym, { timeout: 6000 }).then(() => true, () => false);
      if (!ok) noCoin.push(sym);
    }
    report(noCoin.length === 0, `${width}px every picked token shows its coin on the tile (${syms.length - noCoin.length}/${syms.length}${noCoin.length ? '; missing: ' + noCoin.join(' ') : ''})`);
    await p.evaluate(() => closeSwapSheet());

    // Ask Giddy: opened from the lower nav, then swiped down to close. The drawer keeps moving down every frame after the
    // finger lifts (no stall), and the chat button's purple is still there while it slides and gone once it is down.
    const chat = await p.$('.tabs a[data-ask-giddy]');
    if (chat) {
      await chat.click();
      await sleep(700);
      const lit = await p.evaluate(() => getComputedStyle(document.querySelector('.tabs a[data-ask-giddy]'), '::before').opacity);
      report(Number(lit) > 0.95, `${width}px chat button lit while Ask Giddy is open (opacity ${lit})`);
      const track = await p.evaluate(async () => {
        const d = document.querySelector('.tabs-drawer.askg'), line = d.querySelector('.tabs-drawer-line'), r = line.getBoundingClientRect();
        const x = r.left + r.width / 2, y0 = r.top + 2, id = 7;
        const ev = (type, y, t) => line.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
        ev('pointerdown', y0);
        for (let i = 1; i <= 8; i++) { await new Promise((r) => setTimeout(r, 16)); ev('pointermove', y0 + i * 18); }
        ev('pointerup', y0 + 8 * 18);
        const btn = document.querySelector('.tabs a[data-ask-giddy]');
        const ys = [], lits = [];
        for (let i = 0; i < 30; i++) { await new Promise((r) => requestAnimationFrame(r)); ys.push(d.getBoundingClientRect().top); lits.push(Number(getComputedStyle(btn, '::before').opacity)); }
        return { ys, lits, h: innerHeight };
      });
      const moving = track.ys.slice(0, 12);
      const stalls = moving.slice(1).filter((y, i) => y - moving[i] < 0.5 && moving[i] < track.h).length;
      report(stalls === 0, `${width}px swipe close keeps moving down after the finger lifts (frames that held still: ${stalls})`);
      report(track.lits[3] > 0.5 && track.lits[track.lits.length - 1] < 0.05, `${width}px chat button's purple stays while the drawer slides (${track.lits[3].toFixed(2)}) and is gone at the end (${track.lits[track.lits.length - 1].toFixed(2)})`);
    } else report(false, `${width}px no Ask Giddy button in the lower nav`);

    // The page background: one layer, as tall as the largest view from the start, so the first scroll can't resize it
    const bg = await p.evaluate(() => { const before = getComputedStyle(document.body, '::before'); const h0 = before.height; scrollTo(0, 400); const h1 = getComputedStyle(document.body, '::before').height; scrollTo(0, 0); return { h0, h1, pos: before.position, vh: innerHeight }; });
    report(bg.pos === 'fixed' && bg.h0 === bg.h1 && parseFloat(bg.h0) >= bg.vh, `${width}px page background fixed and the same height before and after scrolling (${bg.h0})`);
    await ctx.close();
  }

  // The wallpaper on the wallet, the shop and the leaderboard: the site's source pages, the built site (dist, as Cloudflare
  // serves it) and the app's copy (www from build-www.js, as the app carries it). Logs where the picture resolves and whether it loads.
  const wallpaper = async (label, root, page, width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: width < 900, hasTouch: width < 900, colorScheme: 'dark' });
    const p = await ctx.newPage();
    const loaded = [];
    p.on('response', (r) => { if (/space[^/]*\.webp/.test(r.url())) loaded.push(`${r.status()} ${r.url().replace(root, '')}`); });
    p.on('requestfailed', (r) => { if (/space[^/]*\.webp/.test(r.url())) loaded.push(`failed ${r.url().replace(root, '')}`); });
    await p.goto(root + '/' + page, { waitUntil: 'load' }); await sleep(2000);
    const img = await p.evaluate(() => (getComputedStyle(document.body, '::before').backgroundImage.match(/url\("?([^")]+)/) || [, 'none'])[1]);
    const wants = (label === 'app' || page === 'wallet.html') && width < 900;   // only the wallet and the app's Shop and Points
    const okLoad = wants ? loaded.some(l => l.startsWith('200')) : !loaded.length && img === 'none';
    console.log(`${okLoad ? 'ok' : 'FAIL'} wallpaper ${label} ${page} ${width}px: layer ${img.replace(root, '')} | loads ${loaded.join(', ') || 'nothing'}`);
    await p.screenshot({ path: `${out}/wallpaper-${label}-${page.replace('.html', '')}-${width}.png` });
    if (wants) {   // the picture stays where it is while the page scrolls
      const top = () => p.evaluate(() => { const b = getComputedStyle(document.body, '::before'); return b.position + ' ' + b.height; });
      const before = await top(); await p.mouse.wheel(0, 500); await sleep(600); const after = await top();
      console.log(`${before === after && before.startsWith('fixed') ? 'ok' : 'FAIL'} wallpaper still on scroll ${label} ${page}: ${before} -> ${after}`);
      await p.screenshot({ path: `${out}/wallpaper-${label}-${page.replace('.html', '')}-${width}-scrolled.png` });
    }
    await ctx.close();
  };
  for (const page of ['wallet.html', 'shop.html', 'cashlinks.html']) await wallpaper('source', base, page, 390);
  if (process.env.DIST_BASE) for (const page of ['wallet.html', 'shop.html']) await wallpaper('dist', process.env.DIST_BASE, page, 390);
  if (process.env.APP_BASE) for (const page of ['shop.html', 'points.html']) { await wallpaper('app', process.env.APP_BASE, page, 390); await wallpaper('app', process.env.APP_BASE, page, 1280); }
  await browser.close();
})();
