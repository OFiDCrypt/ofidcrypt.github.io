'use strict';
// Every game card front has see-through corners (Madden, Dec 29: "Golden giddy ... is the only one that doesn't have rounded corners").
// The rounded corners live in each picture's alpha, so a front saved without alpha draws square. This reads only the WebP header, so it
// catches a picture with no alpha at all (Golden Giddy's old half-size copy). tools/originals-outline.py checks the corners pixel by pixel.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

global.GBlinko = global.GBlinko || {};
require(path.join(root, 'src', 'config.js'));
const GB = global.GBlinko;

/** True when the WebP file carries an alpha channel: VP8L with its alpha bit, or VP8X with its alpha flag and an ALPH chunk. Plain VP8 has none. */
function hasAlpha(file) {
  const d = fs.readFileSync(file), kind = d.toString('latin1', 12, 16);
  if (kind === 'VP8L') return ((d[21] | (d[22] << 8) | (d[23] << 16) | (d[24] << 24)) >>> 28 & 1) === 1;   // bit 28 of the 32 bits after the 0x2F signature
  if (kind !== 'VP8X' || !(d[20] & 0x10)) return false;
  for (let i = 12; i + 8 <= d.length;) {   // the flag says alpha; the colour chunk is either VP8L (alpha inside) or ALPH + VP8
    const id = d.toString('latin1', i, i + 4), n = d.readUInt32LE(i + 4);
    if (id === 'ALPH' || id === 'VP8L') return true;
    i += 8 + n + (n & 1);
  }
  return false;
}

test('every game card front, full size and half size, has alpha (its rounded corners)', () => {
  const kinds = GB.CONFIG.card.kinds.concat(GB.CONFIG.card.walletKinds || []);
  assert.ok(kinds.some(k => k.id === 'golden-giddy'), 'Golden Giddy is checked too');
  for (const k of kinds) {
    const full = GB.sharedImages[k.slot];
    assert.ok(full, k.id + ' has no picture');
    const small = full.replace(/^assets\/cards\//, GB.CONFIG.cardArt.smallDir);
    for (const a of [full, small]) assert.ok(hasAlpha(path.join(root, a)), `${a} (${k.name}) has no alpha, so its corners draw square`);
  }
});
