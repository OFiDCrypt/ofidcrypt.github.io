// Builds the OFiDCrypt blog (blog.ofidcrypt.com) from the Markdown files in blog/content, in the same
// Liquidity look as the docs (learn/).
//
//   node blog/src/build.mjs
//
// Writes, inside blog/:
//   <slug>.html         one page per post (same address as on the old HVR blog: blog.ofidcrypt.com/<slug>)
//   index.html          every post, newest first
//   sitemap.xml, feed.xml (RSS), search-index.json
//
// A post is blog/content/<slug>.md with front matter:
//   title, description, date (YYYY-MM-DD, the date the post was first published on the old blog),
//   order (listing order on the old blog, breaks ties between posts of the same day),
//   image (top picture, also the card and share picture), gallery (more pictures, comma separated),
//   source (the post's address on the old blog), video (set when the old post had a video not moved yet).
// Body: "## " headings and paragraphs. Inside a paragraph, every new line is a line break, as on the old blog.
// Inline: **bold**, *italic*, ~~struck~~, `code`, [links](...). A link to "/<slug>" goes to another post.
// A backslash keeps a character as typed: \* \` \[ \].

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inline, slug as headingId } from '../../learn/src/build.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BLOG = join(HERE, '..');
const CONTENT = join(BLOG, 'content');
export const SITE = 'https://blog.ofidcrypt.com';
const DOCS = 'https://docs.ofidcrypt.com';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const showDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

