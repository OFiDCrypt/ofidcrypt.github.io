// Checks the built blog: every post builds, keeps its old blog.ofidcrypt.com address and date, every link
// between posts and every picture exists. Run: node blog/src/check.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, posts, allPosts, blogInline, body, stamp, isoStamp, parsePost, toMarkdown } from './build.mjs';

const BLOG = join(dirname(fileURLToPath(import.meta.url)), '..');
const n = build();

// Every post on the old HVR blog (Dec 19, 2026), with the date it shows there. Same addresses here.
// One exception, on Madden's word (Dec 19): the KIN announcement uses the date its text gives, Mar 29, 2025 (the blog showed Jul 8, 2025).
const OLD = {
  'easy-token-swaps-our-liquidity-pairs': '2026-08-01', 'the-ofidcrypt-mission': '2026-07-19', 'ofidcrypt-articles': '2026-06-18',
  'readme-welcome': '2026-06-11', 'why-crypto-prices-go-up-and-why-its-not-magic': '2026-03-30', 'article-a-beginners-intro-to-cryptocurrency': '2026-03-30',
  'exp-learntm-the-risks-of-meme-coins': '2026-03-30', 'ep-learntm-crypto-101-fundamentals-breaking-barriers': '2026-03-30', 'ep-learn-what-is-solana': '2026-03-28',
  'now-on-tiktok-the-ofid-kid': '2026-03-27', 'concept-exp-wallet-feat-create-spectate': '2026-03-27', 'introducing-giddy-tales': '2026-03-27',
  'new-ofid-bouncy-ball-epb': '2026-01-06', 'new-partnership-dobby-token-on-spl': '2026-01-02', 'rebuilding-together-the-rebirth-of-kin-in-one-kin-community': '2026-01-02',
  'x-spaces-discuss-our-future': '2026-01-02', 'an-inevitable-prediction-the-perfect-loop': '2025-12-29',
  'fixed-pie-expanding-pie-the-illusion-of-wealth-creation-from-a-crypto-commerce-perspective': '2025-10-02', 'an-intro-to-ofidcrypt-epb-the-vision': '2025-09-25',
  'the-ultimate-web3-trivia-showdown-by-w3f': '2025-09-19', 'the-harsh-reality-of-token-launches-what-every-creator-needs-to-know': '2025-08-24',
  'microeconomies-growing-wealth-without-the-crypto-trading-magic-trick': '2025-08-07', 'speaking-for-a-community-partner-a-kin-announcement': '2025-03-29',
  'shaping-the-future-of-digital-identity-finance-through-media': '2025-05-29', 'claim-1-of-160-founding-members-plaques': '2025-05-20',
  'expb-on-jupiter-verification': '2025-05-08', 'canada-launches-solana-etfs': '2025-04-15', 'ep-web3tm-docs-whitepaper-public': '2025-04-07',
  'its-official-hvr-site-partnership-announced': '2025-03-25', 'ofidcrypt-evolving-with-web3': '2025-03-18',
  'blockchain-education-a-necessity-for-the-next-generation': '2025-03-17', 'crypto-vs-bank-system-same-but-different': '2024-12-11',
};
const list = posts();
const slugs = new Set(list.map((p) => p.slug));
// A post unpublished in the blog editor (published: false) is left out on purpose.
const hidden = new Set(allPosts().filter((p) => !slugs.has(p.slug)).map((p) => p.slug));
for (const s of hidden) console.log(`blog: /${s} is unpublished, so it is not on the blog`);
for (const [s, d] of Object.entries(OLD)) {
  if (hidden.has(s)) continue;
  assert.ok(slugs.has(s), `old blog post /${s} is missing`);
  assert.equal(list.find((p) => p.slug === s).meta.date, d, `/${s} should keep its original date ${d}`);
}
// Newest first
for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].meta.date >= list[i].meta.date, 'posts are not newest first');

