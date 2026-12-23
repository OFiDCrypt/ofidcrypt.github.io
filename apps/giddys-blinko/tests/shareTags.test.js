'use strict';
// The game page's home address and share tags: every copy (www.ofidcrypt.com/apps/giddys-blinko/, the Claude copy) names blinko.giddys.ca, never
// GiddysBlinko.com (it only redirects, and share previews don't follow redirects reliably).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const tag = re => { const m = html.match(re); return m ? m[1] : null; };

test('one canonical link, to https://blinko.giddys.ca/', () => {
  assert.equal((html.match(/<link rel="canonical"/g) || []).length, 1);
  assert.equal(tag(/<link rel="canonical" href="([^"]+)">/), 'https://blinko.giddys.ca/');
});

test('share tags point at blinko.giddys.ca, and the picture is the 1200 x 630 file in the game', () => {
  assert.equal(tag(/<meta property="og:url" content="([^"]+)">/), 'https://blinko.giddys.ca/');
  const img = 'https://blinko.giddys.ca/assets/share/giddys-blinko-share.png';
  assert.equal(tag(/<meta property="og:image" content="([^"]+)">/), img);
  assert.equal(tag(/<meta name="twitter:image" content="([^"]+)">/), img);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets/share/giddys-blinko-share.png')));
  const head = html.slice(0, html.indexOf('</head>'));
  assert.doesNotMatch(head.replace(/<!--[\s\S]*?-->/g, ''), /GiddysBlinko\.com/i, 'no tag names the redirecting address');
});
