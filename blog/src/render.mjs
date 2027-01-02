// The blog's pages, built from posts in memory. No Node here: blog/src/build.mjs (the site build) and the blog
// editor's Pages Function (functions/admin/api/blog, for previews) both use this file, so a preview looks exactly
// like the published page.
//
// A post is { slug, meta, gallery, md }. meta comes from the front matter:
//   title, description, date (YYYY-MM-DD), and optional time (HH:MM, 24-hour), zone (UTC offset like -07:00) and
//   zonename (MST), order (breaks ties on the same day), image (top picture; also the card and share picture),
//   link (optional, https only: a tap on the top picture opens that page),
//   thumb (smaller card picture), share (the 1200 x 630 JPEG share card shown when the post's link is shared; the
//   blog editor makes one from each new cover, and media/share/<slug>.jpg for the older posts), gallery (more
//   pictures, comma separated), source, video, published (false: a draft, kept off the live blog; see isDraft),
//   brands (whose post it is, for the brand chips on the blog and in the side panel: giddys, ofidcrypt, or both as
//   "giddys, ofidcrypt"; left out, a post is OFiDCrypt's. Madden, Dec 27: split the blog into OFiDCrypt and Giddy's with tags),
//   tags (product tags, comma separated, shown under the post's title: "Blinko 2.0, Blinko"; see tagsOf),
//   banner (page ids this post is the top banner of, e.g. "cards" for giddys.ca/collectibles; see blog/src/banners.mjs).
// Body: paragraphs (every new line is a line break, as on the old blog), "## " heading, "### " subheading,
// "> " quote, "- " or "1. " list, and a line with only ![caption](address) for a picture, a video
// (.mp4/.webm, with ![caption](video.mp4 "poster.webp")) or a YouTube or Vimeo link.
// Inline: **bold**, *italic*, ~~struck~~, `code`, [links](...). A link to "/<slug>" goes to another post.
// A backslash keeps a character as typed: \* \` \[ \].

import { inline, slug as headingId } from '../../learn/src/markdown.mjs';
import { appBar } from '../../learn/src/appbar.mjs';
import { ASSETS_V, sharedStyles } from '../../learn/src/assets.mjs';
import { footerHtml } from '../../brands/ofidcrypt/footer.mjs';
import { shareBar, shareJump } from '../../liquidity/share.mjs';
import { pickBanners, bannerInfo } from './banners.mjs';