// ---------- Markdown ----------
const KEEP = { '*': '\u0001', '`': '\u0002', '[': '\u0003', ']': '\u0004', '\\': '\u0005' };
export function blogInline(text, ctx = { prefix: '' }) {
  let s = String(text).replace(/\\([*`\[\]\\])/g, (_, c) => KEEP[c]);
  const dels = [];
  s = s.replace(/~~(.+?)~~/g, (_, t) => { dels.push(t); return `\u0006${dels.length - 1}\u0006`; });
  s = inline(s, ctx);
  s = s.replace(/\u0006(\d+)\u0006/g, (_, i) => `<del>${blogInline(dels[+i], ctx)}</del>`);
  for (const [c, k] of Object.entries(KEEP)) s = s.split(k).join(c === '\\' ? '\\' : c);
  return s;
}

export function body(md, ctx = { prefix: '' }) {
  const out = [];
  const toc = [];
  for (const block of md.split(/\n\s*\n/)) {
    const b = block.trim();
    if (!b) continue;
    const h = b.match(/^(#{2,4})\s+(.*)$/);
    if (h && !b.includes('\n')) {
      const id = headingId(h[2].replace(/\\(.)/g, '$1'));
      if (h[1].length === 2) toc.push({ id, text: h[2].replace(/\\(.)/g, '$1') });
      out.push(`<h${h[1].length} id="${id}">${blogInline(h[2], ctx)}</h${h[1].length}>`);
      continue;
    }
    out.push(`<p>${b.split('\n').map((l) => blogInline(l.trim(), ctx)).join('<br>\n')}</p>`);
  }
  return { html: out.join('\n'), toc };
}

export function plainText(md) {
  return md.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\\([*`\[\]\\])/g, '$1').replace(/\*\*|~~|`|^#+\s*/gm, '').replace(/\s+/g, ' ').trim();
}

// ---------- Posts ----------
function readPost(file) {
  const src = readFileSync(join(CONTENT, file), 'utf8').replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error(`blog/content/${file} needs a front matter block`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = /^"/.test(kv[2]) ? JSON.parse(kv[2]) : kv[2];
  }
  for (const k of ['title', 'description', 'date']) if (!meta[k]) throw new Error(`blog/content/${file} is missing "${k}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`blog/content/${file}: date must be YYYY-MM-DD`);
  const slug = file.replace(/\.md$/, '');
  const gallery = meta.gallery ? meta.gallery.split(',').map((s) => s.trim()).filter(Boolean) : [];
  for (const img of [meta.image, ...gallery].filter(Boolean)) if (!existsSync(join(BLOG, img))) throw new Error(`blog/content/${file}: picture ${img} is missing`);
  return { slug, meta, gallery, md: src.slice(m[0].length).trim() };
}

export function posts() {
  return readdirSync(CONTENT).filter((f) => f.endsWith('.md')).map(readPost)
    .sort((a, b) => b.meta.date.localeCompare(a.meta.date) || (+a.meta.order || 0) - (+b.meta.order || 0) || a.slug.localeCompare(b.slug));
}

function sidebar(list, current) {
  const years = [];
  for (const p of list) {
    const y = p.meta.date.slice(0, 4);
    if (!years.length || years[years.length - 1].y !== y) years.push({ y, items: [] });
    years[years.length - 1].items.push(p);
  }
  return `<a href="./"${current === '' ? ' aria-current="page"' : ''}>All posts</a>` + years.map(({ y, items }) => `<p class="side-group">${y}</p>${items.map((p) => `<a href="${esc(p.slug)}"${p.slug === current ? ' aria-current="page"' : ''}>${esc(p.meta.title)}</a>`).join('')}`).join('');
}

function shell({ title, description, url, image, type, jsonld, current, list, main, toc = [] }) {
  const tocHtml = toc.length > 1 ? `<nav class="toc" aria-label="On this page"><p class="side-group">On this page</p>${toc.map((x) => `<a href="#${x.id}">${esc(x.text)}</a>`).join('')}</nav>` : '';
  const share = image ? `${SITE}/${image}` : 'https://www.ofidcrypt.com/brands/ofidcrypt/media/ofidcrypt-logo.webp';
  return `<!DOCTYPE html>
<html lang="en-CA" data-base="./">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#0b0616">
  <link rel="canonical" href="${esc(url)}">
  <link rel="alternate" type="application/rss+xml" title="OFiDCrypt Blog" href="feed.xml">
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="OFiDCrypt Blog">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="${esc(share)}">
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
  <link rel="icon" href="/favicon.png">
  <link rel="stylesheet" href="/brands/ofidcrypt/brand.css">
  <link rel="stylesheet" href="/liquidity/core.css">
  <link rel="stylesheet" href="/liquidity/docs.css">
  <link rel="stylesheet" href="/liquidity/blog.css">
  <script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>
</head>
<body class="docs blog">
  <a class="skip" href="#content">Skip to the page</a>
  <header class="header">
    <div class="wrap wrap-wide">
      <a class="brand" href="./" aria-label="OFiDCrypt Blog home">
        <img src="/brands/ofidcrypt/media/ofidcrypt-logo.webp" alt="" width="36" height="36">
        OFiDCrypt <span class="brand-sub">Blog</span>
      </a>
      <div class="header-tools">
        <button class="search-btn" type="button" aria-haspopup="dialog" aria-controls="search"><span aria-hidden="true">⌕</span> Search</button>
        <nav class="nav" aria-label="Main">
          <a href="https://www.ofidcrypt.com/">OFiDCrypt</a>
          <a href="${DOCS}/">Docs</a>
          <a href="https://giddys.ca/">Giddy's</a>
        </nav>
        <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Menu"><span></span></button>
      </div>
    </div>
  </header>
  <nav class="sheet docs-sheet" id="menu" aria-label="Blog posts">
    ${sidebar(list, current)}
    <p class="side-group">More</p>
    <a href="https://www.ofidcrypt.com/">OFiDCrypt home</a>
    <a href="${DOCS}/">OFiDCrypt Docs</a>
    <a href="https://giddys.ca/">Giddy's</a>
  </nav>
  <div class="search" id="search" role="dialog" aria-modal="true" aria-label="Search the blog" hidden>
    <div class="search-box">
      <input type="search" id="search-input" placeholder="Search the blog" autocomplete="off" aria-label="Search the blog">
      <button class="search-close" type="button" aria-label="Close search">Esc</button>
    </div>
    <div class="search-results" id="search-results" aria-live="polite"></div>
  </div>
  <div class="wrap wrap-wide docs-layout">
    <nav class="side" aria-label="Blog posts">${sidebar(list, current)}</nav>
    <main id="content" class="doc">
${main}
    </main>
    ${tocHtml}
  </div>
  <footer class="footer">
    <div class="wrap wrap-wide">
      <nav aria-label="Footer">
        <a href="https://www.ofidcrypt.com/">OFiDCrypt</a>
        <a href="${DOCS}/">Docs</a>
        <a href="https://giddys.ca/">Giddy's</a>
        <a href="feed.xml">RSS feed</a>
        <a href="https://t.me/OFiDBall">Telegram</a>
        <a href="https://x.com/OFiDCrypt">X @OFiDCrypt</a>
      </nav>
      <p>© <span id="year">2026</span> OFiDCrypt. Made in Canada. Nothing on this blog is financial advice.</p>
    </div>
  </footer>
  <script src="/liquidity/core.js" defer></script>
  <script src="/liquidity/docs.js" defer></script>
</body>
</html>
`;
}

const author = { '@type': 'Organization', name: 'OFiDCrypt', url: 'https://www.ofidcrypt.com/' };

function postPage(p, n, list) {
  const { html, toc } = body(p.md, { prefix: '', toc: [] });
  const url = `${SITE}/${p.slug}`;
  const newer = list[n - 1];
  const older = list[n + 1];
  const pn = [
    newer ? `<a class="pn pn-prev" href="${esc(newer.slug)}"><span>Newer</span>${esc(newer.meta.title)}</a>` : '<span></span>',
    older ? `<a class="pn pn-next" href="${esc(older.slug)}"><span>Older</span>${esc(older.meta.title)}</a>` : '<span></span>',
  ].join('');
  const hero = p.meta.image ? `<figure class="post-hero"><img src="${esc(p.meta.image)}" alt="" width="1200" height="1200" decoding="async"></figure>` : '';
  const gallery = p.gallery.length ? `<div class="post-gallery">${p.gallery.map((g) => `<figure><img src="${esc(g)}" alt="" loading="lazy" decoding="async"></figure>`).join('')}</div>` : '';
  const main = `      <p class="crumb"><a href="./">Blog</a></p>
      <h1>${blogInline(p.meta.title)}</h1>
      <p class="byline">By OFiDCrypt · <time datetime="${p.meta.date}">${showDate(p.meta.date)}</time></p>
      ${hero}
      <div class="doc-body post-body">
${html}
      </div>
      ${gallery}
      <nav class="prev-next" aria-label="More posts">${pn}</nav>
      <p class="doc-meta">First posted <time datetime="${p.meta.date}">${showDate(p.meta.date)}</time> on the OFiDCrypt blog · Questions: <a href="mailto:me@ofidcrypt.com">me@ofidcrypt.com</a></p>`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.meta.title, description: p.meta.description, datePublished: p.meta.date, author, publisher: author, mainEntityOfPage: url, url, ...(p.meta.image ? { image: `${SITE}/${p.meta.image}` } : {}) };
  return { html: shell({ title: `${p.meta.title} | OFiDCrypt Blog`, description: p.meta.description, url, image: p.meta.image, type: 'article', jsonld, current: p.slug, list, main, toc }), toc };
}

