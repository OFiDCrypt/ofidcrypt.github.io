// Branch-only (blinko-version-arrows-shots, never merge): talks to the Blinko app's web view over the DevTools port.
//   node cdp.js <port> open   -> opens the right (Settings) drawer and prints the footer card's state
//   node cdp.js <port> tap    -> taps the footer card's arrows (the same handler a finger runs)
const [port, what] = process.argv.slice(2);
(async () => {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find(t => t.type === 'page') || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const proto = await send('Runtime.evaluate', { expression: 'Phaser.Game.prototype' });
  const games = await send('Runtime.queryObjects', { prototypeObjectId: proto.result.result.objectId });
  const fn = what === 'tap'
    ? `function () { const s = this[0].scene.getScene('Game'), R = s.drawers.right; R.card.hit.emit('pointerdown'); return JSON.stringify({ tapped: true, action: s.bridge.updateAction }); }`
    : `function () { const s = this[0].scene.getScene('Game'); s.openDrawerScreen('settings'); const R = s.drawers.right, c = R.card, b = s.bridge;
        return JSON.stringify({ build: globalThis.GBlinko.BUILD, platform: (globalThis.BlinkoNative || {}).platform, updatesOn: b.updatesOn, updateAction: b.updateAction,
          storePage: b.storePage, arrowsVisible: c.arrows.visible, hitVisible: c.hit.visible, hitInteractive: !!(c.hit.input && c.hit.input.enabled), version: c.ver.text }); }`;
  const r = await send('Runtime.callFunctionOn', { objectId: games.result.objects.objectId, functionDeclaration: fn, returnByValue: true });
  console.log(what, r.result && r.result.result && r.result.result.value !== undefined ? r.result.result.value : JSON.stringify(r.result || r).slice(0, 400));
  ws.close(); process.exit(0);
})().catch(e => { console.log('cdp error', e.message); process.exit(0); });
