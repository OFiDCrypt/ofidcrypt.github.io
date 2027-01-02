// Giddy's Shop app in the emulator (debug build), through the WebView's DevTools: replays the opening (clears this launch's
// played mark, reloads the shop page) with a sampler put in ahead of the page's own scripts. Each animation frame it notes the
// time, the video's time, a small fingerprint of the video picture the squares draw from, and the layer's phase; it also counts
// the video frames the web view presents and any long tasks. Branch-only check (shop-intro-smooth-shots.yml).
//   node cdp-intro.js <devtools port> <label>
'use strict';
const port = process.argv[2] || '9222', label = process.argv[3] || 'run';
const sampler = `(() => {
  const S = window.__introSamples = { f: [], vf: [], long: [] };
  const c = document.createElement('canvas'); c.width = c.height = 8;
  const g = c.getContext('2d', { willReadFrequently: true });
  const t0 = performance.now();
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => S.long.push([Math.round(e.startTime - t0), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); } catch (e) {}
  let hooked = null;
  function tick(t) {
    const L = document.querySelector('.shop-intro'), v = L && L.querySelector('video');
    if (v && hooked !== v && v.requestVideoFrameCallback) { hooked = v; const f = (n, m) => { S.vf.push([Math.round(n - t0), +m.mediaTime.toFixed(3)]); if (v.isConnected) v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    let h = '';
    if (v && v.readyState >= 2) { try { g.drawImage(v, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let x = 0; for (let i = 0; i < d.length; i += 4) x = (x * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0; h = x.toString(36); } catch (e) { h = 'err'; } }
    S.f.push([Math.round(t - t0), v ? +v.currentTime.toFixed(3) : -1, h, L ? (L.classList.contains('is-revealing') ? 'R' : 'P') : '-']);
    if (t - t0 < 9000) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();`;
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => /shop\.html|localhost\/?$|index\.html/.test(p.url)) || pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  console.log('cdp page', page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: sampler });
  await evalJs(`(sessionStorage.removeItem('giddys-shop:intro-played'), location.pathname)`);
  console.log('replay', label);
  await send('Page.reload', { ignoreCache: false });
  await new Promise((r) => setTimeout(r, 10000));
  const S = await evalJs(`JSON.stringify({ s: window.__introSamples, st: window.GiddysShopIntro || null })`);
  if (!S) { console.log('FAIL no samples'); ws.close(); return; }
  const { s, st } = JSON.parse(S);
  console.log('intro status', JSON.stringify(st));
  const sum = (ph) => {
    const f = s.f.filter((x) => x[3] === ph && x[2]);
    if (f.length < 2) return `${ph}: ${f.length} frames`;
    const dts = f.slice(1).map((x, i) => x[0] - f[i][0]);
    let runs = [], run = f[0][0];
    for (let i = 1; i < f.length; i++) if (f[i][2] !== f[i - 1][2]) { runs.push(f[i][0] - run); run = f[i][0]; }
    runs.push(f[f.length - 1][0] - run);
    const span = f[f.length - 1][0] - f[0][0], pics = new Set(f.map((x) => x[2])).size;
    return `${ph}: ${span} ms, ${f.length} screen frames (longest gap ${Math.max(...dts)} ms, ${dts.filter((d) => d > 34).length} over 34 ms), ` +
      `${pics} different video pictures (${(pics / (span / 1000)).toFixed(1)}/s; longest one picture held ${Math.max(...runs)} ms), video ${f[0][1]}-${f[f.length - 1][1]} s`;
  };
  console.log(label, 'playing  ', sum('P'));
  console.log(label, 'squares  ', sum('R'));
  const r0 = (s.f.find((x) => x[3] === 'R') || [0])[0], r1 = (s.f.filter((x) => x[3] === 'R').pop() || [0])[0];
  console.log(label, 'video frames presented during the squares:', s.vf.filter((x) => x[0] >= r0 && x[0] <= r1).length, '; long tasks during the squares:', JSON.stringify(s.long.filter((x) => x[0] + x[1] >= r0 && x[0] <= r1)));
  console.log(label, 'raw', JSON.stringify(s.f.filter((x) => x[0] >= r0 - 300 && x[0] <= r1 + 50)));
  ws.close();
})().catch((e) => console.log('FAIL', e.message));
