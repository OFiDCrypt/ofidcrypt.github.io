// Lower app bar for the blog and docs (Liquidity tabs.css, Trip Sheet's shape):
// Blog, Home, Docs, a divider, then the OFiDCrypt and Giddy's logos.
// section: 'blog' or 'docs'; home: that section's start page.
const BLOG = 'https://blog.ofidcrypt.com/';
const DOCS = 'https://docs.ofidcrypt.com/';
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export function appBar(section, home) {
  const here = (s) => (s === section ? ' aria-current="page"' : '');
  return `<nav class="tabs" aria-label="Sites">
    <a href="${BLOG}" aria-label="Blog" title="Blog"${here('blog')}>${icon('<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>')}</a>
    <a href="${home}" aria-label="Home" title="Home">${icon('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>')}</a>
    <a href="${DOCS}" aria-label="Docs" title="Docs"${here('docs')}>${icon('<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7h8M8 11h6"/>')}</a>
    <i class="sep" aria-hidden="true"></i>
    <a class="logo" href="https://www.ofidcrypt.com/" aria-label="OFiDCrypt home" title="OFiDCrypt home"><img src="/brands/ofidcrypt/media/ofidcrypt-logo.webp" alt="" width="30" height="30"></a>
    <a class="logo" href="https://giddys.ca/" aria-label="Giddy's home" title="Giddy's home"><img src="/brands/ofidcrypt/media/giddys-logo.webp" alt="" width="30" height="30"></a>
  </nav>`;
}
