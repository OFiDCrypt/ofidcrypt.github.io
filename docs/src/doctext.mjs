// Turns a document's text source (docs/src/text/<page>.txt) into the HTML shown on its viewer page, so the paper
// reads on any phone without a PDF preview. The sources use the same small markup as the PDF rebuild
// (pdf-rebuild/build.py), so one text makes both the PDF and the web page:
//   @title / @subtitle / @meta / @small   title block lines and small print     @brand, @pagebreak  ignored
//   # Heading   ## Sub heading            - bullet    1. numbered    | a | b | table row (first row = header)
//   > callout   ``` code ```              !img file.png width [caption]          !icons ...  ignored (decoration)
//   @sig + lines until blank              signature block      blank line = new paragraph, **bold** inline
// Wording is kept exactly as the PDF has it. Only bare https links become clickable.
import { inline, esc, slug } from '../../learn/src/markdown.mjs';

const MEDIA = '/docs/media/';
const DIRECTIVE = /^@(title|subtitle|meta|small|sig|brand|pagebreak|version)\b\s?(.*)$/;

// inline() escapes the text and handles **bold**; bare https addresses are linked after that.
function text(s) {
  return inline(s).replace(/(^|[\s(])(https?:\/\/[^\s<]+?)([.,;:)]*)(?=\s|$|<)/g,
    (_, pre, url, tail) => `${pre}<a href="${url}" rel="noopener">${url}</a>${tail}`);
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function figure(spec) {
  const [file, , ...caption] = spec.trim().split(/\s+/);
  const src = MEDIA + file.replace(/\.(png|jpe?g)$/i, '.webp');
  const cap = caption.join(' ');
  return `<figure class="doc-figure"><img src="${esc(src)}" alt="${esc(cap)}" loading="lazy">${cap ? `<figcaption>${text(cap)}</figcaption>` : ''}</figure>`;
}

function signature(lines) {
  const rows = lines.map((l) => {
    const [label, ...rest] = l.split(':');
    return `<dt>${esc(label.trim())}</dt><dd>${text(rest.join(':').trim())}</dd>`;
  }).join('');
  return `<div class="doc-sig"><p class="doc-sig-name">Tokin</p><p class="doc-sig-role">Founder, OFiDCrypt</p>`
    + `<p class="doc-sig-place">British Columbia, Canada</p>${rows ? `<dl>${rows}</dl>` : ''}</div>`;
}

// Returns { html, toc }: the document body and its top-level headings for the section chips.
export function docText(source) {
  const lines = source.replace(/\r/g, '').split('\n');
  const out = [];
  const toc = [];
  const used = new Set();
  let para = [];
  let list = null; // { tag, items }
  let rows = null;

  const flushPara = () => { if (para.length) out.push(`<p>${text(para.join(' '))}</p>`); para = []; };
  const flushList = () => { if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${text(i)}</li>`).join('')}</${list.tag}>`); list = null; };
  const flushRows = () => {
    if (!rows) return;
    const [head, ...body] = rows;
    out.push(`<div class="doc-table"><table><thead><tr>${head.map((c) => `<th>${text(c)}</th>`).join('')}</tr></thead>`
      + `<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${text(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    rows = null;
  };
  const flush = () => { flushPara(); flushList(); flushRows(); };
  const heading = (tag, title) => {
    let id = slug(title); while (used.has(id)) id += '-2';
    used.add(id);
    if (tag === 'h2') toc.push({ id, title });
    out.push(`<${tag} id="${id}">${text(title)}</${tag}>`);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const s = line.trim();
    const d = s.match(DIRECTIVE);
    if (!s) { flush(); continue; }
    if (s.startsWith('```')) {
      flush();
      const code = [];
      while (++i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i]);
      out.push(`<pre class="doc-code"><code>${esc(code.join('\n'))}</code></pre>`);
    } else if (d) {
      flush();
      const [, kind, value] = d;
      if (kind === 'title') out.push(`<p class="doc-title">${text(value)}</p>`);
      else if (kind === 'subtitle') out.push(`<p class="doc-subtitle">${text(value)}</p>`);
      else if (kind === 'meta' || kind === 'version') out.push(`<p class="doc-meta">${text(value)}</p>`);
      else if (kind === 'small') out.push(`<p class="doc-small">${text(value)}</p>`);
      else if (kind === 'sig') {
        const sig = [];
        while (i + 1 < lines.length && lines[i + 1].trim()) sig.push(lines[++i].trim());
        out.push(signature(sig));
      }
    } else if (s.startsWith('!img ')) { flush(); out.push(figure(s.slice(5))); }
    else if (s.startsWith('!icons ')) { flush(); }
    else if (s.startsWith('## ')) { flush(); heading('h3', s.slice(3)); }
    else if (s.startsWith('# ')) { flush(); heading('h2', s.slice(2)); }
    else if (s.startsWith('> ')) { flush(); out.push(`<p class="doc-callout">${text(s.slice(2))}</p>`); }
    else if (s.startsWith('|')) { flushPara(); flushList(); (rows ||= []).push(cells(s)); }
    else if (/^- /.test(s) || /^\d+\. /.test(s)) {
      flushPara(); flushRows();
      const tag = s.startsWith('- ') ? 'ul' : 'ol';
      if (list && list.tag !== tag) flushList();
      (list ||= { tag, items: [] }).items.push(s.replace(/^(- |\d+\. )/, ''));
    } else { flushList(); flushRows(); para.push(s); }
  }
  flush();
  return { html: out.join('\n'), toc };
}
