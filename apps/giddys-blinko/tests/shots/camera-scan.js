// Pictures and a real read of the card swap scanner (Dec 31, Madden: "Build the camera scan"), at 320 and 412 px. CI only (needs playwright).
//   before   the scan window as it was (a browser with no built-in QR reader, like the Play app: paste only)
//   after    the camera picture with the line on what it is for; a fake camera showing a swap code, read end to end (jsQR in headless Chrome);
//            and the camera turned down (the paste box and words say why)
// usage: node tests/shots/camera-scan.js <game url after> <game url before> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const [after, before, out] = process.argv.slice(2);

/** A fake camera (Chrome's y4m file): a swap offer's QR code on a white page, 640 x 480, grey only. */
function qrVideo(text, file) {
  const win = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'vendor', 'cabin-link', 'qr.js'), 'utf8'), { window: win });
  const m = win.kcQR.matrix(text, 'L'), W = 640, H = 480, px = Math.floor(400 / (m.length + 8)), side = m.length * px;
  const y = Buffer.alloc(W * H, 235), x0 = (W - side) >> 1, y0 = (H - side) >> 1;
  for (let r = 0; r < m.length; r++) for (let c = 0; c < m.length; c++) if (m[r][c]) for (let dy = 0; dy < px; dy++) y.fill(16, (y0 + r * px + dy) * W + x0 + c * px, (y0 + r * px + dy) * W + x0 + (c + 1) * px);
  const uv = Buffer.alloc((W / 2) * (H / 2) * 2, 128), parts = [Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`)];
  for (let f = 0; f < 10; f++) parts.push(Buffer.from('FRAME\n'), y, uv);
  fs.writeFileSync(file, Buffer.concat(parts));
}

async function ready(p, url) {
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.GBlinko && window.GBlinko.EngineHost && window.GBlinko.OfflineSwaps, null, { timeout: 40000 });
  await p.waitForTimeout(4000);   // past the splash
}
/** Opens the scan window as the game does (the answer scan) and returns its promise's result holder. */
const openScan = p => p.evaluate(() => {
  document.querySelectorAll('[role=dialog]').forEach(d => d.remove());
  const GB = window.GBlinko, ui = GB.EngineHost.domUi(() => null);
  window.__scanned = undefined;
  ui.scan(GB.OfflineSwaps.WORDS.scanAnswer).then(v => { window.__scanned = v; });
});
const fits = p => p.evaluate(() => { const d = document.querySelector('[role=dialog] > div'); const r = d && d.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight } : null; });

(async () => {
  let bad = 0;
  const offer = 'GBSW1:' + Buffer.from(JSON.stringify({ t: 'a', id: 'swo_' + 'A'.repeat(16), b: { player: 'p_' + 'x'.repeat(24), card: 'bahbreh', copy: 2, name: 'Tiffany', key: 'M'.repeat(122) }, sigB: 'S'.repeat(86) })).toString('base64url');
  const y4m = path.join(out, 'fake-camera.y4m'); qrVideo(offer, y4m);
  const cam = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  const runs = [
    { name: 'before', url: before, args: [] },
    { name: 'after', url: after, args: cam },                                       // Chrome's moving test picture: how the window looks
    { name: 'after-reads', url: after, args: cam.concat(['--use-file-for-fake-video-capture=' + y4m]), read: true },
    { name: 'after-camera-off', url: after, args: ['--use-fake-device-for-media-stream'], deny: true },
  ];
  for (const run of runs) {
    const b = await chromium.launch({ args: run.args });
    for (const w of [320, 412]) {
      const ctx = await b.newContext({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
      if (run.args.length && !run.deny) await ctx.grantPermissions(['camera']);
      const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e && e.message || e)));
      await ready(p, run.url);
      await openScan(p);
      await p.waitForTimeout(run.read ? 200 : 2500);
      if (run.read) {
        const got = await p.waitForFunction(() => window.__scanned !== undefined, null, { timeout: 15000 }).then(() => p.evaluate(() => window.__scanned)).catch(() => null);
        const ok = got === offer; if (!ok) bad++;
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}px ${run.name}: the camera read the code (${got ? got.slice(0, 24) + '...' : 'nothing'}) ${errors.join(' | ')}`);
        await p.screenshot({ path: `${out}/${run.name}-${w}.png` });   // the window has closed: the game moved on
      } else {
        const fit = await fits(p), ok = !!fit && fit.left >= 0 && fit.right <= fit.vw && fit.bottom <= fit.vh; if (!ok) bad++;
        const text = await p.evaluate(() => (document.querySelector('[role=dialog]') || {}).innerText || '');
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${w}px ${run.name}: ${JSON.stringify(fit)} | ${text.replace(/\s+/g, ' ').slice(0, 220)} ${errors.join(' | ')}`);
        await p.screenshot({ path: `${out}/${run.name}-${w}.png` });
      }
      await ctx.close();
    }
    await b.close();
  }
  fs.unlinkSync(y4m);
  console.log('bad ' + bad); process.exit(bad ? 1 : 0);
})();
