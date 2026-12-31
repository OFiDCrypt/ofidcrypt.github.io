// Blog tags and page banners (Madden, Dec 31): a post tagged "banner: cards" becomes the Cards page's top banner, linked to the
// post with the blog bubble; product tags show under a post's title and in latest.json. Run: node --test cloudflare/page-banners.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BANNER_PAGES, bannerIdsOf, pickBanners, bannerHtml, fillBanner } from '../blog/src/banners.mjs';
import { parsePost, tagsOf, site, toMarkdown } from '../blog/src/render.mjs';
import { fillPageBanners } from '../blog/src/build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const post = (slug, meta) => ({ slug, meta: { title: slug, description: 'd', date: '2026-12-01', ...meta }, gallery: [], md: 'Hi' });
const cards = BANNER_PAGES.find((p) => p.id === 'cards');

test('banner ids: only known pages, each once, any case', () => {
  assert.deepEqual(bannerIdsOf({ banner: 'Cards, cards, nowhere' }), ['cards']);
  assert.deepEqual(bannerIdsOf({}), []);
});

test('the newest tagged post with a cover is the banner; drafts and posts without a cover are left out by the caller and here', () => {
  const list = [
    post('no-cover', { date: '2026-12-30', banner: 'cards' }),
    post('newer', { date: '2026-12-20', banner: 'cards', image: 'https://media.giddys.ca/a.jpg', thumb: 'https://media.giddys.ca/a-sm.jpg' }),
    post('older', { date: '2026-12-10', banner: 'cards', image: 'https://media.giddys.ca/b.jpg' }),
    post('untagged', { date: '2026-12-31', image: 'https://media.giddys.ca/c.jpg' }),
  ];
  assert.equal(pickBanners(list).cards.slug, 'newer');
  assert.equal(pickBanners([list[3]]).cards, null);
});

test('banner HTML: the cover linked to the post, the phone copy in srcset, then the blog bubble; fallback has no bubble', () => {
  const html = bannerHtml(cards, post('giddys-blinko-2-0', { title: 'Giddy’s **Blinko** 2.0', date: '2026-12-19', image: 'https://media.giddys.ca/x.jpg', thumb: 'https://media.giddys.ca/x-sm.jpg' }));
  // Cards page: the picture opens the game (Madden, Dec 31: "the image to the game and bubble to the blog")
  assert.match(html, /<a class="page-banner" href="https:\/\/blinko\.giddys\.ca\/" aria-label="Play Giddy's Blinko">/);
  // A page with no imageLink: the picture opens the post
  assert.match(bannerHtml({ ...cards, imageLink: undefined }, post('p', { image: 'https://media.giddys.ca/p.jpg' })), /<a class="page-banner" href="https:\/\/blog\.ofidcrypt\.com\/p"/);
  assert.match(html, /srcset="https:\/\/media\.giddys\.ca\/x-sm\.jpg 640w, https:\/\/media\.giddys\.ca\/x\.jpg 1600w"/);
  assert.match(html, /class="card blog-more" href="https:\/\/blog\.ofidcrypt\.com\/giddys-blinko-2-0"><span class="tagline">Read more on our blog: Giddy’s Blinko 2\.0<\/span><time datetime="2026-12-19">Dec 19, 2026<\/time>/);
  const fb = bannerHtml(cards, null);
  assert.match(fb, /href="https:\/\/blinko\.giddys\.ca\/"/);
  assert.ok(!fb.includes('blog-more'));
});

test('filling a page replaces only what is between its marks, again and again, and refuses a page without them', () => {
  const page = '<div>\n  <!-- page-banner:cards -->\n  old\n  <!-- /page-banner:cards -->\n</div>';
  const one = fillBanner(page, cards, null);
  assert.ok(!one.includes('old') && one.startsWith('<div>\n  <!-- page-banner:cards -->\n  <a class="page-banner"'));
  assert.equal(fillBanner(one, cards, null), one);
  assert.throws(() => fillBanner('<div></div>', cards, null), /needs the marks/);
});

test('every banner page in the site has its marks and the shared styles', () => {
  for (const page of BANNER_PAGES) {
    const html = readFileSync(join(ROOT, page.file), 'utf8');
    assert.ok(html.includes(`<!-- page-banner:${page.id} -->`) && html.includes(`<!-- /page-banner:${page.id} -->`), page.file);
    assert.ok(html.includes('/liquidity/page-banner.css'), `${page.file} links page-banner.css`);
  }
});

test('the build writes the page from the posts it is given (a temp copy of the page)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'banners-'));
  try {
    writeFileSync(join(dir, cards.file), readFileSync(join(ROOT, cards.file), 'utf8'));
    fillPageBanners([post('new-one', { banner: 'cards', image: 'https://media.giddys.ca/n.jpg' })], dir);
    assert.match(readFileSync(join(dir, cards.file), 'utf8'), /class="card blog-more" href="https:\/\/blog\.ofidcrypt\.com\/new-one"/);
    fillPageBanners([], dir);
    assert.match(readFileSync(join(dir, cards.file), 'utf8'), /blinko-banner\.webp/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the Blinko 2.0 post carries its tags and the Cards page banner', () => {
  const p = parsePost(readFileSync(join(ROOT, 'blog/content/giddys-blinko-2-0.md'), 'utf8'), 'giddys-blinko-2-0');
  assert.deepEqual(tagsOf(p.meta).map((t) => t.name), ['Blinko 2.0', 'Cards']);   // Madden, Dec 31: "it should say Blinko 2.0 and cards"
  assert.deepEqual(bannerIdsOf(p.meta), ['cards']);
});

test('tags: shown under the title, in latest.json and search; banners.json names each page banner; tags survive a save', () => {
  const p = post('t', { tags: 'Blinko 2.0, blinko 2.0, Blinko', banner: 'cards', image: 'https://media.giddys.ca/t.jpg' });
  assert.deepEqual(tagsOf(p.meta), [{ id: 'blinko-2-0', name: 'Blinko 2.0' }, { id: 'blinko', name: 'Blinko' }]);
  const files = site([p]);
  assert.match(files['t.html'], /<ul class="post-tags" aria-label="Tags"><li>Blinko 2\.0<\/li><li>Blinko<\/li><\/ul>/);
  assert.deepEqual(JSON.parse(files['latest.json'])[0].tags, ['Blinko 2.0', 'Blinko']);
  assert.deepEqual(JSON.parse(files['search-index.json'])[0].tags, ['Blinko 2.0', 'Blinko']);
  assert.equal(JSON.parse(files['banners.json']).cards.slug, 't');
  const again = parsePost(toMarkdown(p.meta, p.md), 't');
  assert.equal(again.meta.tags, p.meta.tags);
  assert.equal(again.meta.banner, 'cards');
  assert.ok(!site([post('u', {})])['u.html'].includes('post-tags'), 'no tags, no list');
});
