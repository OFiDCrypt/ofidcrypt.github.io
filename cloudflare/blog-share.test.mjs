// Checks the blog's share cards, share tags and share bar. Run: node cloudflare/blog-share.test.mjs
// (after node blog/src/build.mjs, which writes the pages it reads).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePost, sharePicture, toMarkdown } from '../blog/src/render.mjs';
import { shareLinks } from '../liquidity/share.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BLOG = join(ROOT, 'blog');
const meta = (html, attr, name) => (html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)">`)) || [])[1];
const jpegSize = (buf) => {
  for (let i = 2; i < buf.length;) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1]; const len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
};

let pages = 0;
for (const f of readdirSync(join(BLOG, 'content'))) {
  const slug = f.replace(/\.md$/, '');
  const p = parsePost(readFileSync(join(BLOG, 'content', f), 'utf8'), slug);
  if (String(p.meta.published ?? 'true') === 'false') continue;
  const html = readFileSync(join(BLOG, slug + '.html'), 'utf8');
  const url = `https://blog.ofidcrypt.com/${slug}`;
  const img = meta(html, 'property', 'og:image');
  assert.match(img, /^https:\/\//, `${slug}: og:image is a full address`);
  assert.equal(meta(html, 'name', 'twitter:image'), img, `${slug}: X card uses the same picture`);
  assert.equal(meta(html, 'property', 'og:url'), url);
  assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${slug}: canonical`);
  assert.equal(meta(html, 'name', 'twitter:card'), 'summary_large_image');
  assert.ok(meta(html, 'property', 'og:title') && meta(html, 'name', 'twitter:title'), `${slug}: titles`);
  assert.ok(meta(html, 'property', 'og:description') && meta(html, 'name', 'twitter:description'), `${slug}: descriptions`);
  assert.ok(meta(html, 'property', 'article:published_time'), `${slug}: published time`);
  if (p.meta.share) {
    // A share card from the blog editor is a full address on media.giddys.ca; an older post's is a path in blog/
    assert.equal(img, /^https:\/\//.test(p.meta.share) ? p.meta.share : `https://blog.ofidcrypt.com/${p.meta.share}`);
    assert.equal(meta(html, 'property', 'og:image:width'), '1200');
    assert.equal(meta(html, 'property', 'og:image:height'), '630');
    if (!/^https:/.test(p.meta.share)) {
      const file = join(BLOG, p.meta.share);
      assert.ok(existsSync(file), `${slug}: share card file`);
      const buf = readFileSync(file);
      assert.deepEqual(jpegSize(buf), { w: 1200, h: 630 }, `${slug}: card is 1200 x 630`);
      assert.ok(buf.length < 300 * 1024, `${slug}: card under 300 KB (${buf.length})`);
    }
  }
  // Share bar: one per post, with the post's own address, and the small Share button at the top.
  assert.equal((html.match(/<section class="lq-share"/g) || []).length, 1, `${slug}: one share bar`);
  assert.ok(html.includes(`data-share-url="${url}"`), `${slug}: share bar address`);
  assert.ok(html.includes(`href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}"`), `${slug}: Facebook link`);
  assert.ok(html.includes('data-share-jump="share"'), `${slug}: top Share button`);
  assert.ok(html.includes('/liquidity/share.js') && html.includes('/liquidity/share.css'), `${slug}: share script and styles`);
  pages++;
}

// The editor's front matter keeps the share card, and a post with no picture gets the OFiDCrypt share picture.
assert.match(toMarkdown({ title: 'T', description: 'D', date: '2026-12-23', image: 'https://media.giddys.ca/a.webp', share: 'https://media.giddys.ca/a-share.jpg' }, 'x'), /\nshare: https:\/\/media\.giddys\.ca\/a-share\.jpg\n/);
assert.equal(sharePicture({}).width, 1200);
assert.deepEqual(sharePicture({ image: 'media/x.webp' }), { url: 'https://blog.ofidcrypt.com/media/x.webp' });
const links = shareLinks({ url: 'https://blog.ofidcrypt.com/a', title: 'Fish & chips' });
assert.ok(links.find((l) => l.kind === 'x').href.includes('text=Fish%20%26%20chips'));

console.log(`blog share: ${pages} posts have share tags and the share bar`);
