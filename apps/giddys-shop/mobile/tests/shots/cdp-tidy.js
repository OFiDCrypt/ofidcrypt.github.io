// Giddy's Shop app in the emulator (debug build), through the WebView's DevTools: the wallet tab's list rows and saved-wallet
// state before and after the Jan 2 tidy. Pictures-only branch shop-app-tidy-shots; never merged.
//   node cdp-tidy.js <devtools port> <step: wallet | onekin | kinnected | saved | shop | rows>
'use strict';
const port = process.argv[2] || '9222', step = process.argv[3] || 'rows';
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // made up: the page shows it, nothing is signed
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const sleep = 'new Promise((r) => setTimeout(r, 900))';
  let v;
  if (step === 'wallet') v = await js(`(location.href = '/wallet.html', 'to wallet')`);
  else if (step === 'onekin') v = await js(`(async () => { document.getElementById('community-header').click(); await ${sleep};
    document.getElementById('community-header').scrollIntoView({ block: 'start' }); return document.querySelectorAll('#community-rows .trow, #community-content > .list .trow').length; })()`);
  else if (step === 'kinnected') v = await js(`(async () => { document.getElementById('kinnected-header').click(); await ${sleep}; await ${sleep};
    document.getElementById('kinnected-header').scrollIntoView({ block: 'start' });
    return [...document.querySelectorAll('#kinnected-content img[data-fade]')].map((i) => i.classList.contains('is-ready') ? 1 : 0).join(''); })()`);
  else if (step === 'saved') v = await js(`(localStorage.setItem('wallet_address', '${ADDR}'), location.reload(), 'saved')`);
  else if (step === 'shop') v = await js(`(localStorage.removeItem('wallet_address'), location.href = '/shop.html', 'to shop')`);
  else v = await js(`({ url: location.pathname, rows: [...document.querySelectorAll('#community-content .trow')].map((r) => r.id).join(','),
    head: document.getElementById('walletBtnText') && document.getElementById('walletBtnText').innerText,
    live: !!document.querySelector('.acct.is-live, .acct[class*="emerald"]'),
    dot: (() => { const i = document.querySelector('.acct i'); return i ? getComputedStyle(i).backgroundColor : null; })(),
    pill: document.getElementById('getStartedContainer') && document.getElementById('getStartedContainer').dataset.state })`);
  console.log('cdp', step, JSON.stringify(v));
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