export const SITE = 'https://blog.ofidcrypt.com';
// Bump when liquidity/docs.css, blog.css, share.css or share.js change, so phones that kept an older copy fetch the new one.
export { ASSETS_V };   // the version mark shared with the docs (learn/src/assets.mjs)
const DOCS = 'https://docs.ofidcrypt.com';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const showDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
export const showTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// A picture given as a path inside blog/ (media/x.webp) or as a full address (https://media.giddys.ca/...).
export const absUrl = (src) => (/^https?:\/\//i.test(src) ? src : `${SITE}/${src}`);
// The full publish time when the post has one (2026-12-19T14:05-07:00), otherwise the day.
export const isoStamp = (meta) => (meta.time ? `${meta.date}T${meta.time}${meta.zone || ''}` : meta.date);
// The date (and time) as shown on a post.
export function stamp(meta) {
  if (!meta.time) return `<time datetime="${meta.date}">${showDate(meta.date)}</time>`;
  return `<time datetime="${esc(isoStamp(meta))}">${showDate(meta.date)} at ${showTime(meta.time)}${meta.zonename ? ' ' + esc(meta.zonename) : ''}</time>`;
}
// A short fingerprint of a post (FNV-1a), written into its page so the editor can tell when a change is live.
export function rev(p) {
  const text = JSON.stringify([p.meta, p.md]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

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

const MEDIA = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/;
const safeSrc = (src) => /^(https:\/\/|media\/)/i.test(src) && !/["<>\s]/.test(src);
// A picture, video or YouTube/Vimeo video on a line of its own.
export function media(caption, src, poster) {
  if (!safeSrc(src)) return `<p>${esc(caption || src)}</p>`;
  const cap = caption ? `<figcaption>${blogInline(caption)}</figcaption>` : '';
  const yt = src.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  const vimeo = src.match(/^https:\/\/(?:www\.)?(?:player\.)?vimeo\.com\/(?:video\/)?(\d+)/i);
  if (yt || vimeo) {
    const frame = yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : `https://player.vimeo.com/video/${vimeo[1]}`;
    return `<figure class="post-media post-embed"><div class="post-embed-frame"><iframe src="${frame}" title="${esc(caption || 'Video')}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>${cap}</figure>`;
  }
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(src)) {
    const type = /\.webm(\?|$)/i.test(src) ? 'video/webm' : 'video/mp4';
    const pic = poster && safeSrc(poster) ? ` poster="${esc(poster)}"` : '';
    return `<figure class="post-media"><video controls playsinline preload="none"${pic}><source src="${esc(src)}" type="${type}"></video>${cap}</figure>`;
  }
  // Pictures keep their own shape (wide, tall or square); a tall one is held to most of the screen's height,
  // and a tap opens it full size.
  const href = /^media\//.test(src) ? src : esc(src);
  return `<figure class="post-media post-picture"><a href="${href}" target="_blank" rel="noopener" aria-label="Open the picture full size"><img src="${esc(src)}" alt="${esc(caption)}" loading="lazy" decoding="async"></a>${cap}</figure>`;
}

export function body(md, ctx = { prefix: '' }) {
  const out = [];
  const toc = [];
  const blocks = [];
  // A heading or a picture line starts its own block even with no blank line around it.
  for (const block of md.split(/\n\s*\n/)) {
    let cur = [];
    for (const line of block.split('\n')) {
      const own = /^#{2,4}\s+\S/.test(line.trim()) || MEDIA.test(line.trim());
      if (own) { if (cur.length) blocks.push(cur.join('\n')); blocks.push(line); cur = []; } else cur.push(line);
    }
    if (cur.length) blocks.push(cur.join('\n'));
  }
  for (const block of blocks) {
    const b = block.trim();
    if (!b) continue;
    const lines = b.split('\n').map((l) => l.trim());
    const h = b.match(/^(#{2,4})\s+(.*)$/);
    if (h && !b.includes('\n')) {
      const id = headingId(h[2].replace(/\\(.)/g, '$1'));
      if (h[1].length === 2) toc.push({ id, text: h[2].replace(/\\(.)/g, '$1') });
      out.push(`<h${h[1].length} id="${id}">${blogInline(h[2], ctx)}</h${h[1].length}>`);
      continue;
    }
    const m = lines.length === 1 && lines[0].match(MEDIA);
    if (m) { out.push(media(m[1], m[2], m[3])); continue; }
    if (lines.every((l) => /^>/.test(l))) {
      out.push(`<blockquote><p>${lines.map((l) => blogInline(l.replace(/^>\s?/, ''), ctx)).join('<br>\n')}</p></blockquote>`);
      continue;
    }
    if (lines.every((l) => /^[-*•]\s+\S/.test(l)) && /^[-*]/.test(lines[0])) {
      out.push(`<ul>${lines.map((l) => `<li>${blogInline(l.replace(/^[-*•]\s+/, ''), ctx)}</li>`).join('')}</ul>`);
      continue;
    }
    if (lines.every((l) => /^\d+[.)]\s+\S/.test(l))) {
      const first = parseInt(lines[0], 10);
      out.push(`<ol${first !== 1 ? ` start="${first}"` : ''}>${lines.map((l) => `<li>${blogInline(l.replace(/^\d+[.)]\s+/, ''), ctx)}</li>`).join('')}</ol>`);
      continue;
    }
    out.push(`<p>${lines.map((l) => blogInline(l, ctx)).join('<br>\n')}</p>`);
  }
  return { html: out.join('\n'), toc };
}

// A title as plain text for share tags and share links (Markdown marks and backslashes taken out).
export const plainTitle = (t) => String(t).replace(/\\([*`\[\]\\])/g, '$1').replace(/\*\*|~~|`/g, '').trim();

export function plainText(md) {
  return md.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\\([*`\[\]\\])/g, '$1').replace(/\*\*|~~|`|^#+\s*|^>\s?/gm, '').replace(/\s+/g, ' ').trim();
}

// ---------- Posts ----------
// Reads one post's Markdown file. Throws with a plain message when something required is missing.
export function parsePost(src, slug) {
  src = String(src).replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error(`blog/content/${slug}.md needs a front matter block`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = /^"/.test(kv[2]) ? JSON.parse(kv[2]) : kv[2];
  }
  for (const k of ['title', 'description', 'date']) if (!meta[k]) throw new Error(`blog/content/${slug}.md is missing "${k}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`blog/content/${slug}.md: date must be YYYY-MM-DD`);
  if (meta.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(meta.time)) throw new Error(`blog/content/${slug}.md: time must be HH:MM`);
  if (meta.zone && !/^[+-]\d{2}:\d{2}$/.test(meta.zone)) throw new Error(`blog/content/${slug}.md: zone must look like -07:00`);
  const gallery = meta.gallery ? meta.gallery.split(',').map((s) => s.trim()).filter(Boolean) : [];
  return { slug, meta, gallery, md: src.slice(m[0].length).trim() };
}

export const isPublished = (p) => String(p.meta.published ?? 'true').toLowerCase() !== 'false';
// A draft: saved with published: false (the editor's Save as draft, an approved suggestion, or an unpublished post). The live blog
// never shows one; preview builds can (blog/src/build.mjs showDrafts), and the editor's Preview does, both with the Draft note on top.
export const isDraft = (p) => !isPublished(p);

// ---------- Brands ----------
// Whose post it is: the brand chips' ids, in this order. A post with no brands line is OFiDCrypt's.
export const BRANDS = Object.freeze([{ id: 'giddys', name: "Giddy's" }, { id: 'ofidcrypt', name: 'OFiDCrypt' }]);
export function brandsOf(meta) {
  const ids = String(meta.brands || '').toLowerCase().split(',').map((s) => s.trim()).filter((id) => BRANDS.some((b) => b.id === id));
  return ids.length ? [...new Set(ids)] : ['ofidcrypt'];
}

// ---------- Tags ----------
// Product tags (Madden, Dec 31: "Add tags to the blog section and append blinko 2.0 to that post"): the "tags" line, comma
// separated, as typed ("Blinko 2.0, Blinko"). Each tag keeps its words for showing and gets an id for matching (blinko-2-0).
// Brands stay their own line (brandsOf); a page banner is the "banner" line (blog/src/banners.mjs).
export const tagId = (name) => String(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function tagsOf(meta) {
  const seen = new Set();
  return String(meta.tags || '').split(',').map((s) => s.trim().slice(0, 40)).filter(Boolean)
    .map((name) => ({ id: tagId(name), name })).filter((t) => t.id && !seen.has(t.id) && seen.add(t.id));
}
// The tag chips under a post's title (liquidity/blog.css .post-tags). Plain labels for now, not links.
const tagChips = (meta) => {
  const tags = tagsOf(meta);
  return tags.length ? `<ul class="post-tags" aria-label="Tags">${tags.map((t) => `<li>${esc(t.name)}</li>`).join('')}</ul>` : '';
};

// Newest first. Same day: the later time first, then the old blog's order.
export function sortPosts(list) {
  // newest first: date, then time, then the post's own order number, then its name
  return list.slice().sort((a, b) => b.meta.date.localeCompare(a.meta.date)
    || (b.meta.time || '').localeCompare(a.meta.time || '')
    || (+a.meta.order || 0) - (+b.meta.order || 0)
    || a.slug.localeCompare(b.slug));
}

// Writes a post back to Markdown (the editor saves through this). Values are quoted so any character is safe.
const FIELDS = ['title', 'description', 'date', 'time', 'zone', 'zonename', 'order', 'brands', 'tags', 'banner', 'image', 'thumb', 'share', 'link', 'gallery', 'source', 'video', 'published'];
export function toMarkdown(meta, md) {
  const keys = [...FIELDS.filter((k) => k in meta), ...Object.keys(meta).filter((k) => !FIELDS.includes(k))];
  const lines = keys.filter((k) => /^\w+$/.test(k) && meta[k] !== undefined && meta[k] !== null && meta[k] !== '').map((k) => {
    const v = String(meta[k]).replace(/[\r\n]+/g, ' ');
    return /^(date|time|zone|order|published)$/.test(k) || (/^[\w./:-]+$/.test(v) && !/^"/.test(v)) ? `${k}: ${v}` : `${k}: ${JSON.stringify(v)}`;
  });
  return `---\n${lines.join('\n')}\n---\n\n${String(md).replace(/\r\n/g, '\n').trim()}\n`;
}

// Main sites: the same links top of the sidebar and the phone menu (one line each).
const mainSites = () => ['<p class="side-group">Main sites</p>', '<a href="https://www.ofidcrypt.com/">OFiDCrypt home</a>', '<a href="https://giddys.ca/">Giddy\'s home</a>', `<a href="${DOCS}/">OFiDCrypt Docs</a>`];

// The post list for the sidebar and the phone menu, grouped by year, one line each. Each post line carries its brands and its
// year, so liquidity/blog-brands.js can show only the picked brand's posts (and hide a year with none left).
function sidebar(list, current) {
  const years = [];
  for (const p of list) {
    const y = p.meta.date.slice(0, 4);
    if (!years.length || years[years.length - 1].y !== y) years.push({ y, items: [] });
    years[years.length - 1].items.push(p);
  }
  return [
    `<a href="./" data-all${current === '' ? ' aria-current="page"' : ''}>All posts</a>`,
    `<a href="suggest"${current === 'suggest' ? ' aria-current="page"' : ''}>Suggest a post</a>`,
    ...years.flatMap(({ y, items }) => [
      `<p class="side-group" data-year="${y}">${y}</p>`,
      ...items.map((p) => `<a href="${esc(p.slug)}" data-brands="${brandsOf(p.meta).join(' ')}" data-year="${y}"${p.slug === current ? ' aria-current="page"' : ''}>${esc(p.meta.title)}</a>`),
    ]),
    '<button type="button" class="side-more" data-more hidden>Show more</button>',   // liquidity/blog-brands.js shows it when posts are held back
  ];
}

// The picture a page shows when its link is shared: the post's share card (1200 x 630 JPEG), else its cover or
// card picture, else the OFiDCrypt Blog share card. Size and type only where they are known.
export const DEFAULT_SHARE = 'https://www.ofidcrypt.com/brands/ofidcrypt/media/share-blog.jpg';
export function sharePicture({ share, image, thumb } = {}) {
  if (share) return { url: absUrl(share), width: 1200, height: 630, type: 'image/jpeg' };
  if (image || thumb) return { url: absUrl(image || thumb) };
  return { url: DEFAULT_SHARE, width: 1200, height: 630, type: 'image/jpeg' };
}

// Open Graph and X (Twitter) card tags, so a shared link shows the post's own picture, title and description.
export function shareTags({ title, description, url, type, pic, published }) {
  const alt = esc(title);
  return [
    `<meta property="og:type" content="${type}">`,
    '<meta property="og:site_name" content="OFiDCrypt Blog">',
    '<meta property="og:locale" content="en_CA">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(pic.url)}">`,
    ...(pic.type ? [`<meta property="og:image:type" content="${pic.type}">`] : []),
    ...(pic.width ? [`<meta property="og:image:width" content="${pic.width}">`, `<meta property="og:image:height" content="${pic.height}">`] : []),
    `<meta property="og:image:alt" content="${alt}">`,
    ...(published ? [`<meta property="article:published_time" content="${esc(published)}">`, '<meta property="article:author" content="OFiDCrypt">'] : []),
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:site" content="@OFiDCrypt">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${esc(pic.url)}">`,
    `<meta name="twitter:image:alt" content="${alt}">`,
  ].join('\n  ');
}

function shell({ title, shareTitle = title, description, url, image, thumb, share, published, type, jsonld, current, list, main, toc = [], extraHead = '' }) {
  const tocHtml = toc.length > 1 ? `<nav class="toc" aria-label="On this page"><p class="side-group">On this page</p>${toc.map((x) => `<a href="#${x.id}">${esc(x.text)}</a>`).join('')}</nav>` : '';
  const pic = sharePicture({ share, image, thumb });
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
  ${shareTags({ title: shareTitle, description, url, type, pic, published })}
  <link rel="icon" href="/favicon.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
${sharedStyles()}
  <link rel="stylesheet" href="/liquidity/blog.css?v=${ASSETS_V}">
  <link rel="stylesheet" href="/liquidity/share.css?v=${ASSETS_V}">
  <script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>${extraHead}
  <script src="/liquidity/blog-door.js?v=${ASSETS_V}"></script>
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
        <button class="search-btn" type="button" aria-haspopup="dialog" aria-controls="search"><svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/></svg><span class="search-word">Search</span></button>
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
    ${[...mainSites(), ...sidebar(list, current)].join('\n    ')}
  </nav>
  <div class="search" id="search" role="dialog" aria-modal="true" aria-label="Search the blog" hidden>
    <div class="search-box">
      <input type="search" id="search-input" placeholder="Search the blog" autocomplete="off" aria-label="Search the blog">
      <button class="search-close" type="button" aria-label="Close search">Esc</button>
    </div>
    <div class="search-results" id="search-results" aria-live="polite"></div>
  </div>
  <div class="wrap wrap-wide docs-layout">
    <nav class="side" aria-label="Blog posts">
      ${[...mainSites(), ...sidebar(list, current)].join('\n      ')}
    </nav>
    <main id="content" class="doc">
${main}
    </main>
    ${tocHtml}
  </div>
  ${footerHtml('ofidcrypt', { note: 'Nothing on this blog is financial advice.' })}
  ${appBar('blog')}
  <script src="/liquidity/blog-brands.js?v=${ASSETS_V}" defer></script>
  <script src="/liquidity/blog-bell.js?v=${ASSETS_V}" defer></script>
  <script src="/liquidity/core.js?v=${ASSETS_V}" defer></script>
  <script src="/liquidity/docs.js?v=${ASSETS_V}" defer></script>
  <script src="/liquidity/share.js?v=${ASSETS_V}" defer></script>
</body>
</html>
`;
}

const author = { '@type': 'Organization', name: 'OFiDCrypt', url: 'https://www.ofidcrypt.com/' };

export function postPage(p, n, list) {
  const { html, toc } = body(p.md, { prefix: '', toc: [] });
  const url = `${SITE}/${p.slug}`;
  const newer = list[n - 1];
  const older = list[n + 1];
  const pn = [
    newer ? `<a class="pn pn-prev" href="${esc(newer.slug)}"><span>Newer</span>${esc(newer.meta.title)}</a>` : '<span></span>',
    older ? `<a class="pn pn-next" href="${esc(older.slug)}"><span>Older</span>${esc(older.meta.title)}</a>` : '<span></span>',
  ].join('');
  // Covers from the blog editor are 16:9 (1600 x 900); the old blog's pictures are square.
  const wide = /^https?:/i.test(p.meta.image || '');
  // link (optional, https only): the top picture opens that page when tapped, e.g. a game's landing page.
  const heroImg = p.meta.image ? `<img src="${esc(p.meta.image)}" alt="" width="${wide ? 1600 : 1200}" height="${wide ? 900 : 1200}" decoding="async">` : '';
  const heroLink = /^https:\/\/[^\s"<>]+$/.test(p.meta.link || '') ? p.meta.link : '';
  const hero = heroImg ? `<figure class="post-hero${wide ? ' post-hero-wide' : ''}">${heroLink ? `<a href="${esc(heroLink)}" aria-label="Open ${esc(heroLink.replace(/^https:\/\//, '').replace(/\/$/, ''))}">${heroImg}</a>` : heroImg}</figure>` : '';
  const when = stamp(p.meta);
  const gallery = p.gallery.length ? `<div class="post-gallery">${p.gallery.map((g) => `<figure><img src="${esc(g)}" alt="" loading="lazy" decoding="async"></figure>`).join('')}</div>` : '';
  // A draft's page says so at the top and asks search engines to leave it out (it only exists on preview builds and in the editor).
  const draftNote = isDraft(p) ? `      <p class="post-draft" role="note"><strong>Draft</strong> Not on the blog yet. Only previews show this page until it is published.</p>\n` : '';
  const main = `${draftNote}      <p class="crumb"><a href="./">Blog</a></p>
      <h1>${blogInline(p.meta.title)}</h1>
      <div class="post-head-row"><p class="byline"><span class="byline-by">By OFiDCrypt</span><span class="byline-when">${when}</span></p>${shareJump()}</div>
      ${tagChips(p.meta)}
      ${hero}
      <div class="doc-body post-body">
${html}
      </div>
      ${gallery}
      ${shareBar({ url, title: plainTitle(p.meta.title), text: plainTitle(p.meta.title) })}
      <nav class="prev-next" aria-label="More posts">${pn}</nav>
      <p class="doc-meta">First posted ${when} on the OFiDCrypt blog · Questions? <a href="https://www.ofidcrypt.com/pages/contact">Contact us</a></p>`;
  const pics = [p.meta.image, p.meta.share].filter(Boolean).map(absUrl);
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: p.meta.title,
    description: p.meta.description,
    datePublished: isoStamp(p.meta),
    author,
    publisher: author,
    mainEntityOfPage: url,
    url,
    ...(pics.length ? { image: pics.length > 1 ? pics : pics[0] } : {}),
  };
  const noIndex = isDraft(p) ? '\n  <meta name="robots" content="noindex, nofollow">' : '';
  const page = shell({
    title: `${p.meta.title} | OFiDCrypt Blog`,
    shareTitle: plainTitle(p.meta.title),
    description: p.meta.description,
    url,
    image: p.meta.image,
    thumb: p.meta.thumb,
    share: p.meta.share,
    published: isoStamp(p.meta),
    type: 'article',
    jsonld,
    current: p.slug,
    list,
    main,
    toc,
    extraHead: `\n  <meta name="post-rev" content="${rev(p)}">${noIndex}`,
  });
  return { html: page, toc };
}

// drafts: the drafts a preview build shows (never on the live blog), listed above the posts with the Draft note.
export function indexPage(list, exists = () => true, drafts = []) {
  const cards = list.map((p) => {
    const thumb = p.meta.thumb || (p.meta.image ? p.meta.image.replace(/\.webp$/, '-sm.webp') : null);
    const pic = thumb && (p.meta.thumb || exists(thumb))
      ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async" width="640" height="360">`
      : `<span class="post-card-blank" aria-hidden="true">${esc(p.meta.title.replace(/[^\p{L}\p{N}]/gu, '').charAt(0) || 'O')}</span>`;
    return `<a class="card post-card" data-brands="${brandsOf(p.meta).join(' ')}" href="${esc(p.slug)}">${pic}<span class="post-card-date"><time datetime="${p.meta.date}">${showDate(p.meta.date)}</time></span><h2>${blogInline(p.meta.title)}</h2><p>${esc(p.meta.description)}</p></a>`;
  }).join('\n');
  const main = `      <p class="crumb">OFiDCrypt</p>
      <h1>Blog</h1>
      <p class="lede">News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy's. <span data-post-count>${list.length} posts</span>, newest first. Got an idea for one? <a href="suggest">Suggest a post</a>.</p>
      <div class="brand-chips" role="group" aria-label="Show posts from" hidden>
        <button type="button" data-brand="all" aria-pressed="true">All</button>${BRANDS.map((b) => `<button type="button" data-brand="${b.id}" aria-pressed="false">${esc(b.name)}</button>`).join('')}
      </div>
${drafts.length ? `      <section class="post-drafts" aria-label="Drafts"><p class="post-draft" role="note"><strong>Drafts</strong> Only previews list these. The live blog doesn't show them.</p>
        <ul>${drafts.map((d) => `<li><a href="${esc(d.slug)}">${blogInline(d.meta.title)}</a></li>`).join('')}</ul></section>\n` : ''}      <div class="post-grid">
${cards}
      </div>`;
  const posting = (p) => ({ '@type': 'BlogPosting', headline: p.meta.title, datePublished: isoStamp(p.meta), url: `${SITE}/${p.slug}` });
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'OFiDCrypt Blog',
    url: `${SITE}/`,
    publisher: author,
    blogPost: list.map(posting),
  };
  return shell({ title: 'Blog | OFiDCrypt', description: 'News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy\'s.', url: `${SITE}/`, image: null, type: 'website', jsonld, current: '', list, main });
}


// The Suggest a post page (blog.ofidcrypt.com/suggest; Madden, Dec 27: "Users signed in can suggest content and it will be
// queued for review by appointed admins"). The page itself is a frame: liquidity/blog-suggest.js signs the visitor in with an
// email code (the account service, as on the Leaderboard page), sends the idea to the points engine (POST /v1/suggestions), and
// lists their own ideas. Reviewers see them at admin.giddys.ca/suggestions, where an approved one becomes a draft post.
export function suggestPage(list) {
  const main = `      <p class="crumb"><a href="./">Blog</a></p>
      <h1>Suggest a post</h1>
      <p class="lede">Have an idea for the blog? A question you'd like answered, a guide, or news from the Giddy's and OFiDCrypt community? Send it here. Our team reads every idea, and the ones we pick become posts.</p>
      <div id="suggest" class="suggest" aria-live="polite"><p class="suggest-muted">Loading…</p></div>
      <noscript><p>This page needs JavaScript to sign in and send an idea.</p></noscript>
      <p class="doc-meta">You need to sign in with your email to send an idea, so we can tell you what happened to it. We keep your idea, your player name and where it stands. Nothing you send is posted as it is: a reviewer writes the post. Questions? <a href="https://www.ofidcrypt.com/pages/contact">Contact us</a></p>
      <script src="/assets/js/site/servers.js"></script>
      <script src="/liquidity/account/sign-in.js"></script>
      <script src="/liquidity/account/code-boxes.js?v=2027-01-02a"></script>
      <script src="/liquidity/blog-suggest.js?v=${ASSETS_V}" defer></script>`;
  const jsonld = { '@context': 'https://schema.org', '@type': 'WebPage', name: 'Suggest a post', url: `${SITE}/suggest`, publisher: author };
  return shell({ title: 'Suggest a post | OFiDCrypt Blog', description: 'Send an idea for a post on the OFiDCrypt and Giddy\'s blog.', url: `${SITE}/suggest`, image: null, type: 'website', jsonld, current: 'suggest', list, main });
}

// Every built file of the blog, from the published posts. exists(path) says whether a picture path inside blog/ exists.
// drafts (preview builds only): their own pages, with the Draft note, and a short list on the index; they stay out of the
// sidebar, search, sitemap, feed and latest.json.
export function site(list, exists = () => true, { drafts = [] } = {}) {
  const files = {};
  const index = [];
  list.forEach((p, n) => {
    const { html, toc } = postPage(p, n, list);
    files[p.slug + '.html'] = html;
    const tags = tagsOf(p.meta).map((t) => t.name);
    index.push({
      url: p.slug,
      title: p.meta.title,
      group: showDate(p.meta.date),
      description: p.meta.description,
      brands: brandsOf(p.meta),
      ...(tags.length ? { tags } : {}),
      headings: toc,
      text: plainText(p.md),
    });
  });
  for (const d of drafts) {
    const around = sortPosts([...list, d]);
    files[d.slug + '.html'] = postPage(d, around.indexOf(d), around).html;
  }
  files['index.html'] = indexPage(list, exists, drafts);
  files['suggest.html'] = suggestPage(list);
  files['search-index.json'] = JSON.stringify(index);
  // latest.json: the small list the side panel's Read section shows (liquidity/side-panel/giddys-panel.js): no post text,
  // pictures as full addresses so the Giddy's Shop app can show them too.
  files['latest.json'] = JSON.stringify(list.map((p) => {
    const thumb = p.meta.thumb || (p.meta.image && exists(p.meta.image.replace(/\.webp$/, '-sm.webp')) ? p.meta.image.replace(/\.webp$/, '-sm.webp') : '');
    const tags = tagsOf(p.meta).map((t) => t.name);
    return {
      slug: p.slug,
      title: plainTitle(p.meta.title),
      date: p.meta.date,
      description: p.meta.description,
      brands: brandsOf(p.meta),
      ...(tags.length ? { tags } : {}),
      ...(p.meta.image ? { image: absUrl(p.meta.image) } : {}),
      ...(thumb ? { thumb: absUrl(thumb) } : {}),
    };
  }));
  // banners.json: which post is each page's top banner (blog/src/banners.mjs; null: the page shows its own picture). The build
  // fills the pages themselves; this file is for apps and scripts that show the same pages.
  files['banners.json'] = JSON.stringify(Object.fromEntries(Object.entries(pickBanners(list)).map(([id, p]) => [id, bannerInfo(p)])));
  files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc></url>\n  <url><loc>${SITE}/suggest</loc></url>\n${list.map((p) => `  <url><loc>${SITE}/${p.slug}</loc><lastmod>${p.meta.date}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  const rfc = (meta) => new Date(meta.time ? isoStamp(meta) : meta.date + 'T12:00:00Z').toUTCString();
  const item = (p) => [
    '  <item>',
    `    <title>${esc(p.meta.title)}</title>`,
    `    <link>${SITE}/${p.slug}</link>`,
    `    <guid>${SITE}/${p.slug}</guid>`,
    `    <pubDate>${rfc(p.meta)}</pubDate>`,
    `    <description>${esc(p.meta.description)}</description>`,
    '  </item>',
  ].join('\n');
  files['feed.xml'] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '<channel>',
    '  <title>OFiDCrypt Blog</title>',
    `  <link>${SITE}/</link>`,
    "  <description>News, e𝕏P Learn articles and updates from OFiDCrypt and Giddy's.</description>",
    '  <language>en-ca</language>',
    list.map(item).join('\n'),
    '</channel>',
    '</rss>',
    '',
  ].join('\n');
  return files;
}

// One post as it will look once published, with the other posts around it (for the editor's preview).
export function preview(post, others) {
  const list = sortPosts([...others.filter((p) => p.slug !== post.slug), post]);
  return postPage(post, list.indexOf(post), list).html;
}
