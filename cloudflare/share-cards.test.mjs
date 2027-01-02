// Share cards: the picture a page shows when its link is shared (Instagram, Facebook, X, LinkedIn, WhatsApp,
// iMessage, Telegram, Slack, Discord). Every card is a 1200x630 JPEG with its words in the middle square, because
// Instagram DMs and WhatsApp's small preview cut that square out of the wide picture (Jan 1, 2027).
// Each page names its card once, with its size, type and alt text, so apps lay out the preview before loading it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');

// page file: its card
const PAGES = {
  'index.html': 'share-home.jpg',
  'pages/about.html': 'share-about.jpg',
  'pages/commerce.html': 'share-commerce.jpg',
  'pages/concierge.html': 'share-concierge.jpg',
  'pages/concierge-request.html': 'share-concierge.jpg',
  'pages/merchant-services.html': 'share-merchant-services.jpg',
  'pages/kinnected.html': 'share-kinnected.jpg',
  'giddys/index.html': 'share-giddys-home.jpg',
  'tokens.html': 'share-tokens.jpg',
  'collectibles.html': 'share-cards.jpg',
  'redeem.html': 'share-redeem.jpg',
  'wallet.html': 'share-wallet.jpg',
  'cashlinks.html': 'share-cashlinks.jpg',
  'shop.html': 'share-shop.jpg',
  'blog/index.html': 'share-blog.jpg',
  'learn/index.html': 'share-docs.jpg',
  'docs/privacy-policy.html': 'share-home.jpg',
};

function head(f) { const s = read(f); return s.slice(0, s.indexOf('</head>')); }
function all(h, prop) { return [...h.matchAll(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]*)">`, 'g'))].map((m) => m[1]); }

// A JPEG's size, from its start-of-frame marker.
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return null;
}

for (const [page, card] of Object.entries(PAGES)) {
  test(`${page}: shares ${card}`, () => {
    const h = head(page);
    const img = all(h, 'og:image');
    assert.equal(img.length, 1, 'one og:image');
    assert.match(img[0].split('?')[0], new RegExp(`^https://(www\\.ofidcrypt\\.com|([a-z]+\\.)?giddys\\.ca)/brands/ofidcrypt/media/${card.replace('.', '\\.')}$`));
    for (const [prop, want] of [['og:image:type', 'image/jpeg'], ['og:image:width', '1200'], ['og:image:height', '630']]) {
      assert.deepEqual(all(h, prop), [want], prop);
    }
    assert.equal(all(h, 'og:image:alt').length, 1, 'one og:image:alt');
    assert.ok(all(h, 'og:image:alt')[0].length > 10, 'alt text says what the card shows');
    assert.deepEqual(all(h, 'twitter:card'), ['summary_large_image']);
    for (const tw of all(h, 'twitter:image')) assert.equal(tw, img[0], 'twitter:image matches og:image');
    for (const prop of ['og:title', 'og:description', 'og:url']) assert.equal(all(h, prop).length, 1, `one ${prop}`);
  });
}

for (const card of new Set(Object.values(PAGES))) {
  test(`${card}: 1200x630 JPEG under 600 KB`, () => {
    const buf = readFileSync(new URL('brands/ofidcrypt/media/' + card, root));
    assert.equal(buf.readUInt16BE(0), 0xffd8, 'a JPEG');
    assert.deepEqual(jpegSize(buf), [1200, 630]);
    assert.ok(buf.length < 600_000, 'WhatsApp skips pictures over 600 KB');
  });
}
