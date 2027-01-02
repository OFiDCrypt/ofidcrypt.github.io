// Builds the OFiDCrypt docs (docs.ofidcrypt.com) from the Markdown files in learn/content.
//
//   node learn/src/build.mjs
//
// Writes, inside learn/:
//   <path>.html       one page per Markdown file, in the Liquidity look
//   <path>.md         a plain Markdown copy of each page (for AI tools and the page's "Markdown" link)
//   index.html        the docs home (same text as /introduction)
//   llms.txt, llms-full.txt, sitemap.xml, search-index.json
//
// No packages are needed: the Markdown reader below covers what the docs use.
// Extra blocks (one per line, closed with ":::"):
//   ::: note | tip | info | warning     a tinted panel
//   ::: cards                            each "### " heading starts a card; a heading that is a link makes the whole card a link;
//                                        end a heading with {live: text} or {soon: text} for a badge
//   ::: steps                            each "### " heading starts a numbered step
//   ::: faq                              each "### " heading is a question that opens
// Blocks can sit inside other blocks.
//
// Links inside the docs are written from the docs root (/tokens/overview). They are made relative when
// the page is built, so the same files work at docs.ofidcrypt.com/... and at <pages.dev>/learn/... for testing.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEARN = join(HERE, '..');
const CONTENT = join(LEARN, 'content');
const nav = JSON.parse(readFileSync(join(HERE, 'nav.json'), 'utf8'));

// ---------- Markdown ----------
// esc, slug, makeHref and inline live in markdown.mjs (no Node there, so the blog editor can use them too).
import { SITE, esc, slug, makeHref, inline } from './markdown.mjs';
import { appBar } from './appbar.mjs';
import { ASSETS_V, sharedStyles } from './assets.mjs';
import { footerHtml } from '../../brands/ofidcrypt/footer.mjs';
export { slug, inline };

const LABELS = { note: 'Note', tip: 'Tip', info: 'Good to know', warning: 'Warning' };

// Splits a block body at "### " headings: [{ head, body }]
// The magnifying glass on the Search button (an inline picture, so the header needs no extra file).
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
  + '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/></svg>';

function sections(lines) {
  const out = [];
  let cur = null;
  let depth = 0;
  for (const line of lines) {
    if (/^:::\s*\w/.test(line)) depth++;
    else if (/^:::\s*$/.test(line)) depth--;
    if (depth === 0 && /^### /.test(line) && !/^:::/.test(line)) {
      cur = { head: line.slice(4).trim(), body: [] };
      out.push(cur);
    } else if (cur) cur.body.push(line);
  }
  return out;
}

function container(name, lines, ctx) {
  if (LABELS[name]) {
    return `<aside class="callout callout-${name}"><p class="callout-label">${LABELS[name]}</p>${blocks(lines, ctx)}</aside>`;
  }
  if (name === 'cards') {
    const cards = sections(lines).map(({ head, body }) => {
      let badge = '';
      head = head.replace(/\s*\{(live|soon):\s*([^}]+)\}\s*$/, (_, kind, text) => { badge = `<span class="badge badge-${kind}">${esc(text.trim())}</span>`; return ''; });
      const link = head.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const title = link ? inline(link[1], ctx) : inline(head, ctx);
      // A card that is itself a link can't hold another link (the browser splits the card apart), so
      // links in its text become plain words there.
      const text = link ? body.map((l) => l.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1')) : body;
      const inner = `<h3>${title}</h3>${badge}${blocks(text, { ...ctx, inCard: true })}`;
      if (link) {
        const raw = link[2];
        const ext = /^https?:/i.test(raw) && !raw.startsWith(SITE);
        return `<a class="card doc-card" href="${esc(makeHref(raw, ctx))}"${ext ? ' rel="noopener"' : ''}>${inner}</a>`;
      }
      return `<div class="card doc-card">${inner}</div>`;
    });
    return `<div class="grid grid-2 doc-cards">${cards.join('')}</div>`;
  }
  if (name === 'steps') {
    const items = sections(lines).map(({ head, body }) => `<li><h3 id="${slug(head)}">${inline(head, ctx)}</h3>${blocks(body, ctx)}</li>`);
    return `<ol class="doc-steps">${items.join('')}</ol>`;
  }
  if (name === 'faq') {
    const items = sections(lines).map(({ head, body }) => `<details class="faq" id="${slug(head)}"><summary>${inline(head, ctx)}</summary><div class="faq-body">${blocks(body, ctx)}</div></details>`);
    return `<div class="faq-list">${items.join('')}</div>`;
  }
  throw new Error(`Unknown block ":::${name}" in ${ctx.file}`);
}

