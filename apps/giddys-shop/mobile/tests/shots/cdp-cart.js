// Asks the app's own WebView (debug build) where the Shop tab's cart bar stands: shown or not, its button's size, and that the bar
// sits right on top of the lower nav. Branch-only check (shop-cart-bar-shots.yml).   node cdp-cart.js <devtools port>
'use strict';
const port = process.argv[2] || '9222';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /shop\.html/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const v = await (await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const bar = document.getElementById('cartBar'), btn = bar.querySelector('.btn'), tabs = document.querySelector('.tabs');
    const b = bar.getBoundingClientRect(), t = tabs.getBoundingClientRect(), k = btn.getBoundingClientRect(), cs = getComputedStyle(bar);
    return { on: bar.classList.contains('is-on'), visibility: cs.visibility, barBottom: Math.round(b.bottom), tabsTop: Math.round(t.top),
      btnH: Math.round(k.height), btnW: Math.round(k.width), viewW: innerWidth, count: document.getElementById('cartBarCount').textContent,
      glass: cs.backgroundColor, btnBg: getComputedStyle(btn).backgroundColor };
  })()` })).result?.result?.value;
  console.log('cdp', JSON.stringify(v));
  if (v) {
    console.log(Math.abs(v.barBottom - v.tabsTop) <= 1 ? 'ok android: the bar sits on the lower nav' : `FAIL android: bar bottom ${v.barBottom} vs nav top ${v.tabsTop}`);
    console.log(v.btnH === 54 ? 'ok android: button 54 px tall like Play Blinko' : `FAIL android: button ${v.btnH} px tall`);
  }
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
