// The docs' inline Markdown reader, kept free of Node so the blog editor (a Pages Function on admin.giddys.ca)
// can use the same code as the build. learn/src/build.mjs and blog/src/render.mjs import it.

export const SITE = 'https://docs.ofidcrypt.com';
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function slug(text) {
  return String(text).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/['’]/g, '').replace(/[^a-z0-9\u00c0-\u024f]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

export function makeHref(href, ctx) {
  if (/^(https?:|mailto:|tel:|#)/i.test(href)) return href;
  if (href.startsWith('/')) {
    const [path, hash = ''] = href.split('#');
    const clean = path.replace(/^\/+/, '').replace(/\/+$/, '');
    const out = (ctx.prefix + clean) || './';
    return out + (hash ? '#' + hash : '');
  }
  return href;
}

export function inline(text, ctx = { prefix: '' }) {
  const codes = [];
  let s = String(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const raw = href.replace(/&amp;/g, '&');
    const out = makeHref(raw, ctx);
    const ext = /^https?:/i.test(raw) && !raw.startsWith(SITE);
    return `<a href="${esc(out)}"${ext ? ' rel="noopener"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return s;
}

