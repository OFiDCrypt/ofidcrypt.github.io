// One footer per brand, used by every page of the site.
//
// Static pages: run `node brands/ofidcrypt/apply.mjs` after changing anything here; it rewrites the
// <footer class="footer site-footer" ...> block of each page listed in PAGES (cloudflare/footer.test.mjs fails
// if a page is out of date). The docs (learn/src/build.mjs) and the blog (blog/src/render.mjs) call footerHtml()
// when they build. Styles: .site-footer in liquidity/core.css.
//
// Social accounts: Madden's list (Dec 23): X, Facebook and LinkedIn only, one account per brand
// (LinkedIn company/OFiDCrypt confirmed by Madden, 09:42 UTC Dec 23; Giddy's is company/giddys, Madden's correction 22:22 UTC Dec 23).
// An account left as null is not shown.
// No email icon in the social row (Madden, 19:06 UTC Dec 23: it doesn't suit the social buttons).
// The Questions line at the bottom links to each brand's contact form (contact below), not to an email that opens the
// mail app (Madden, Jan 1: "change that to a web form instead of just an email opening up"). The form's page still
// shows the address if the form can't send.

export const BRANDS = {
  giddys: {
    name: "Giddy's",
    home: 'https://giddys.ca/',
    logo: '/brands/ofidcrypt/media/giddys-icon-192.png',
    tagline: 'Toys, books and games with a digital gift inside.',
    email: 'hello@giddys.ca',
    contact: 'https://giddys.ca/#contact',                 // the Say hello form on the Giddy's home
    social: {
      x: { url: 'https://x.com/Giddys_CA', label: 'X @Giddys_CA' },
      facebook: null,   // no Giddy's Facebook page found yet
      linkedin: { url: 'https://www.linkedin.com/company/giddys', label: "LinkedIn Giddy's" },
    },
    columns: [
      ["Giddy's", [["Giddy's home", 'https://giddys.ca/'], ['Shop', 'https://shop.giddys.ca/'], ['Blinko', 'https://giddys.ca/blinko'], ['Cards', 'https://giddys.ca/collectibles'], ['Tokens', 'https://giddys.ca/tokens']]],
      ['Help', [['Redeem a gift', 'https://giddys.ca/redeem'], ['Cash links', 'https://giddys.ca/cashlinks'], ['Wallet', 'https://wallet.giddys.ca/'], ["Giddy's docs", 'https://docs.ofidcrypt.com/giddys/overview'], ['Privacy', 'https://www.ofidcrypt.com/docs/privacy-policy']]],
      ['OFiDCrypt', [['About OFiDCrypt', 'https://www.ofidcrypt.com/pages/about'], ['Blog', 'https://blog.ofidcrypt.com/'], ['ONE Kin & partners', 'https://www.ofidcrypt.com/kincommunity']]],
    ],
    owner: "Giddy's by <a href=\"https://www.ofidcrypt.com/\">OFiDCrypt</a>",
  },
  ofidcrypt: {
    name: 'OFiDCrypt',
    home: 'https://www.ofidcrypt.com/',
    logo: '/brands/ofidcrypt/media/ofidcrypt-logo.webp',
    tagline: 'Family-first commerce with digital gifting.',
    email: 'me@ofidcrypt.com',
    contact: 'https://www.ofidcrypt.com/pages/contact',    // pages/contact.html
    social: {
      x: { url: 'https://x.com/OFiDCrypt', label: 'X @OFiDCrypt' },
      facebook: { url: 'https://www.facebook.com/OFiDCrypt', label: 'Facebook OFiDCrypt' },
      linkedin: { url: 'https://www.linkedin.com/company/OFiDCrypt', label: 'LinkedIn OFiDCrypt' },
    },
    // Same three-column shape as Giddy's (Madden, Dec 29: "see if wallet is available for OFiDCrypt as well as Giddy's"):
    // the brand's own pages, then Help (Wallet and Privacy sit in Help on both footers), then the other brand.
    // Commerce and Patrons stores: the Patrons Network (pages/commerce.html) and its store directory
    // (promote/client-directory.html); store links go in the directory as Patrons join, not here.
    // Wallet: the one wallet address on both brands (wallet.giddys.ca), because a wallet's sign-in and saved state belong
    // to the address it is opened at.
    columns: [
      ['OFiDCrypt', [['Home', 'https://www.ofidcrypt.com/'], ['About', 'https://www.ofidcrypt.com/pages/about'], ['Commerce', 'https://www.ofidcrypt.com/pages/commerce'], ['Patrons stores', 'https://www.ofidcrypt.com/promote/client-directory'], ['ONE Kin & partners', 'https://www.ofidcrypt.com/kincommunity'], ['Kinnected', 'https://www.ofidcrypt.com/pages/kinnected']]],
      ['Help', [['Wallet', 'https://wallet.giddys.ca/'], ['Docs', 'https://docs.ofidcrypt.com/'], ['Blog', 'https://blog.ofidcrypt.com/'], ['White papers', 'https://docs.ofidcrypt.com/resources/white-papers'], ['Privacy', 'https://www.ofidcrypt.com/docs/privacy-policy']]],
      ["Giddy's", [["Giddy's home", 'https://giddys.ca/'], ['Shop', 'https://shop.giddys.ca/'], ['Blinko', 'https://giddys.ca/blinko'], ['Cards', 'https://giddys.ca/collectibles'], ['Tokens', 'https://giddys.ca/tokens']]],
    ],
    owner: 'OFiDCrypt',
  },
};

