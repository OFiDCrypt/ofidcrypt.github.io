// Giddy's Shop app in the emulator (debug build), through the WebView's DevTools: fingerprint or face confirm (native/app-lock.js).
// Pictures-only branch shop-app-lock-shots; never merged.   node cdp-lock.js <devtools port> <step: settings | tap | close | send | away | state>
'use strict';
const port = process.argv[2] || '9222', step = process.argv[3] || 'state';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr, awaitPromise = true) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise })).result?.result?.value;
  const row = `[...document.querySelectorAll('section[aria-label="Fingerprint or face confirm"]')].pop()`;
  if (step === 'settings') {
    console.log('page', page.url);
    const v = await js(`(async () => {
      const brand = document.querySelector('[aria-controls="lq-side-left"]'); if (!brand) return { error: 'no menu button' };
      brand.click(); await new Promise((r) => setTimeout(r, 1200));
      const gear = document.querySelector('.gp-gear'); if (!gear) return { error: 'no gear' };
      gear.click(); await new Promise((r) => setTimeout(r, 1500));
      const box = ${row}; if (!box) return { error: 'no Security row', lock: !!window.LiquidityAppLock };
      box.scrollIntoView({ block: 'center' }); await new Promise((r) => setTimeout(r, 600));
      return { button: box.querySelector('button').textContent, disabled: box.querySelector('button').disabled, note: box.querySelector('p').textContent,
        label: box.previousElementSibling && box.previousElementSibling.textContent };
    })()`);
    console.log('cdp settings', JSON.stringify(v));
  } else if (step === 'tap') {
    console.log('cdp tap', JSON.stringify(await js(`(() => { const b = ${row}.querySelector('button'); b.click(); return b.textContent; })()`)));
  } else if (step === 'close') {
    console.log('cdp close', JSON.stringify(await js(`window.LiquiditySidePanel.closeAny()`)));
  } else if (step === 'send') {   // the same call the Send sheet makes before the wallet opens
    await js(`(window.__lockSend = window.LiquidityAppLock.confirm('Send 5 GIDDY').then((ok) => (window.__lockSent = ok)), 'asked')`, false);
    console.log('cdp send asked');
  } else if (step === 'away') {    // as if the app went to the background 10 minutes ago and came back, then the wallet opens
    const v = await js(`(() => { localStorage.setItem('giddys-shop:app-lock:away', String(Date.now() - 600000)); localStorage.setItem('giddys-shop:app-lock:stale', '1'); location.href = '/wallet.html'; return 'to wallet'; })()`);
    console.log('cdp away', JSON.stringify(v));
  } else {
    const v = await js(`({ url: location.pathname, on: window.LiquidityAppLock && window.LiquidityAppLock.isOn(), sent: window.__lockSent,
      locked: document.documentElement.classList.contains('lq-app-locked'), button: (${row} || { querySelector: () => ({}) }).querySelector('button').textContent })`);
    console.log('cdp state', JSON.stringify(v));
  }
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
