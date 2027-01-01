'use strict';
// vendor/cabin-link/ holds copies of the shared cabin-link module (the cabin-link repo's shared/, team 2's from Dec 30 2026): the QR maker,
// the code packing and the link that Bluetooth and Wi-Fi swaps travel over. Each copy starts with the hash of the shared file it came from.
// This test fails when a copy was edited here: change the shared file in cabin-link, then copy it again with
//   node <cabin-link>/tools/sync.js --to apps/giddys-blinko/vendor/cabin-link qr.js codes.js link.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const dir = path.join(__dirname, '..', 'vendor', 'cabin-link');
const HEADER = /^\/\* cabin-link shared\/([a-z]+\.js) · sha256:([0-9a-f]{64}) · copied by cabin-link tools\/sync\.js: edit the shared file, then copy again \*\/\n/;

test('every vendor/cabin-link copy is the shared file byte for byte (none edited here)', () => {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort();
  assert.deepEqual(files, ['codes.js', 'jsqr.js', 'link.js', 'qr.js', 'scan.js']);
  for (const f of files) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8'), m = HEADER.exec(text);
    assert.ok(m, `${f} starts with the cabin-link header`);
    assert.equal(m[1], f, `${f} is the copy of shared/${f}`);
    const body = text.slice(m[0].length);
    assert.equal(crypto.createHash('sha256').update(body).digest('hex'), m[2], `${f} was edited here: edit cabin-link shared/${f} and copy it again`);
  }
});
