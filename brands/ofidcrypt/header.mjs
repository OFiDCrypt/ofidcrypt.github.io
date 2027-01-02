// One page header per brand (the bar at the top and the phone menu sheet under it), used by the static pages.
//
// Only the visible header is written here. Each page keeps its own <head> (title, description, canonical,
// share tags, structured data), so every domain's SEO stays its own: giddys.ca pages say Giddy's,
// www.ofidcrypt.com pages say OFiDCrypt. Styles: .header, .nav and .sheet in liquidity/core.css;
// the menu button is run by liquidity/core.js.
//
// Static pages: run `node brands/ofidcrypt/apply.mjs` after changing anything here; it rewrites the
// <header class="header"> block and the <nav class="sheet" id="menu"> after it on each page listed in PAGES
// (cloudflare/header.test.mjs fails if a page is out of date).
// Not here: shop.html and wallet.html (team 1's pages; the wallet header also holds the wallet buttons),
// 404.html (it picks the brand for the domain it is shown on with its own script), and the docs and blog,
// whose builders (learn/src/build.mjs, blog/src/render.mjs) write their own header with search.

// ---------- menus ----------
// Each link: [label, address] or [label, address, label in the phone menu].

const GIDDYS_MENU = [
  ['Home', 'https://giddys.ca/'],
  ['Shop', 'https://shop.giddys.ca/'],
  ['Blinko', 'https://giddys.ca/blinko'],
  ['Cards', 'https://giddys.ca/collectibles'],
  ['Characters', 'https://giddys.ca/#meet-crew'],
  ['Tokens', 'https://giddys.ca/tokens'],
  ['Redeem a gift', 'https://giddys.ca/redeem.html'],
];

const OFIDCRYPT_MENU = [
  ['Home', 'https://www.ofidcrypt.com/', 'OFiDCrypt home'],
  ["Giddy's", 'https://giddys.ca/'],
  ['Partners &amp; ONE Kin', '/kincommunity.html'],
  ['Kinnected', '/pages/kinnected.html'],
  ['About', '/pages/about.html'],
];

// The OFiDCrypt home page jumps to its own sections.
const OFIDCRYPT_HOME_MENU = [
  ['Business', '#business'],
  ["Giddy's", '#giddys'],
  ['Tokens', '#tokens'],
  ['Partners', '#partners'],
  ['Learn', '#learn'],
  ['About', '#about'],
];

// The privacy policy points to the main sites and its own PDF.
const PRIVACY_MENU = [
  ['Home', 'https://www.ofidcrypt.com/', 'OFiDCrypt home'],
  ["Giddy's", 'https://giddys.ca/'],
  ['Shop', 'https://shop.giddys.ca/', "Giddy's Shop"],
  ['Blinko', 'https://giddys.ca/blinko', "Giddy's Blinko"],
  ['PDF', '/docs/files/privacy-policy-1-0-0.pdf', 'Download the PDF'],
];

export const BRANDS = {
  giddys:    { name: "Giddy's",   home: 'https://giddys.ca/',          logo: '/brands/ofidcrypt/media/giddys-logo.webp',    menu: GIDDYS_MENU },
  ofidcrypt: { name: 'OFiDCrypt', home: 'https://www.ofidcrypt.com/',  logo: '/brands/ofidcrypt/media/ofidcrypt-logo.webp', menu: OFIDCRYPT_MENU },
};

// ---------- pages ----------
// brand: which brand's header; current: the menu address marked as this page;
// name and home: the name beside the logo and where it links (default: the brand's own);
// menu: a page's own menu in place of the brand's.

