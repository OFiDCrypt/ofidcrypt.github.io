// Daily Wheel sheet on the emulator (branch-only check, shop-daily-wheel-shots.yml): through the debug WebView's DevTools, checks
// that nothing opened for a phone with no account, opens the preview sheet (a guest's practice wheel, nothing paid), and presses its
// practice button.   node wheel-cdp.js <devtools port> <step: before|open|spin|after>
'use strict';
const [port = '9333', step = 'before'] = process.argv.slice(2);
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /shop\.html|localhost\/?$/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('FAIL cdp: no page'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const state = () => ev(`(() => { const s = document.getElementById('daily-wheel'), b = s && s.querySelector('.lqw-actions button');
    return { url: location.pathname, script: !!document.querySelector('script[src="/native/daily-wheel.js"]'), hook: !!window.GiddysShopDailyWheel,
      sheet: !!s, open: !!(s && s.classList.contains('is-open')), locked: !!(window.LiquidityPageLock && LiquidityPageLock.isLocked()),
      wedges: s ? s.querySelectorAll('.lqw-wheelbox svg path, .lqw-wheelbox svg [data-seg]').length : 0, button: b ? b.textContent.trim() : null,
      result: s ? (s.querySelector('.lqw-result') || {}).textContent : null, account: !!(window.GiddysShopPoints && GiddysShopPoints.hasAccount()) }; })()`);
  if (step === 'before') for (let i = 0; i < 60 && (await ev('!!(window.LiquidityPageLock && LiquidityPageLock.isLocked())')); i++) await new Promise((r) => setTimeout(r, 1000));   // the intro video holds the lock
  // Test only: a sheet the shop already has (the cart), to tell an emulator stop from a wheel problem.
  if (step === 'control') { await ev(`import('/liquidity/store/sheets.js').then((m) => m.openSheet('cart'))`); await new Promise((r) => setTimeout(r, 3000)); console.log('control cart open', await ev(`document.getElementById('cart').classList.contains('is-open')`)); await ev(`import('/liquidity/store/sheets.js').then((m) => m.closeSheet())`); await new Promise((r) => setTimeout(r, 1500)); }
  if (step === 'parts') { console.log('parts', await ev(`Promise.all(['/liquidity/wheel/wheel.js','/liquidity/wheel/reel.js','/liquidity/wheel/wheel-play.js'].map((u) => new Promise((ok) => { const e = document.createElement('script'); e.src = u; e.onload = () => ok(u + ' ok'); e.onerror = () => ok(u + ' error'); document.head.appendChild(e); }))).then((a) => a.join(', '))`)); await new Promise((r) => setTimeout(r, 2000)); }
  // Test only: the same sheet with the 3D tilt, rim mask and will-change turned off, to see which part the emulator can't draw.
  if (step === 'flat') await ev(`(() => { const st = document.createElement('style'); st.id = 'flat-test';
    st.textContent = '.lqw-tilt,.lqr-drum{transform-style:flat!important}.lqw-tilt{transform:none!important}.lqw,.lqr{perspective:none!important}.lqw-face,.lqr-drum{will-change:auto!important}.lqw-rim{-webkit-mask:none!important;mask:none!important}';
    document.head.appendChild(st); })()`);
  if (step === 'flat') await ev('window.GiddysShopDailyWheel.preview()').then(() => new Promise((r) => setTimeout(r, 2500)));
  if (step === 'unflat') await ev(`document.getElementById('flat-test').remove()`).then(() => new Promise((r) => setTimeout(r, 2500)));
  if (step === 'open') await ev('window.GiddysShopDailyWheel.preview()').then(() => new Promise((r) => setTimeout(r, 2500)));
  if (step === 'spin') await ev(`document.querySelector('#daily-wheel .lqw-actions button').click()`);
  const st = await state();
  console.log('cdp', step, JSON.stringify(st));
  if (step === 'before') console.log(!st.sheet && st.hook && !st.account ? 'ok android: no account, nothing opened on app open' : 'FAIL android: before');
  if (step === 'open' || step === 'flat' || step === 'unflat') console.log(st.open && st.locked && st.wedges > 0 ? 'ok android: the sheet opens with the wheel and locks the page' : 'FAIL android: sheet not open');
  if (step === 'after') console.log(st.result ? 'ok android: practice spin shows a result' : 'FAIL android: no result after the practice spin');
  ws.close();
})().catch((e) => console.log('FAIL cdp error', e.message));
