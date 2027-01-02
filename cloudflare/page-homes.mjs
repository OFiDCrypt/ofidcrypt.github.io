// Which domain is the real home of each page: the one table for search engines.
//
// Every domain on the Pages project serves the same build, so any page can be opened on any of them
// (giddys.ca/pages/about, www.ofidcrypt.com/tokens, docs.ofidcrypt.com/tokens ...). Google counts each of
// those as a separate copy. functions/_middleware.js uses this table to:
//   1. send a page opened on the wrong domain to its home with a 301 (the address's query is kept),
//   2. write the home address into the page's canonical and og:url tags,
//   3. add an X-Robots-Tag: noindex header to the pages listed in HIDDEN_PAGES and to every pages.dev copy.
// Only pages move. Pictures, styles, scripts and data files (anything with a file extension other than .html)
// stay shared, so brands/, liquidity/, assets/ and the rest work on every domain.
//
// Madden, 25 Dec 2026: Giddy's pages should only be found under Giddy's domains and OFiDCrypt pages only under
// OFiDCrypt's, so each brand has clean records in Google.
//
// Paths here are the site's own file paths, written without .html or a closing slash, in lower case
// (/tokens for tokens.html, /giddys for giddys/index.html). A folder line (ending in '/') covers every page in it.
// A page that no line names belongs to OFiDCrypt: its home is www.ofidcrypt.com with the same path.
// To give a new Giddy's page its home, add one line to HOMES. To add it to giddys.ca's sitemap too, add it to
// `pages` on the giddys.ca line in functions/_middleware.js SITES.

export const WWW = 'https://www.ofidcrypt.com';

// home: the page's real address. For a folder line, home is the domain that serves the folder, and the rest of
// the path follows it (/learn/wallets/overview -> https://docs.ofidcrypt.com/wallets/overview).
// move: false keeps the page where it is when opened elsewhere (only its tags point home).
export const HOMES = [
  // ---------- Giddy's ----------
  { path: '/giddys', home: 'https://giddys.ca/' },                       // Giddy's home (giddys/index.html)
  { path: '/tokens', home: 'https://giddys.ca/tokens' },
  { path: '/collectibles', home: 'https://giddys.ca/collectibles' },
  { path: '/redeem', home: 'https://giddys.ca/redeem' },
  { path: '/cashlinks', home: 'https://giddys.ca/cashlinks' },
  { path: '/blinko', home: 'https://giddys.ca/blinko' },                 // Blinko landing page (blinko.html, team 1)
  { path: '/wheel', home: 'https://giddys.ca/wheel' },                   // Daily Wheel (wheel.html, team 1; added by team 1 on Madden's "Add the line", Dec 28)
  { path: '/shop', home: 'https://shop.giddys.ca/' },                    // Giddy's Shop (shop.html, team 1)
  // The game itself. It stays playable where it is: Trip Sheet frames www.ofidcrypt.com/apps/giddys-blinko/,
  // and a game's saves belong to the address it was played on, so moving players would lose them.
  // Also covers apps/giddys-blinko.html, the old www page that frames the game (home: blinko.giddys.ca/).
  { path: '/apps/giddys-blinko/', home: 'https://blinko.giddys.ca', move: false },

  // ---------- OFiDCrypt subdomains ----------
  { path: '/learn/', home: 'https://docs.ofidcrypt.com' },              // docs (learn/, built by learn/src/build.mjs)
  { path: '/blog/', home: 'https://blog.ofidcrypt.com' },               // blog (blog/, built by blog/src/build.mjs)
];

// Pages left exactly as they are on every domain: no move, and their tags stay as they were before this table.
export const KEEP = [
  '/callback',       // sign-in return page: a sign-in comes back to the domain it started on
  '/wallet',         // waits on Madden to pick the wallet's home (wallet.giddys.ca or www.ofidcrypt.com)
  '/pay',            // pay by phone's phone page: opened at wallet.giddys.ca/pay from a checkout's QR code, where the sign-in wallet works
  '/game/original',  // hidden page, noindex in its own file (left as it is, 25 Dec)
  '/404',            // the not-found page, noindex in its own file
];

// Pages kept out of search with an X-Robots-Tag: noindex header, on every domain. These used to be blocked in
// www's robots.txt, but Google can't read a page that robots.txt blocks, so it never saw their tags or redirects.
export const HIDDEN_PAGES = ['/callback', '/pay', '/promote', '/promote/client-directory'];

// Addresses that are never pages, even without a file extension: Pages Functions and Cloudflare's own paths.
const NOT_PAGES = /^\/(api|cdn-cgi|\.well-known)(\/|$)/i;

// The site path in the form this table uses: lower case, no .html, no /index, no closing slash ('' for the top).
export function pageKey(pathname) {
  return String(pathname || '').toLowerCase().replace(/\.html$/, '').replace(/\/index$/, '').replace(/\/+$/, '');
}

// True for an address that names a page (no extension, .html, or a folder), not a shared file.
export function isPageAddress(pathname) {
  const p = String(pathname || '/');
  if (NOT_PAGES.test(p)) return false;
  const last = p.slice(p.lastIndexOf('/') + 1);
  return !last.includes('.') || /\.html$/i.test(last);
}

// The home of a site path: { url, move } or null for a page in KEEP. `sitePath` is the file's own path
// (for a folder domain, with the folder in front: /learn/wallets/overview).
export function homeOf(sitePath) {
  const key = pageKey(sitePath);
  if (KEEP.includes(key)) return null;
  for (const line of HOMES) {
    const move = line.move !== false;
    if (line.path.endsWith('/')) {
      const folder = line.path.slice(0, -1);
      if (key === folder || key.startsWith(folder + '/')) {
        // Keep the visitor's own spelling of the rest of the path, minus .html and /index.
        const rest = String(sitePath).slice(folder.length).replace(/\.html$/i, '').replace(/\/index$/i, '/') || '/';
        return { url: line.home + rest, move };
      }
    } else if (key === line.path) {
      return { url: line.home, move };
    }
  }
  const own = String(sitePath || '/').replace(/\.html$/i, '').replace(/\/index$/i, '/') || '/';
  return { url: WWW + own, move: true };
}

// Where to send a page opened on `requestUrl` (a URL), or null to serve it here. `sitePath` as for homeOf.
export function homeRedirect(requestUrl, sitePath) {
  const home = homeOf(sitePath);
  if (!home || !home.move) return null;
  const to = new URL(home.url);
  if (to.host === requestUrl.host && pageKey(to.pathname) === pageKey(requestUrl.pathname)) return null;   // already home
  if (!to.search && requestUrl.search) to.search = requestUrl.search;   // gift and cash links carry their query
  return to.toString();
}

// The X-Robots-Tag value for a response, or null for none.
export function robotsHeader(host, pathname) {
  if (String(host).endsWith('.pages.dev')) return 'noindex';     // test and preview copies of the whole site
  if (isPageAddress(pathname) && HIDDEN_PAGES.includes(pageKey(pathname))) return 'noindex';
  return null;
}
