// Asks the app's WebView on the emulator (debug build) whether it can play the intro video: a fresh <video> with the same file,
// muted and with sound, its events for 8 s. Branch-only check (shop-app-intro-video-shots); never merged.
//   node intro-cdp.js <devtools port>
'use strict';
const port = process.argv[2] || '9222';
(async () => {
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find((p) => p.type === 'page');
  if (!page) { console.log('cdp: no page'); return; }
  console.log('cdp page', page.url);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
  console.log('cdp launch', JSON.stringify(await evalJs(`({ intro: window.GiddysShopIntro, nav: (() => { const n = performance.getEntriesByType('navigation')[0]; return n && { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; })(), lock: !!(window.LiquidityPageLock && window.LiquidityPageLock.isLocked()) })`)));
  for (const muted of [false, true]) {
    const r = await evalJs(`new Promise((done) => {
      const log = [], t0 = performance.now(), v = document.createElement('video');
      v.muted = ${muted}; v.playsInline = true; v.preload = 'auto'; v.src = '/native/media/giddys-shop-intro.mp4';
      ['loadstart','loadedmetadata','loadeddata','canplay','playing','waiting','stalled','error','ended','pause'].forEach((e) => v.addEventListener(e, () => log.push(e + '@' + Math.round(performance.now() - t0))));
      document.body.appendChild(v);
      const p = v.play(); p.then(() => log.push('play() ok@' + Math.round(performance.now() - t0)), (e) => log.push('play() refused: ' + e.name + ' ' + e.message));
      setTimeout(() => { done({ muted: ${muted}, canPlayMp4: v.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'), readyState: v.readyState, networkState: v.networkState,
        error: v.error && (v.error.code + ' ' + v.error.message), currentTime: v.currentTime, size: v.videoWidth + 'x' + v.videoHeight, log }); v.remove(); }, 8000);
    })`);
    console.log('cdp intro', JSON.stringify(r));
  }
  ws.close();
})().catch((e) => console.log('cdp error', e.message));
