// Asks the app's own WebView on the emulator (debug build: its page can be inspected) how the Wallet card's swipe row stands, then
// swipes it with a real touch gesture through the WebView's DevTools and reads where it ended. Branch-only check (shop-wallet-shots.yml).
//   node cdp-check.js <devtools port>     (adb forward tcp:<port> localabstract:webview_devtools_remote_<pid>)
'use strict';
const port = process.argv[2] || '9222';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /wallet\.html/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  console.log('cdp page', page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const state = () => evalJs(`(() => { const s = document.querySelector('.split'), r = s.getBoundingClientRect();
    return { body: document.body.className, html: document.documentElement.className, scrollLeft: Math.round(s.scrollLeft), scrollWidth: s.scrollWidth, clientWidth: s.clientWidth,
      overflowX: getComputedStyle(s).overflowX, touchAction: getComputedStyle(s).touchAction, x: r.left + r.width / 2, y: r.top + r.height / 2,
      dots: [...document.querySelectorAll('.split + .row-dots button')].map((b) => b.getAttribute('aria-current')).join(',') }; })()`);
  const before = await state();
  console.log('cdp before', JSON.stringify(before));
  await send('Input.synthesizeScrollGesture', { x: Math.round(before.x), y: Math.round(before.y), xDistance: -Math.round(before.clientWidth * 0.6), yDistance: 0, gestureSourceType: 'touch', speed: 800 });
  await new Promise((r) => setTimeout(r, 1500));
  const after = await state();
  console.log('cdp after touch swipe', JSON.stringify(after));
  console.log(after.scrollLeft > before.scrollLeft + 20 ? 'ok android: a touch swipe moves the money boxes to Other money' : 'FAIL android: a touch swipe did not move the money boxes');
  await send('Input.synthesizeScrollGesture', { x: Math.round(after.x), y: Math.round(after.y), xDistance: Math.round(after.clientWidth * 0.6), yDistance: 0, gestureSourceType: 'touch', speed: 800 });
  await new Promise((r) => setTimeout(r, 1500));
  console.log('cdp after swipe back', JSON.stringify(await state()));
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
