// Checks the built blog: every post builds, keeps its old blog.ofidcrypt.com address and date, every link
// between posts and every picture exists. Run: node blog/src/check.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, posts, blogInline, body, showDate } from './build.mjs';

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
for (const [s, d] of Object.entries(OLD)) {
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
  assert.match(html, new RegExp(`<time datetime="${p.meta.date}">${showDate(p.meta.date)}</time>`), `${p.slug}: date not shown`);
  assert.match(html, new RegExp(`"datePublished":"${p.meta.date}"`), `${p.slug}: datePublished missing`);
}

// The Markdown reader
assert.equal(blogInline('a \\*b\\* ~~c~~ **d** [e](/x)'), 'a *b* <del>c</del> <strong>d</strong> <a href="x">e</a>');
assert.equal(body('one\ntwo\n\n## Three').html, '<p>one<br>\ntwo</p>\n<h2 id="three">Three</h2>');

const idx = JSON.parse(readFileSync(join(BLOG, 'search-index.json'), 'utf8'));
assert.equal(idx.length, n);
assert.match(readFileSync(join(BLOG, 'sitemap.xml'), 'utf8'), /<loc>https:\/\/blog\.ofidcrypt\.com\/readme-welcome<\/loc><lastmod>2026-06-11<\/lastmod>/);
assert.match(readFileSync(join(BLOG, 'feed.xml'), 'utf8'), /<pubDate>Sat, 01 Aug 2026 12:00:00 GMT<\/pubDate>/);
console.log(`blog: ${n} posts built, all ${Object.keys(OLD).length} old addresses and dates kept, ${links} links and pictures checked`);
