// On the Points tab in the emulator (debug build): puts a made-up saved account in the app's store (like a returning player whose
// keys no longer work: the engine says no, nothing is created there), reloads the tab, counts the refresh calls the page sends
// while it opens (the session's one, not one per part of the page), and reads the sign-in button. Branch-only check (app-signin-shots.yml).   node cdp-points.js <devtools port>
'use strict';
const port = process.argv[2] || '9222';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /points\.html/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  console.log('cdp page', page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(), sent = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.method === 'Network.requestWillBeSent') sent.push(`${d.params.request.method} ${d.params.request.url.replace(/^https?:\/\/[^/]+/, '')}`);
    if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const button = () => evalJs(`(() => { const b = document.querySelector('.points-sign-in'); return b ? { text: b.textContent, hidden: b.hidden, disabled: b.disabled, opacity: getComputedStyle(b).opacity } : null; })()`);
  console.log('cdp button, new player', JSON.stringify(await button()));
  const seeded = await evalJs(`(async () => { const s = window.GiddysShopPoints; await s.ready; s.storage.set('lq:giddys-shop:account', JSON.stringify({ refreshToken: 'test-not-a-token', playerKey: 'test-not-a-key' })); return s.hasAccount(); })()`);
  console.log('cdp made-up saved account', seeded);
  await send('Network.enable');
  await send('Page.reload', { ignoreCache: true });
  await new Promise((r) => setTimeout(r, 12000));
  const auth = sent.filter((s) => /\/v1\/auth\/refresh/.test(s));
  console.log('cdp sign-in calls on open:', JSON.stringify(sent.filter((s) => /\/v1\/auth\//.test(s))));
  console.log(auth.length === 1 ? 'ok android: the Points tab opens with one refresh call' : `FAIL android: ${auth.length} refresh calls on open`);
  console.log('cdp button after', JSON.stringify(await button()));
  await evalJs(`window.GiddysShopPoints.forget() && 'cleared'`);
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
