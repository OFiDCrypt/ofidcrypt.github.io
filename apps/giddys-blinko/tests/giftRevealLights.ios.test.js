'use strict';
// Build 128 (Tokin, Dec 29: on iPhone Safari the gift reveal's spotlight beams showed stepped banding). The light's fallback blur now
// works at full size and, on an iPhone or iPad only, gets a fine grain, so a faint fade shows no steps.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const load = ua => {
  const ctx = vm.createContext({ navigator: { userAgent: ua, maxTouchPoints: /iPad|iPhone|Macintosh/.test(ua) ? 5 : 0 }, Math, Float32Array, Uint8ClampedArray });
  ctx.globalThis = ctx;
  vm.runInContext(fs.readFileSync(path.join(root, 'src/giftRevealLights.js'), 'utf8'), ctx);
  return ctx.GBlinko.GiftRevealLights;
};
function canvas(W, H, fill) {   // a tiny stand-in for a 2D canvas: getImageData / putImageData on one RGBA buffer
  const data = new Uint8ClampedArray(W * H * 4); if (fill) fill(data, W, H);
  const c = { width: W, height: H };
  c.ctx = { canvas: c, getImageData: () => ({ data: new Uint8ClampedArray(data) }), putImageData: img => data.set(img.data), data };
  c.getContext = () => c.ctx;
  return c;
}

test('only an iPhone or iPad gets the grain; Android and computers are as before', () => {
  assert.equal(load('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1').appleTouch(), true);
  assert.equal(load('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15').appleTouch(), true, 'iPadOS');
  assert.equal(load('Mozilla/5.0 (Linux; Android 15; SM-S931U) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36').appleTouch(), false);
});

test('the full-size blur softens a hard edge smoothly, with no flat steps, and keeps the light', () => {
  const L = load('Mozilla/5.0 (Linux; Android 15)');
  const W = 120, H = 4, src = canvas(W, H, (d, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) { const i = (y * w + x) * 4; d[i] = 255; d[i + 1] = 236; d[i + 2] = 190; d[i + 3] = 160; } });
  const out = canvas(W, H);
  assert.equal(L.softBlur(out.ctx, src, 14), true);
  const row = [...Array(W).keys()].map(x => out.ctx.data[(1 * W + x) * 4 + 3]);
  for (let x = 1; x < W; x++) assert.ok(row[x] <= row[x - 1], 'the fade only ever goes down across the edge');
  const ramp = row.filter(a => a > 2 && a < 158).length;
  assert.ok(ramp > 30, `a long, soft ramp (${ramp} px), not a hard edge`);
  let flat = 0; for (let x = 1; x < W; x++) if (row[x] === row[x - 1] && row[x] > 2 && row[x] < 158) flat++;
  assert.ok(flat < ramp / 3, 'few flat steps inside the ramp');
});

test('a late click from the tap that opened the gift no longer skips the reveal; a skip needs a press on the reveal itself', () => {
  const src = fs.readFileSync(path.join(root, 'src/giftReveal.js'), 'utf8');
  assert.match(src, /if \(Date\.now\(\) - since > SKIP_GUARD_MS\) pressed = true;/);
  assert.match(src, /stage\.addEventListener\('click', e => \{ if \(pressed && !ended/);
  assert.match(src, /const SKIP_GUARD_MS = 250;/);
});

test('tilt with the phone: iPhone and iPad only, asked inside the Tap to open tap, a gentle sway otherwise, straight on at the end', () => {
  const src = fs.readFileSync(path.join(root, 'src/giftReveal.js'), 'utf8');
  assert.match(src, /const tilt = Tilt\(card, !reduced && !!\(Lights && Lights\.appleTouch && Lights\.appleTouch\(\)\)\);/);
  assert.match(src, /tilt\.ask\(\);   \/\/ inside the same tap/);
  assert.match(src, /D\.requestPermission\(\)\.then\(r => \{ if \(r === 'granted'\) listen\(\); \}/);
  assert.match(src, /function toEnd\(\) \{\s*if \(ended\) return; ended = true;\s*tilt\.stop\(\);/);
  assert.match(src, /const TILT = Object\.freeze\(\{ max: 6,/);
});