function table(rows, ctx) {
  const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
  const head = cells(rows[0]);
  const body = rows.slice(2).map(cells);
  const thead = head.some(Boolean) ? `<thead><tr>${head.map((h) => `<th>${inline(h, ctx)}</th>`).join('')}</tr></thead>` : '';
  return `<div class="table-wrap"><table>${thead}<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function blocks(lines, ctx = { prefix: '', toc: [] }) {
  if (typeof lines === 'string') lines = lines.split('\n');
  const out = [];
  let i = 0;
  const isList = (l) => /^(\s*)([-*]|\d+\.)\s+/.test(l);
  const starts = (l) => /^(#{1,4}\s|:::|\|)/.test(l) || isList(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const open = line.match(/^:::\s*(\w+)\s*$/);
    if (open) {
      let depth = 1; let j = i + 1;
      for (; j < lines.length; j++) {
        if (/^:::\s*\w/.test(lines[j])) depth++;
        else if (/^:::\s*$/.test(lines[j]) && --depth === 0) break;
      }
      if (depth !== 0) throw new Error(`Block ":::${open[1]}" is not closed in ${ctx.file}`);
      out.push(container(open[1], lines.slice(i + 1, j), ctx));
      i = j + 1; continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = Math.min(h[1].length, 4);
      const id = slug(h[2]);
      if (level === 2 && ctx.toc && !ctx.inCard) ctx.toc.push({ id, text: h[2] });
      out.push(`<h${level} id="${id}">${inline(h[2], ctx)}</h${level}>`);
      i++; continue;
    }
    if (/^\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      out.push(table(rows, ctx)); continue;
    }
    if (isList(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && (isList(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (isList(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        else items[items.length - 1] += ' ' + lines[i].trim();
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((t) => `<li>${inline(t, ctx)}</li>`).join('')}</${tag}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !starts(lines[i])) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join(' '), ctx)}</p>`);
  }
  return out.join('\n');
}

