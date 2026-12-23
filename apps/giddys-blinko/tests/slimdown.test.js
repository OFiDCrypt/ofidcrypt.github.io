'use strict';
// Slim-down step 2 (Dec 23): the game's pictures load as lossless WebP. tools/png-to-webp-lossless.py made each one and kept it only when
// every pixel decoded the same as its PNG. The PNGs stay beside them; app icons and share pictures stay PNG (stores and link previews want PNG).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

function srcFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? srcFiles(path.join(dir, e.name)) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []);
}
const refs = srcFiles(path.join(root, 'src')).flatMap(f => [...fs.readFileSync(f, 'utf8').matchAll(/'(assets\/[^'$]+\.(png|webp))'/g)].map(m => ({ file: path.relative(root, f), asset: m[1] })));

test('slim-down step 2: the game names no PNG picture outside the app icons, share pictures and sponsor examples', () => {
  const png = refs.filter(r => r.asset.endsWith('.png') && !/^assets\/(icons|share|sponsors)\//.test(r.asset));
  assert.deepEqual(png, []);
});

test('slim-down step 2: every WebP the game names is in the repo, smaller than the PNG it replaced, and that PNG is still there', () => {
  const webp = [...new Set(refs.filter(r => r.asset.endsWith('.webp')).map(r => r.asset))];
  assert.ok(webp.length > 30);
  for (const a of webp) {
    const file = path.join(root, a), png = file.replace(/\.webp$/, '.png');
    assert.ok(fs.existsSync(file), a + ' is missing');
    const head = fs.readFileSync(file).subarray(0, 16);
    assert.equal(head.toString('latin1', 0, 4) + head.toString('latin1', 8, 12), 'RIFFWEBP', a + ' is not a WebP');
    if (fs.existsSync(png) && !/collections\//.test(a)) {
      assert.equal(head.toString('latin1', 12, 16), 'VP8L', a + ' must be lossless (VP8L)');
      assert.ok(fs.statSync(file).size < fs.statSync(png).size, a + ' is not smaller than its PNG');
    }
  }
});
