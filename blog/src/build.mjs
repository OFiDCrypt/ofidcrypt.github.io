// Builds the OFiDCrypt blog (blog.ofidcrypt.com) from the Markdown files in blog/content, in the same
// Liquidity look as the docs (learn/).
//
//   node blog/src/build.mjs
//
// Writes, inside blog/:
//   <slug>.html         one page per post (same address as on the old HVR blog: blog.ofidcrypt.com/<slug>)
//   index.html          every post, newest first
//   sitemap.xml, feed.xml (RSS), search-index.json, latest.json (the side panel's Read list: titles, dates, pictures, brands)
//
// The pages themselves are made in render.mjs (no Node there), which the blog editor on admin.giddys.ca also uses
// for its previews. The front matter and the Markdown a post can use are described at the top of render.mjs.
// A post with "published: false" is left out, and its old page is removed.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePost, sortPosts, isPublished, site } from './render.mjs';

export { SITE, showDate, showTime, stamp, isoStamp, blogInline, body, plainText, parsePost, toMarkdown, rev } from './render.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BLOG = join(HERE, '..');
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

export function build() {
  const every = allPosts();
  const list = every.filter(isPublished);
  for (const p of every) if (!isPublished(p) && existsSync(join(BLOG, p.slug + '.html'))) rmSync(join(BLOG, p.slug + '.html'));
  const files = site(list, (path) => existsSync(join(BLOG, path)));
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  return list.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`Blog built: ${build()} posts in blog/`);
}