// ---------- Plain text for search and llms-full.txt ----------
export function plain(md) {
  return md.split('\n')
    .filter((l) => !/^:::/.test(l) && !/^\|\s*-/.test(l))
    .map((l) => l.replace(/^#{1,4}\s+/, '').replace(/\{(live|soon):\s*([^}]+)\}/g, '$2').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*`|]/g, ' ').replace(/^\s*([-*]|\d+\.)\s+/, ''))
    .join(' ').replace(/\s+/g, ' ').trim();
}

// ---------- Pages ----------
function readPage(path) {
  const file = join(CONTENT, path + '.md');
  const src = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) throw new Error(`${file} needs a front matter block with title and description`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1');
  }
  for (const k of ['title', 'description']) if (!meta[k]) throw new Error(`${file} is missing "${k}"`);
  return { path, file, meta, body: src.slice(m[0].length).trim() };
}

// Contact address in each page's footer line: a page's own "contact:" front matter, else its nav group's
// "contact" (Giddy's pages use hello@giddys.ca), else the OFiDCrypt address.
const DEFAULT_CONTACT = 'me@ofidcrypt.com';
// The page's contact form for its address (Madden, Jan 1: web forms instead of links that open the mail app): Giddy's
// pages go to the Say hello form on the Giddy's home, the rest to the OFiDCrypt Contact page.
const contactPage = (email) => (/@giddys\.ca$/i.test(email) ? 'https://giddys.ca/#contact' : 'https://www.ofidcrypt.com/pages/contact');
const order = nav.groups.flatMap((g) => g.pages.map((p) => ({ ...p, group: g.title, contact: g.contact })));

// Main sites: the same links top of the sidebar and the phone menu (one line each).
const mainSites = () => ['<p class="side-group">Main sites</p>', '<a href="https://www.ofidcrypt.com/">OFiDCrypt home</a>', '<a href="https://giddys.ca/">Giddy\'s home</a>', '<a href="https://blog.ofidcrypt.com/">OFiDCrypt Blog</a>'];

// The docs pages for the sidebar and the phone menu, grouped as in nav.json, one line each.
// Each group folds under its title, so the phone menu and the left bar fit without scrolling (Madden, Jan 1, 2027). The group
// holding the page being read is open; on the docs home, the first group is.
function sidebar(current, prefix) {
  const mine = nav.groups.findIndex((g) => g.pages.some((p) => p.path === current));
  return nav.groups.map((g, i) => `<details class="side-fold"${i === (mine < 0 ? 0 : mine) ? ' open' : ''}><summary class="side-group">${esc(g.title)}</summary>${
    g.pages.map((p) => `<a href="${esc(prefix + p.path)}"${p.path === current ? ' aria-current="page"' : ''}>${esc(p.label)}</a>`).join('')}</details>`);
}

function template(page, html, toc, { prefix, url, prevNext }) {
  const t = /ofidcrypt docs/i.test(page.meta.title) ? 'OFiDCrypt Docs' : `${page.meta.title} | OFiDCrypt Docs`;   // the docs home is already named for the docs
  const tocHtml = toc.length > 1 ? `<nav class="toc" aria-label="On this page"><p class="side-group">On this page</p>${toc.map((x) => `<a href="#${x.id}">${esc(x.text)}</a>`).join('')}</nav>` : '';
  const pn = prevNext.map(({ rel, p }) => p ? `<a class="pn pn-${rel}" href="${esc(prefix + p.path)}"><span>${rel === 'prev' ? 'Previous' : 'Next'}</span>${esc(p.label)}</a>` : '<span></span>').join('');
  return `<!DOCTYPE html>
<html lang="en-CA" data-base="${esc(prefix || './')}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(t)}</title>
  <meta name="description" content="${esc(page.meta.description)}">
  <meta name="theme-color" content="#0b0616">
  <link rel="canonical" href="${esc(url)}">
  <link rel="alternate" type="text/markdown" href="${esc(prefix + page.path)}.md">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="OFiDCrypt Docs">
  <meta property="og:title" content="${esc(t)}">
  <meta property="og:description" content="${esc(page.meta.description)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="https://www.ofidcrypt.com/brands/ofidcrypt/media/share-docs.jpg">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="OFiDCrypt Docs: how OFiDCrypt, Giddy's and the tokens work">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
${sharedStyles()}
</head>
<body class="docs">
  <a class="skip" href="#content">Skip to the page</a>
  <header class="header">
    <div class="wrap wrap-wide">
      <a class="brand" href="${esc(prefix || './')}" aria-label="OFiDCrypt Docs home">
        <img src="/brands/ofidcrypt/media/ofidcrypt-logo.webp" alt="" width="36" height="36">
        OFiDCrypt <span class="brand-sub">Docs</span>
      </a>
      <div class="header-tools">
        <button class="search-btn" type="button" aria-haspopup="dialog" aria-controls="search">${SEARCH_ICON}<span class="search-word">Search</span></button>
        <nav class="nav" aria-label="Main">
          <a href="https://www.ofidcrypt.com/">OFiDCrypt</a>
          <a href="https://blog.ofidcrypt.com/">Blog</a>
          <a href="https://giddys.ca/">Giddy's</a>
        </nav>
        <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Menu"><span></span></button>
      </div>
    </div>
  </header>
  <nav class="sheet docs-sheet" id="menu" aria-label="Docs pages">
    ${[...mainSites(), ...sidebar(page.path, prefix)].join('\n    ')}
  </nav>
  <div class="search" id="search" role="dialog" aria-modal="true" aria-label="Search the docs" hidden>
    <div class="search-box">
      <input type="search" id="search-input" placeholder="Search the docs" autocomplete="off" aria-label="Search the docs">
      <button class="search-close" type="button" aria-label="Close search">Esc</button>
    </div>
    <div class="search-results" id="search-results" aria-live="polite"></div>
  </div>
  <div class="wrap wrap-wide docs-layout">
    <nav class="side" aria-label="Docs pages">
      ${[...mainSites(), ...sidebar(page.path, prefix)].join('\n      ')}
    </nav>
    <main id="content" class="doc">
      <p class="crumb">${esc(page.group || '')}</p>
      <h1>${inline(page.meta.title)}</h1>
      <p class="lede">${inline(page.meta.description)}</p>
      <div class="doc-body">
${html}
      </div>
      <nav class="prev-next" aria-label="More pages">${pn}</nav>
      <p class="doc-meta">Questions? <a href="${esc(contactPage(page.contact))}">Contact us</a></p>
    </main>
    ${tocHtml}
  </div>
  ${footerHtml('ofidcrypt', { note: 'Nothing in these docs is financial advice.' })}
  ${appBar('docs', page.path.startsWith('giddys/') ? 'giddys' : 'ofidcrypt')}
  <script src="/liquidity/core.js?v=${ASSETS_V}" defer></script>
  <script src="/liquidity/docs.js?v=${ASSETS_V}" defer></script>
</body>
</html>
`;
}

function write(rel, text) {
  const file = join(LEARN, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function build() {
  const pages = order.map((p) => {
    const page = readPage(p.path);
    return { ...page, label: p.label, group: p.group, contact: page.meta.contact || p.contact || DEFAULT_CONTACT };
  });
  const index = [];
  const full = [];
  const urls = [];
  // Every Markdown file must be in the menu, so nothing is published by accident or left out.
  const listed = new Set(order.map((p) => p.path));
  const walk = (dir) => readdirSync(dir).flatMap((f) => statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]);
  for (const f of walk(CONTENT)) {
    const rel = relative(CONTENT, f).replace(/\\/g, '/').replace(/\.md$/, '');
    if (!listed.has(rel)) throw new Error(`learn/content/${rel}.md is not in learn/src/nav.json`);
  }

  pages.forEach((page, n) => {
    const depth = page.path.split('/').length - 1;
    const prefix = '../'.repeat(depth);
    const toc = [];
    const ctx = { prefix, toc, file: page.file };
    const html = blocks(page.body, ctx);
    const url = `${SITE}/${page.path}`;
    const prevNext = [{ rel: 'prev', p: order[n - 1] }, { rel: 'next', p: order[n + 1] }];
    write(page.path + '.html', template(page, html, toc, { prefix, url, prevNext }));
    write(page.path + '.md', `# ${page.meta.title}\n\n> ${page.meta.description}\n\nSource: ${url}\n\n${page.body}\n`);
    if (n === 0) {
      // The docs home shows the first page (Introduction).
      write('index.html', template(page, blocks(page.body, { prefix: '', toc: [], file: page.file }), toc, { prefix: '', url: `${SITE}/`, prevNext }));
    }
    index.push({
      url: page.path,
      title: page.meta.title,
      group: page.group,
      description: page.meta.description,
      headings: toc.map((x) => ({ id: x.id, text: x.text })),
      text: plain(page.body),
    });
    full.push(`# ${page.meta.title}\nSource: ${url}\n\n${page.meta.description}\n\n${page.body}\n`);
    urls.push(url);
  });

  const pageLine = (p) => {
    const pg = pages.find((x) => x.path === p.path);
    return `- [${pg.meta.title}](${SITE}/${p.path}.md): ${pg.meta.description}`;
  };
  const groups = nav.groups.map((g) => `## ${g.title}\n\n${g.pages.map(pageLine).join('\n')}`).join('\n\n');
  const optional = [
    '- [OFiDCrypt home](https://www.ofidcrypt.com/)',
    "- [Giddy's](https://giddys.ca/)",
    '- [Community on Telegram](https://t.me/OFiDBall)',
  ].join('\n');
  write('llms.txt', `# OFiDCrypt\n\n> ${nav.summary}\n\n${groups}\n\n## Optional\n\n${optional}\n`);
  write('llms-full.txt', full.join('\n'));
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}/</loc></url>\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  write('search-index.json', JSON.stringify(index));
  return pages.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const n = build();
  console.log(`Docs built: ${n} pages in learn/`);
}
