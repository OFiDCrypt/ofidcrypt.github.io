// Lower app bar for the blog and docs (Liquidity tabs.css, Trip Sheet's shape). Madden, Jan 1, 2027: Home on the left, clearer
// Blog and Docs buttons (icon and word), then a divider and a switcher: the OFiDCrypt and Giddy's logos pick which brand's blog or
// docs you're in, instead of opening the main home pages. Home opens the picked brand's home.
// section: 'blog' or 'docs'. brand: the brand this page is built for ('ofidcrypt' or 'giddys'); on the blog, blog.giddys.ca
// switches the bar to Giddy's when the page opens (liquidity/blog-door.js).
const BLOG = { ofidcrypt: 'https://blog.ofidcrypt.com/', giddys: 'https://blog.giddys.ca/' };
const DOCS = { ofidcrypt: 'https://docs.ofidcrypt.com/', giddys: 'https://docs.ofidcrypt.com/giddys/overview' };
const HOME = { ofidcrypt: 'https://www.ofidcrypt.com/', giddys: 'https://giddys.ca/' };
const NAMES = { ofidcrypt: 'OFiDCrypt', giddys: "Giddy's" };
const LOGOS = { ofidcrypt: '/brands/ofidcrypt/media/ofidcrypt-logo.webp', giddys: '/brands/ofidcrypt/media/giddys-logo.webp' };
export const APPBAR_LINKS = { BLOG, DOCS, HOME };
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export function appBar(section, brand = 'ofidcrypt') {
  const b = NAMES[brand] ? brand : 'ofidcrypt';
  const here = (s) => (s === section ? ' aria-current="page"' : '');
  const sites = section === 'docs' ? DOCS : BLOG;
  const word = section === 'docs' ? 'docs' : 'blog';
  const pick = (id) => `<a class="switch-logo" href="${sites[id]}" data-brand="${id}" aria-pressed="${id === b}" aria-label="${NAMES[id]} ${word}" title="${NAMES[id]} ${word}"><img src="${LOGOS[id]}" alt="" width="30" height="30"></a>`;
  return `<nav class="tabs tabs-labelled" aria-label="Sites" data-section="${section}">
    <a class="tab-home" href="${HOME[b]}" data-link="home" aria-label="${NAMES[b]} home" title="${NAMES[b]} home">${icon('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>')}<span>Home</span></a>
    <a href="${BLOG[b]}" data-link="blog"${here('blog')}>${icon('<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>')}<span>Blog</span></a>
    <a href="${DOCS[b]}" data-link="docs"${here('docs')}>${icon('<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7h8M8 11h6"/>')}<span>Docs</span></a>
    <i class="sep" aria-hidden="true"></i>
    <span class="tab-switch" role="group" aria-label="Which ${word}">${pick('ofidcrypt')}${pick('giddys')}</span>
  </nav>`;
}
