// The bell on the emulator (branch-only, shop-bell-shots.yml): through the debug WebView's DevTools, adds a made-up "spin ready"
// notice (test only; the real one needs a signed-in account), then opens the list.   node bell-cdp.js <port> <step: add|open>
'use strict';
const [port = '9333', step = 'add'] = process.argv.slice(2);
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) { console.log('FAIL cdp: no page'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  for (let i = 0; i < 60 && (await ev('!!(window.LiquidityPageLock && LiquidityPageLock.isLocked())')); i++) await new Promise((r) => setTimeout(r, 1000));   // the intro video
  if (step === 'add') await ev(`(() => { const w = { enabled: true, canSpin: true, today: [], resetsAt: new Date(Date.now() + 5 * 36e5).toISOString() };
    const css = (u) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = u; document.head.append(l); };
    window.LiquidityNoticeSources.push({ load: () => [{ id: 'demo-ready', counts: true, title: 'Your daily spin is ready', text: 'One free spin for points, until midnight Pacific.',
      badge: (el) => { css('/brands/ofidcrypt/wheel/look.css'); css('/liquidity/wheel/wheel.css'); const s = document.createElement('script'); s.src = '/liquidity/wheel/wheel-badge.js'; s.onload = () => LiquidityWheelBadge.mount(el, { load: () => Promise.resolve(w) }); document.head.append(s); },
      action: { label: 'Spin now', run: () => {} } }] }); return true; })()`).then(() => new Promise((r) => setTimeout(r, 1500)));
  if (step === 'open') await ev(`document.querySelector('[data-tool="bell"]').click()`).then(() => new Promise((r) => setTimeout(r, 1500)));
  const st = await ev(`({ url: location.pathname, bell: !!document.querySelector('[data-tool="bell"]'), count: (document.querySelector('[data-tool="bell"] .count') || {}).textContent, open: !!document.querySelector('.ntc-drawer.open'), locked: !!(window.LiquidityPageLock && LiquidityPageLock.isLocked()), badge: (document.querySelector('.ntc .lqw-badge') || {}).textContent })`);
  console.log('cdp', step, JSON.stringify(st));
  if (step === 'add') console.log(st.bell && st.count === '1' ? 'ok android: bell shows 1' : 'FAIL android: bell count');
  if (step === 'open') console.log(st.open && st.locked && st.count === '' ? 'ok android: list opens, page locked, count cleared' : 'FAIL android: list');
  ws.close();
})().catch((e) => console.log('FAIL cdp error', e.message));