export const PAGES = {
  // giddys.ca
  'giddys/index.html':  { brand: 'giddys', current: 'https://giddys.ca/', home: '/' },
  'tokens.html':        { brand: 'giddys', current: 'https://giddys.ca/tokens', name: "Giddy's Tokens", home: 'https://giddys.ca/tokens' },
  'collectibles.html':  { brand: 'giddys', current: 'https://giddys.ca/collectibles', name: "Giddy's Cards", home: 'https://giddys.ca/collectibles' },
  'redeem.html':        { brand: 'giddys', current: 'https://giddys.ca/redeem.html', name: "Giddy's Gifts", home: 'https://giddys.ca/redeem.html' },
  'cashlinks.html':     { brand: 'giddys', name: "Giddy's Cash Links", home: 'https://giddys.ca/cashlinks.html' },
  'blinko.html':        { brand: 'giddys', current: 'https://giddys.ca/blinko', name: "Giddy's Blinko", home: 'https://giddys.ca/blinko' },
  'wheel.html':         { brand: 'giddys', name: "Giddy's Daily Wheel", home: 'https://giddys.ca/wheel' },   // the Daily Wheel (giddys.ca/wheel, team 1)   // the Blinko landing page (giddys.ca/blinko); its Play buttons open the game
  // www.ofidcrypt.com
  'index.html':                    { brand: 'ofidcrypt', home: '#top', logo: 'brands/ofidcrypt/media/ofidcrypt-logo.webp', menu: OFIDCRYPT_HOME_MENU },
  'pages/about.html':              { brand: 'ofidcrypt', current: '/pages/about.html' },
  'pages/kinnected.html':          { brand: 'ofidcrypt', current: '/pages/kinnected.html' },
  'pages/commerce.html':           { brand: 'ofidcrypt' },
  'pages/concierge.html':          { brand: 'ofidcrypt' },
  'pages/concierge-request.html':  { brand: 'ofidcrypt' },
  'pages/merchant-services.html':  { brand: 'ofidcrypt' },
  'pages/contact.html':            { brand: 'ofidcrypt' },
  'pages/get-sol.html':            { brand: 'ofidcrypt' },   // wallet help: Getting SOL and USDC in Canada
  'pages/signup.html':             { brand: 'ofidcrypt' },
  'pages/plans.html':              { brand: 'ofidcrypt' },
  'pages/seller-terms.html':       { brand: 'ofidcrypt' },
  'kincommunity.html':             { brand: 'ofidcrypt', current: '/kincommunity.html' },
  'promote/client-directory.html': { brand: 'ofidcrypt' },
  'docs/privacy-policy.html':      { brand: 'ofidcrypt', menu: PRIVACY_MENU },
};

// ---------- writing the header ----------

// Labels are written as HTML already (they may hold &amp;); addresses are escaped.
const attr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
// "Partners &amp; ONE Kin" -> "Partners & ONE Kin" for aria-label text.
const plain = (v) => String(v).replace(/&amp;/g, '&');

// The header bar and the phone menu sheet for one page, as lines indented by `indent`.
export function headerHtml(file, { indent = '  ' } = {}) {
  const page = PAGES[file];
  if (!page) throw new Error(`${file}: not in header PAGES`);
  const b = BRANDS[page.brand];
  const name = page.name || b.name;
  const menu = page.menu || b.menu;
  const here = (url) => (page.current && url === page.current ? ' aria-current="page"' : '');
  // The PDF link in the phone menu downloads the file under a readable name.
  const extra = (url) => (url.endsWith('.pdf') ? ' download="OFiDCrypt_Privacy_Policy.pdf"' : '');

  const lines = [
    '<header class="header">',
    '  <div class="wrap">',
    `    <a class="brand" href="${attr(page.home || b.home)}" aria-label="${attr(plain(name))} home">`,
    `      <img src="${attr(page.logo || b.logo)}" alt="" width="36" height="36">`,
    `      ${name}`,
    '    </a>',
    '    <nav class="nav" aria-label="Main">',
    ...menu.map(([label, url]) => `      <a href="${attr(url)}"${here(url)}>${label}</a>`),
    '    </nav>',
    '    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Menu"><span></span></button>',
    '  </div>',
    '</header>',
    '<nav class="sheet" id="menu" aria-label="Menu">',
    ...menu.map(([label, url, sheetLabel]) => `  <a href="${attr(url)}"${here(url)}${extra(url)}>${sheetLabel || label}</a>`),
    '</nav>',
  ];
  return lines.map((l, i) => (i ? indent : '') + l).join('\n');
}

// Replaces the page's header block (the <header class="header"> and the menu sheet after it) with headerHtml().
export function applyHeader(html, file) {
  const block = /^([ \t]*)<header class="header">[\s\S]*?<\/header>\s*<nav class="sheet" id="menu"[^>]*>[\s\S]*?<\/nav>/m.exec(html);
  if (!block) throw new Error(`${file}: no <header class="header"> with its menu sheet`);
  const indent = block[1];
  return html.slice(0, block.index) + indent + headerHtml(file, { indent }) + html.slice(block.index + block[0].length);
}
