// Giddy's Shop app in the emulator (debug build), through the WebView's DevTools: the Points tab's Leaderboard as it loads, then
// the side panel's Link another app with its linked apps list at the bottom. The account is test data put into the page's session
// (a made-up player and three made-up linked apps): nothing is sent to the points engine for it. Branch-only check
// (shop-linked-apps-shots.yml).   node cdp-links.js <devtools port> <step: board | links>
'use strict';
const port = process.argv[2] || '9222', stepName = process.argv[3] || 'links';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /points\.html/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  console.log('cdp page', page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  if (stepName === 'board') {
    const v = await evalJs(`(() => { const t = [...document.querySelectorAll('#points .lq-tab')]; const cards = [...document.querySelectorAll('#points .lq-card h3')].map((h) => h.textContent);
      const s = t[0] && getComputedStyle(t[0]); return { tabs: t.map((x) => x.textContent), radius: s && s.borderRadius, font: s && s.fontSize, cards }; })()`);
    console.log('cdp board', JSON.stringify(v));
    if (v) {
      console.log(v.tabs.length && /999/.test(v.radius || '') ? "ok board: filters are the website's pills" : 'FAIL board: filters are not pills');
      console.log(!v.cards.some((c) => /linked apps/i.test(c)) ? 'ok board: no Linked apps card on the Points tab' : 'FAIL board: Linked apps still on the Points tab');
    }
  } else {
    const v = await evalJs(`(async () => {
      const s = window.GiddysShopPoints; await s.ready;
      const now = Date.now(), iso = (d) => new Date(now - d * 86400000).toISOString();
      const rows = [
        { id: 'a1', app: 'giddys-shop', provider: 'player-key', current: true, device: 'Android app', lastUsedAt: iso(0) },
        { id: 'a2', app: 'trip-sheet', provider: 'account', signIn: true, canUnlink: false, lastUsedAt: iso(1) },
        { id: 'a3', app: 'blinko', provider: 'player-key', device: 'iPhone app', lastUsedAt: iso(3) },
      ];
      s.hasAccount = () => true; s.myApps = () => Promise.resolve(rows);
      s.setMe({ profile: { id: 'test', name: 'Test player', level: 3, points: 1250, onLeaderboards: true }, apps: rows });
      window.LiquiditySidePanel.openAccount();
      await new Promise((r) => setTimeout(r, 900));
      const link = [...document.querySelectorAll('#lq-side-left button')].find((b) => b.textContent === 'Link another app');
      if (!link) return { error: 'no Link another app button' };
      link.click();
      await new Promise((r) => setTimeout(r, 900));
      const box = document.querySelector('#lq-side-left .gp-apps-box');
      const body = document.querySelector('#lq-side-left .lq-side-body'); if (body) body.scrollTop = body.scrollHeight;
      return { label: box && box.querySelector('.gp-label')?.textContent, rows: box ? [...box.querySelectorAll('.gp-app')].map((r) => r.textContent) : [] };
    })()`);
    console.log('cdp links', JSON.stringify(v));
    if (v && v.rows) console.log(v.rows.length === 3 && /This app$/.test(v.rows[0]) && /Stays$/.test(v.rows[1]) && /Unlink$/.test(v.rows[2]) ? 'ok links: three rows at the bottom of Link another app (This app, Stays, Unlink)' : 'FAIL links: rows not as expected');
  }
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