// Static pages and the footer each one gets. Not here: the document viewers (docs/src/viewers.mjs builds them with
// footerHtml()), forwarding pages, and the retired pages in functions/_middleware.js OLD_PAGES, which are only ever
// redirected. cloudflare/footer.test.mjs fails if any other page with a footer is missing from this list.
// A list of brands gives the page one footer per brand, the first shown and the rest hidden: 404.html is shown on
// every domain and its own script shows the footer whose data-brand matches the domain.
export const NOTES = {
  'pages/kinnected.html': 'Kinnected and Kinnected Links are owned and operated by GFDevSoft. OFiDCrypt is a collaborating partner, and this page presents them on that basis.',
};
export const PAGES = {
  'giddys/index.html': 'giddys',
  'tokens.html': 'giddys',
  'collectibles.html': 'giddys',
  'redeem.html': 'giddys',
  'cashlinks.html': 'giddys',
  'blinko.html': 'giddys',   // the Blinko landing page (giddys.ca/blinko)
  'leaderboard.html': 'giddys',   // the website's leaderboard (giddys.ca/leaderboard)
  'wheel.html': 'giddys',   // the Daily Wheel (giddys.ca/wheel)
  'index.html': 'ofidcrypt',
  'pages/about.html': 'ofidcrypt',
  'pages/kinnected.html': 'ofidcrypt',
  'pages/commerce.html': 'ofidcrypt',
  'pages/concierge.html': 'ofidcrypt',
  'pages/concierge-request.html': 'ofidcrypt',
  'pages/products.html': 'ofidcrypt',
  'pages/store.html': 'ofidcrypt',   // any Commerce store (store?s=ADDRESS, selling step 3)
  'pages/signup.html': 'ofidcrypt',
  'pages/seller-terms.html': 'ofidcrypt',
  'pages/plans.html': 'ofidcrypt',
  'pages/merchant-services.html': 'ofidcrypt',
  'pages/contact.html': 'ofidcrypt',
  'pages/get-sol.html': 'ofidcrypt',   // Getting SOL and USDC in Canada (wallet help, the ? beside SOL and USDC)
  'kincommunity.html': 'ofidcrypt',
  'promote/client-directory.html': 'ofidcrypt',
  'docs/privacy-policy.html': 'ofidcrypt',
  '404.html': ['ofidcrypt', 'giddys'],
  // Team 1's page: footer only, on Madden's word (Dec 23, 19:10 UTC); its wallet code untouched.
  'wallet.html': 'giddys',
  // Team 1's page: footer only, on Madden's word (Dec 24, 20:32 UTC: "Some pages still have old footer"); the shop
  // body, cart, tab bar and scripts untouched.
  'shop.html': 'giddys',
  // blinko.giddys.ca/delete-account (Google Play's deletion link).
  'apps/giddys-blinko/delete-account.html': 'giddys',
};

// Pages whose address isn't giddys.ca/<file> or www.ofidcrypt.com/<file>.
const ADDRESSES = {
  'shop.html': 'https://shop.giddys.ca/',
  'apps/giddys-blinko/delete-account.html': 'https://blinko.giddys.ca/delete-account',
};

const ICONS = {
  x: '<path d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.4-7.1L4.7 22H1.6l8.2-9.3L1.3 2h7.1l4.9 6.5L18.9 2zm-1.2 18h1.9L7.4 3.9H5.4L17.7 20z"/>',
  facebook: '<path d="M14.2 8.1V6.3c0-.9.2-1.3 1.5-1.3h1.8V2h-2.8c-3.2 0-4.4 1.6-4.4 4.2v1.9H8v3h2.3V22h3.9V11.1h2.9l.4-3h-3.3z"/>',
  linkedin: '<path d="M5 3.5a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM3 9.5h4V21H3V9.5zm6.5 0h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V21h-4V9.5z"/>',
};
const SOCIAL_NAMES = { x: 'X', facebook: 'Facebook', linkedin: 'LinkedIn' };

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (kind) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">${ICONS[kind]}</svg>`;