let links = 0;
for (const page of ['index', ...slugs]) {
  const file = join(BLOG, page + '.html');
  assert.ok(existsSync(file), `${page}.html was not built`);
  const html = readFileSync(file, 'utf8');
  assert.doesNotMatch(html, /[\u0000-\u0006]|\\\*|~~/, `${page}: Markdown left in the page`);
  for (const [, raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = raw.replace(/&amp;/g, '&');
    if (/^(https?:|mailto:|tel:|#)/.test(href) || href.startsWith('/')) continue;
    const path = href.split('#')[0];
    if (path === './') continue;
    if (/\.(webp|xml|json)$/.test(path)) { assert.ok(existsSync(join(BLOG, path)), `${page}: missing file ${path}`); links++; continue; }
    assert.ok(slugs.has(path), `${page}: link to missing post ${path}`);
    links++;
  }
}
for (const p of list) {
  const html = readFileSync(join(BLOG, p.slug + '.html'), 'utf8');
  assert.ok(html.includes(stamp(p.meta)), `${p.slug}: date not shown`);
  assert.ok(html.includes(`"datePublished":"${isoStamp(p.meta)}"`), `${p.slug}: datePublished missing`);
}

// The Markdown reader
assert.equal(blogInline('a \\*b\\* ~~c~~ **d** [e](/x)'), 'a *b* <del>c</del> <strong>d</strong> <a href="x">e</a>');
assert.equal(body('one\ntwo\n\n## Three').html, '<p>one<br>\ntwo</p>\n<h2 id="three">Three</h2>');
// What the blog editor writes: subheadings, quotes, lists, pictures, videos and video links
assert.equal(body('## Head\nText right under').html, '<h2 id="head">Head</h2>\n<p>Text right under</p>');
assert.equal(body('### Sub').html, '<h3 id="sub">Sub</h3>');
assert.equal(body('> a *b*\n> c').html, '<blockquote><p>a <em>b</em><br>\nc</p></blockquote>');
assert.equal(body('- a\n- **b**').html, '<ul><li>a</li><li><strong>b</strong></li></ul>');
assert.equal(body('3. a\n4. b').html, '<ol start="3"><li>a</li><li>b</li></ol>');
assert.equal(body('![A cat](https://media.giddys.ca/ofidcrypt/blog/cat.webp)').html, '<figure class="post-media post-picture"><a href="https://media.giddys.ca/ofidcrypt/blog/cat.webp" target="_blank" rel="noopener" aria-label="Open the picture full size"><img src="https://media.giddys.ca/ofidcrypt/blog/cat.webp" alt="A cat" loading="lazy" decoding="async"></a><figcaption>A cat</figcaption></figure>');
assert.match(body('![](https://media.giddys.ca/ofidcrypt/blog/v.mp4 "https://media.giddys.ca/ofidcrypt/blog/v.webp")').html, /<video controls playsinline preload="none" poster="https:\/\/media\.giddys\.ca\/ofidcrypt\/blog\/v\.webp"><source src="https:\/\/media\.giddys\.ca\/ofidcrypt\/blog\/v\.mp4" type="video\/mp4"><\/video>/);
assert.match(body('![Trailer](https://youtu.be/dQw4w9WgXcQ)').html, /src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
assert.match(body('![x](https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3)').html, /embed\/dQw4w9WgXcQ"/);
assert.match(body('![x](https://vimeo.com/76979871)').html, /player\.vimeo\.com\/video\/76979871/);
assert.doesNotMatch(body('![x](javascript:alert(1))').html, /<img|<video|<iframe/);
assert.doesNotMatch(body('![x](https://a.b/c.webp" onerror="x)').html, /onerror="/);
// Front matter round trip, with a time
const tp = parsePost(toMarkdown({ title: 'A "quoted": title', description: 'd', date: '2026-12-19', time: '14:05', zone: '-07:00', zonename: 'MST' }, 'Hi'), 't');
assert.equal(tp.meta.title, 'A "quoted": title');
assert.equal(stamp(tp.meta), '<time datetime="2026-12-19T14:05-07:00">Dec 19, 2026 at 2:05 PM Pacific Time</time>');
// Shown on BC's clock whatever zone it was saved in (here Toronto in summer, so three hours back and a day earlier)
assert.equal(stamp({ date: '2025-07-01', time: '00:30', zone: '-04:00', zonename: 'EDT' }), '<time datetime="2025-07-01T00:30-04:00">Jun 30, 2025 at 9:30 PM Pacific Time</time>');

const idx = JSON.parse(readFileSync(join(BLOG, 'search-index.json'), 'utf8'));
assert.equal(idx.length, n);
assert.match(readFileSync(join(BLOG, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/blog\.ofidcrypt\.com\/readme-welcome<\/loc><lastmod>2026-06-11<\/lastmod>/);
assert.match(readFileSync(join(BLOG, 'feed.xml'), 'utf8'), /<pubDate>Sat, 01 Aug 2026 12:00:00 GMT<\/pubDate>/);
console.log(`blog: ${n} posts built, all ${Object.keys(OLD).length - [...hidden].filter((s) => s in OLD).length} old addresses and dates kept, ${links} links and pictures checked`);
