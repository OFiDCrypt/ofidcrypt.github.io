// Builds the OFiDCrypt blog (blog.ofidcrypt.com) from the Markdown files in blog/content, in the same
// Liquidity look as the docs (learn/).
//
//   node blog/src/build.mjs
//
// Writes, inside blog/:
//   <slug>.html         one page per post (same address as on the old HVR blog: blog.ofidcrypt.com/<slug>)
//   index.html          every post, newest first
//   sitemap.xml, feed.xml (RSS), search-index.json, latest.json (the side panel's Read list: titles, dates, pictures, brands, tags),
//   banners.json (which post is each page's top banner)
// and fills the page banners on the website's own pages (blog/src/banners.mjs: e.g. collectibles.html's top banner is the newest
// post tagged "banner: cards"), so a new cover or a newer tagged post changes those pages at the next build.
//
// The pages themselves are made in render.mjs (no Node there), which the blog editor on admin.giddys.ca also uses
// for its previews. The front matter and the Markdown a post can use are described at the top of render.mjs.
// A post with "published: false" is a draft: left out of the live blog, and its old page is removed. Preview builds show drafts
// (showDrafts below), so a draft can be read at <branch>.giddys-ofidcrypt.pages.dev/blog/<slug> before it is published.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePost, sortPosts, isPublished, isDraft, site } from './render.mjs';
import { BANNER_PAGES, pickBanners, fillBanner } from './banners.mjs';

export { SITE, showDate, showTime, stamp, isoStamp, blogInline, body, plainText, parsePost, toMarkdown, rev } from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BLOG = join(HERE, '..');
const ROOT = join(BLOG, '..');
const CONTENT = join(BLOG, 'content');

function readPost(file) {
  const p = parsePost(readFileSync(join(CONTENT, file), 'utf8'), file.replace(/\.md$/, ''));
  for (const img of [p.meta.image, p.meta.thumb, p.meta.share, ...p.gallery].filter(Boolean)) {
    if (!/^https?:\/\//i.test(img) && !existsSync(join(BLOG, img))) throw new Error(`blog/content/${file}: picture ${img} is missing`);
  }
  return p;
}

// Every post file, published or not.
export function allPosts() {
  return sortPosts(readdirSync(CONTENT).filter((f) => f.endsWith('.md')).map(readPost));
}
// The published posts, newest first.
export function posts() {
  return allPosts().filter(isPublished);
}

const write = (rel, text) => { const f = join(BLOG, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };

// Whether this build shows drafts. Never on the live site: only a Cloudflare Pages preview build (CF_PAGES_BRANCH is a branch other
// than the live one, BLOG_LIVE_BRANCH or redesign), or BLOG_SHOW_DRAFTS=1 by hand. BLOG_SHOW_DRAFTS=0 turns them off anywhere.
// GitHub Pages and a plain local build set neither, so they never show drafts. Drafts are not secret: their Markdown is in this
// public repo, and a preview address can be shared, but nobody finds them from the live blog or a search engine (noindex).
export function showDrafts(env = process.env) {
  if (env.BLOG_SHOW_DRAFTS === '0') return false;
  if (env.BLOG_SHOW_DRAFTS === '1') return true;
  const branch = String(env.CF_PAGES_BRANCH || '');
  return !!branch && branch !== String(env.BLOG_LIVE_BRANCH || 'redesign');
}

export function build({ drafts: withDrafts = showDrafts() } = {}) {
  const every = allPosts();
  const list = every.filter(isPublished);
  const drafts = withDrafts ? every.filter(isDraft) : [];
  for (const p of every) if (isDraft(p) && !withDrafts && existsSync(join(BLOG, p.slug + '.html'))) rmSync(join(BLOG, p.slug + '.html'));
  const files = site(list, (path) => existsSync(join(BLOG, path)), { drafts });
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  fillPageBanners(list);
  return list.length;
}

// The website pages with a banner spot (BANNER_PAGES): writes each one's banner from the newest tagged published post (never a
// draft, even on preview builds), or the page's own fallback. Writes a page only when its banner changed.
export function fillPageBanners(list, root = ROOT) {
  const picked = pickBanners(list);
  for (const page of BANNER_PAGES) {
    const file = join(root, page.file);
    const html = readFileSync(file, 'utf8');
    const next = fillBanner(html, page, picked[page.id]);
    if (next !== html) writeFileSync(file, next);
  }
  return picked;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const withDrafts = showDrafts();
  console.log(`Blog built: ${build({ drafts: withDrafts })} posts in blog/${withDrafts ? ` (preview build: ${allPosts().filter(isDraft).length} drafts shown too)` : ''}`);
}