// The footer's HTML. current: the page's own address, marked in the links; note: an extra line under the © line;
// hidden: the footer starts hidden; yearId: false leaves the id off the year (only one footer per page may have it,
// liquidity/core.js updates every .sf-year).
export function footerHtml(brandKey, { current = '', note = '', indent = '  ', hidden = false, yearId = true } = {}) {
  const b = BRANDS[brandKey];
  if (!b) throw new Error(`no footer brand "${brandKey}"`);
  const here = (url) => current && url.replace(/\/$/, '') === current.replace(/\/$/, '') ? ' aria-current="page"' : '';
  // One social account, one column and one link per line, so the written pages stay readable.
  const social = Object.entries(b.social).filter(([, v]) => v).map(([kind, v]) =>
    `        <li><a href="${esc(v.url)}" rel="me noopener" target="_blank" aria-label="${esc(b.name)} on ${SOCIAL_NAMES[kind]}" title="${esc(v.label)}">${icon(kind)}</a></li>`);
  const cols = b.columns.flatMap(([title, links]) => [
    `      <nav aria-label="${esc(title)}">`,
    `        <p class="sf-head">${esc(title)}</p>`,
    ...links.map(([label, url]) => `        <a href="${esc(url)}"${here(url)}>${esc(label)}</a>`),
    '      </nav>',
  ]);
  const lines = [
    `<footer class="footer site-footer" data-brand="${brandKey}"${hidden ? ' hidden' : ''}>`,
    '  <div class="wrap">',
    '    <div class="sf-top">',
    `      <a class="sf-brand" href="${esc(b.home)}"><img src="${esc(b.logo)}" alt="" width="40" height="40" loading="lazy"><span><strong>${esc(b.name)}</strong><small>${esc(b.tagline)}</small></span></a>`,
    `      <ul class="sf-social" aria-label="Follow ${esc(b.name)}">`,
    ...social,
    '      </ul>',
    '    </div>',
    '    <div class="sf-cols">',
    ...cols,
    '    </div>',
    '    <div class="sf-bottom">',
    `      <p>© <span class="sf-year"${yearId ? ' id="year"' : ''}>2026</span> ${b.owner}. Made in Canada.</p>`,
    `      <p>Questions? <a href="${esc(b.contact)}"${here(b.contact)}>Contact us</a></p>`,
    ...(note ? [`      <p class="sf-note">${esc(note)}</p>`] : []),
    '    </div>',
    '  </div>',
    '</footer>',
  ];
  return lines.map((l, i) => (i ? indent : '') + l).join('\n');
}

// A page's own address, for marking its link in the footer.
export function pageAddress(file) {
  const www = 'https://www.ofidcrypt.com/';
  if (Array.isArray(PAGES[file])) return '';   // shown on every domain: no link is its own
  if (Object.hasOwn(ADDRESSES, file)) return ADDRESSES[file];
  if (file === 'giddys/index.html') return 'https://giddys.ca/';
  if (PAGES[file] === 'giddys') return 'https://giddys.ca/' + file.replace(/\.html$/, '');
  if (file === 'index.html') return www;
  return www + file.replace(/\.html$/, '');
}

// Replace the page's footer block (one footer, or a run of footers one after another) with the brand's footer, or
// with one footer per brand when PAGES lists several. Returns the new page text.
export function applyFooter(html, file) {
  const brands = [].concat(PAGES[file]);
  const one = /<footer\b[^>]*class="footer[^"]*"[^>]*>[\s\S]*?<\/footer>/y;
  const start = /^([ \t]*)(?=<footer\b[^>]*class="footer)/m.exec(html);
  if (!start) throw new Error(`${file}: no <footer class="footer"> block`);
  let end = start.index + start[1].length;
  for (;;) {
    one.lastIndex = end;
    if (!one.exec(html)) break;
    end = one.lastIndex;
    const gap = /^\s*/.exec(html.slice(end))[0];
    if (!html.startsWith('<footer', end + gap.length)) break;
    end += gap.length;
  }
  if (end === start.index + start[1].length) throw new Error(`${file}: no <footer class="footer"> block`);
  const indent = start[1];
  const footers = brands.map((brand, i) => footerHtml(brand, { current: pageAddress(file), note: NOTES[file] || '', indent, hidden: i > 0, yearId: i === 0 }));
  return html.slice(0, start.index) + indent + footers.join('\n' + indent) + html.slice(end);
}