function indexPage(list) {
  const cards = list.map((p) => {
    const thumb = p.meta.image ? p.meta.image.replace(/\.webp$/, '-sm.webp') : null;
    const pic = thumb && existsSync(join(BLOG, thumb))
      ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async" width="640" height="640">`
      : `<span class="post-card-blank" aria-hidden="true">${esc(p.meta.title.replace(/[^\p{L}\p{N}]/gu, '').charAt(0) || 'O')}</span>`;
    return `<a class="card post-card" href="${esc(p.slug)}">${pic}<span class="post-card-date"><time datetime="${p.meta.date}">${showDate(p.meta.date)}</time></span><h2>${blogInline(p.meta.title)}</h2><p>${esc(p.meta.description)}</p></a>`;
  }).join('\n');
  const main = `      <p class="crumb">OFiDCrypt</p>
      <h1>Blog</h1>
      <p class="lede">News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy's. ${list.length} posts, newest first.</p>
      <div class="post-grid">
${cards}
      </div>`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'Blog', name: 'OFiDCrypt Blog', url: `${SITE}/`, publisher: author, blogPost: list.map((p) => ({ '@type': 'BlogPosting', headline: p.meta.title, datePublished: p.meta.date, url: `${SITE}/${p.slug}` })) };
  return shell({ title: 'Blog | OFiDCrypt', description: 'News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy\'s.', url: `${SITE}/`, image: null, type: 'website', jsonld, current: '', list, main });
}

const write = (rel, text) => { const f = join(BLOG, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };

export function build() {
  const list = posts();
  const index = [];
  list.forEach((p, n) => {
    const { html, toc } = postPage(p, n, list);
    write(p.slug + '.html', html);
    index.push({ url: p.slug, title: p.meta.title, group: showDate(p.meta.date), description: p.meta.description, headings: toc, text: plainText(p.md) });
  });
  write('index.html', indexPage(list));
  write('search-index.json', JSON.stringify(index));
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc></url>\n${list.map((p) => `  <url><loc>${SITE}/${p.slug}</loc><lastmod>${p.meta.date}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  const rfc = (iso) => new Date(iso + 'T12:00:00Z').toUTCString();
  write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n<channel>\n  <title>OFiDCrypt Blog</title>\n  <link>${SITE}/</link>\n  <description>News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy's.</description>\n  <language>en-ca</language>\n${list.map((p) => `  <item>\n    <title>${esc(p.meta.title)}</title>\n    <link>${SITE}/${p.slug}</link>\n    <guid>${SITE}/${p.slug}</guid>\n    <pubDate>${rfc(p.meta.date)}</pubDate>\n    <description>${esc(p.meta.description)}</description>\n  </item>`).join('\n')}\n</channel>\n</rss>\n`);
  return list.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log(`Blog built: ${build()} posts in blog/`);
}
