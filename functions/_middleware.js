// Cloudflare Pages: one site, many domains.
//
// Every domain on the Pages project serves this same build. This file looks at the address
// someone typed and serves the matching part of the site. The address bar keeps that domain.
// GitHub Pages never runs this file (it is not copied into dist), so main and site-beta are unchanged.
//
// To add a domain or subdomain:
//   1. add one line to SITES below,
//   2. add the domain under Custom domains on the Pages project.
//
// Kinds of line:
//   page:     '/shop'                 the domain's front page is this page; every other address is the
//                                     normal site, so shared files (brands/, liquidity/, stores/...) just work.
//                                     Write pages without .html (Pages serves /shop for shop.html).
//   folder:   '/apps/giddys-blinko/'  the domain is this folder: /src/main.js is served from
//                                     /apps/giddys-blinko/src/main.js. Anything the folder doesn't have
//                                     falls back to the normal site.
//   redirect: 'www.ofidcrypt.com'     send visitors to that domain, same path (301).
//   admin:    'giddys' | 'ofidcrypt'  (with folder: '/admin/') an admin address, and which admin it is. Both addresses serve the
//                                     same admin/ folder; admin/admin-nav.js shows each one its own areas, and the admin server
//                                     functions check roles for that admin's site. Every request needs a valid Cloudflare Access
//                                     sign-in (checked below with ACCESS_TEAM_DOMAIN and ACCESS_AUD, Pages environment
//                                     variables; ACCESS_AUD takes a comma list), and /admin/ is hidden (404) on every other
//                                     domain, pages.dev included. To add an admin or config page, put it in admin/ and it opens
//                                     at <admin address>/<name>.
// Optional on page and folder lines:
//   canonical: 'https://...'          the address search engines should treat as the real one. Leave it out
//                                     and the domain's own address is used. Use it for a domain that only
//                                     shows another site's page for now, so search engines don't count it twice.
//   from:      ['https://...']        addresses written into the page's share tags that should be swapped
//                                     for this domain (so a shared link shows this domain).
//   head:      { title, description, siteName, jsonld }
//                                     the domain's own name and description for search engines and AI answers,
//                                     written into the front page's head (title, description, share tags and
//                                     schema.org data) without changing the page's own files.
//   verify:    'code'                 Google Search Console's HTML tag code for this domain, if you verify
//                                     that way. Verifying with a DNS TXT record in Cloudflare needs nothing here.
//   door:      true                   (folder lines) a second address for a folder that another domain is home to
//                                     (cloudflare/page-homes.mjs): its pages are served here too, not sent home, and
//                                     their canonical and og:url tags still name the home, so search engines count each
//                                     page once. No robots Sitemap line and no sitemap.xml here (the home has them).
//   sitemap:   'own'                  (folder lines) the folder has its own sitemap.xml listing every page; serve that
//                                     instead of the one-line sitemap made here.
//   store:     'giddys'               (page lines) the front page is this OFiDCrypt Commerce store: its search words, share
//                                     picture and product data (with prices) come from Commerce on top of `head`, and
//                                     sitemap.xml is the store's own, with its product photos (cloudflare/store-seo.mjs).
//                                     Needs the COMMERCE_URL Pages setting; without it the page goes out as its file has it.
//   pages:     ['/tokens', ...]       (page lines) more of the domain's own pages to list in its sitemap, after the front page.
//   moved:     { '/old': '/new' }     old addresses on this domain that now live somewhere else: a 301 to the new
//                                     address. Write the old address without .html or a closing slash; /old,
//                                     /old.html and /old/ all match. The browser keeps a #section from the old link.
// A domain that isn't listed (www.ofidcrypt.com, the pages.dev address) gets the normal site as it is.
//
// Which domain is each page's real home (for search engines, and where a page opened on the wrong domain is sent)
// is not decided here: it is one table in cloudflare/page-homes.mjs, used by serveSite, tagsFor and onRequest below.
import { WWW, homeOf, homeRedirect, isPageAddress, robotsHeader } from '../cloudflare/page-homes.mjs';
import { appLinkFile } from '../cloudflare/app-links.mjs';   // phone apps' App Link files and sign-in return pages
import { storeHead, storeSitemap, mergeHead } from '../cloudflare/store-seo.mjs';   // a store's search data from OFiDCrypt Commerce

// The main site's own address (www.ofidcrypt.com): the home of every page that page-homes.mjs doesn't give to Giddy's.
export const MAIN = WWW;
const MAIN_HOST = new URL(MAIN).host;
// Giddy's domains answer a few root files with Giddy's own copy, not OFiDCrypt's (browsers, search engines and AI tools ask for them):
// /favicon.ico is Giddy's bag icon, not the OFiDCrypt planet; /llms.txt is Giddy's summary (giddys/llms.txt), not OFiDCrypt's.
export const GIDDYS_ICON = '/brands/ofidcrypt/media/giddys-favicon.ico';
export const GIDDYS_LLMS = '/giddys/llms.txt';
export const GIDDYS_FILES = { '/favicon.ico': GIDDYS_ICON, '/llms.txt': GIDDYS_LLMS };
export const GIDDYS_HOSTS = ['giddys.ca', 'shop.giddys.ca', 'blog.giddys.ca', 'cadgold.ca', 'expb.ca', 'expb.fun', 'giddydollar.com', 'giddydollar.ca'];

export const SITES = {
  'ofidcrypt.com':           { redirect: 'www.ofidcrypt.com' },
  'blinko.giddys.ca':        { folder: '/apps/giddys-blinko/', from: ['https://GiddysBlinko.com', 'https://giddysblinko.com'], // Giddy's Blinko game
    head: {
      title: "Giddy's Blinko | Free tap-and-drop game from Giddy's",
      description: "Giddy's Blinko is a free tap-and-drop game from Giddy's. Drop balls past spinning bars and spikes, catch 30 and collect the holo cards.",
      siteName: "Giddy's",
      jsonld: {"@context": "https://schema.org", "@type": "VideoGame", "name": "Giddy's Blinko", "url": "https://blinko.giddys.ca/", "description": "A free tap-and-drop game from Giddy's. Drop balls past spinning bars and spikes, catch 30 and collect the holo cards.", "image": "https://blinko.giddys.ca/assets/share/giddys-blinko-share.png", "genre": "Casual", "gamePlatform": "Web browser", "applicationCategory": "Game", "operatingSystem": "Any", "playMode": "SinglePlayer", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "CAD"}, "publisher": {"@type": "Organization", "name": "Giddy's", "url": "https://giddys.ca/"}, "sameAs": ["https://x.com/giddysblinko"]},
    } },
  'shop.giddys.ca':          { page: '/shop', from: ['https://www.ofidcrypt.com'], store: 'giddys' },   // Giddy's Shop (Commerce store one)
  'wallet.giddys.ca':        { page: '/wallet', canonical: 'https://www.ofidcrypt.com/wallet.html' }, // Wallet; search credit stays with www.ofidcrypt.com
  'giddys.ca':               { page: '/giddys/', moved: { '/ofidtales': '/' }, pages: ['/tokens', '/collectibles', '/redeem', '/blinko'] }, // Giddy's home (giddys/index.html); Giddy's Universe (ofidtales) now lives on it
  'www.giddys.ca':           { redirect: 'giddys.ca' },
  'commerce.ofidcrypt.com':  { page: '/', canonical: 'https://www.ofidcrypt.com/' },          // OFiDCrypt Commerce: not built yet, shows the main home
  'docs.ofidcrypt.com':      { folder: '/learn/', sitemap: 'own', moved: { '/wallets/phantom': '/wallets/solflare' } },                           // OFiDCrypt docs (learn/, built by learn/src/build.mjs)
  'blog.ofidcrypt.com':      { folder: '/blog/', sitemap: 'own', moved: { '/test': '/giddys-blinko-2-0' } },                            // OFiDCrypt blog (blog/, built by blog/src/build.mjs); same post addresses as the old HVR blog
  'www.blog.ofidcrypt.com':  { redirect: 'blog.ofidcrypt.com' },
  // Giddy's door to the same blog (Madden, Jan 1, 2027): it opens on Giddy's posts with the Giddy's title (liquidity/blog-brands.js);
  // every post's search home stays blog.ofidcrypt.com for now, so Google counts each post once.
  'blog.giddys.ca':          { folder: '/blog/', door: true, moved: { '/test': '/giddys-blinko-2-0' } },
  // Coin domains: each shows the Giddy's tokens page (tokens.html), which opens that coin's section by itself.
  'cadgold.ca':              { page: '/tokens', canonical: 'https://giddys.ca/tokens', // CADG section
    head: { title: "GIDDY Gold (CADG) | Giddy's tokens", description: "CADG, GIDDY Gold, is the partner token that works alongside GIDDY to power gifting, redemption, loyalty and community flows at Giddy's.", siteName: "Giddy's" } },
  'www.cadgold.ca':          { redirect: 'cadgold.ca' },
  'expb.ca':                 { page: '/tokens', canonical: 'https://giddys.ca/tokens', // e𝕏PB section
    head: { title: "Bouncy Ball (EXPB) | Giddy's tokens", description: "Grow value as we grow. Giddy's Bouncy Ball (EXPB) is a fun, secure and rewarding token with real-world value.", siteName: "Giddy's" } },
  'www.expb.ca':             { redirect: 'expb.ca' },
  'expb.fun':                { page: '/tokens', canonical: 'https://giddys.ca/tokens', // e𝕏PB section
    head: { title: "Bouncy Ball (EXPB) | Giddy's tokens", description: "Grow value as we grow. Giddy's Bouncy Ball (EXPB) is a fun, secure and rewarding token with real-world value.", siteName: "Giddy's" } },
  'www.expb.fun':            { redirect: 'expb.fun' },
  'giddydollar.com':         { page: '/tokens', canonical: 'https://giddys.ca/tokens', // GIDDY section
    head: { title: "GIDDY, the GIDDY Dollar | Giddy's tokens", description: 'GIDDY is designed to reflect the value of one Canadian dollar through real-time commerce. Explore new ways to shop and gift with GIDDY.', siteName: "Giddy's" } },
  'www.giddydollar.com':     { redirect: 'giddydollar.com' },
  'giddydollar.ca':          { page: '/tokens', canonical: 'https://giddys.ca/tokens', // GIDDY section
    head: { title: "GIDDY, the GIDDY Dollar | Giddy's tokens", description: 'GIDDY is designed to reflect the value of one Canadian dollar through real-time commerce. Explore new ways to shop and gift with GIDDY.', siteName: "Giddy's" } },
  'www.giddydollar.ca':      { redirect: 'giddydollar.ca' },
  // Admin and test pages (admin/ folder), only on these two, only after a Cloudflare Access sign-in. admin.ofidcrypt.com
  // (Madden, Jan 2, 2027: "Plan it", "Build step 1") opens only once it is a Pages custom domain inside the Access lock.
  'admin.giddys.ca':         { folder: '/admin/', admin: 'giddys' },
  'admin.ofidcrypt.com':     { folder: '/admin/', admin: 'ofidcrypt' },
};

// ---------- old ofidcrypt.com pages ----------
// Pages of the original site (main, Sep 2026) that now live somewhere else, from the page inventory in the
// site merge plan (Claude Doc "Site merge plan: giddys.ca and ofidcrypt.com", section 3). Retired pages are
// redirected, never deleted: their files stay in the repository. Each line is a 301; the address's query is
// kept (gift and cash links carry theirs) unless the new address has its own. Old address: lower case,
// without .html or a closing slash.
//   decided:   Madden decided it.  suggested: from the plan's table, waiting on his word.
// They apply on www.ofidcrypt.com (once it is on this Pages project), on page domains (giddys.ca, shop.,
// wallet., commerce., the coin domains) and on pages.dev; not on folder domains (blinko., docs, blog, admin).
// A line whose new address is the very address asked for is skipped, so nothing loops.
// Not here: team 1's pages (/shop, /wallet) and pages that stay where they are (the rebuilt OFiDCrypt pages,
// the white paper viewers, /callback, and the pages that already forward with their own refresh).
export const OLD_PAGES = {
  '/pages/livestream':             { to: 'https://www.ofidcrypt.com/', status: 'decided' },           // retired (Madden, 21 Dec); all 19 approved: "Approve all 19", 21 Dec 23:24 UTC
  '/cashlinks':                    { to: 'https://giddys.ca/cashlinks', status: 'decided' },          // Madden, 21 Dec 23:24 UTC (team 1 left it to him)
  '/redeem':                       { to: 'https://giddys.ca/redeem', status: 'decided' },
  '/ofidtales':                    { to: 'https://giddys.ca/', status: 'decided' },
  '/bouncyball':                   { to: 'https://giddys.ca/tokens#expb', status: 'decided' },
  '/cadg':                         { to: 'https://giddys.ca/tokens#cadg', status: 'decided' },
  '/onegiddy':                     { to: 'https://giddys.ca/tokens#giddy', status: 'decided' },
  '/game/blinko':                  { to: 'https://blinko.giddys.ca/', status: 'decided' },
  '/game/play':                    { to: 'https://blinko.giddys.ca/', status: 'decided' },
  '/game/app-play':                { to: 'https://blinko.giddys.ca/', status: 'decided' },
  '/game/app-play-backup':         { to: 'https://blinko.giddys.ca/', status: 'decided' },          // retired
  '/explore/app-featured-phantom': { to: 'https://docs.ofidcrypt.com/wallets/overview', status: 'decided' },
  '/docs':                         { to: 'https://docs.ofidcrypt.com/resources/white-papers', status: 'decided' }, // the folder of document viewers; it had no page (404). Madden, 23 Dec 19:10 UTC: "www.ofidcrypt.com/docs/ returns 404"
  '/docs/main':                    { to: 'https://docs.ofidcrypt.com/introduction', status: 'decided' },
  '/docs/ga1':                     { to: 'https://docs.ofidcrypt.com/introduction', status: 'decided' }, // retired
  '/docs/la1':                     { to: 'https://docs.ofidcrypt.com/introduction', status: 'decided' }, // retired
  '/docs/la2':                     { to: 'https://docs.ofidcrypt.com/introduction', status: 'decided' }, // retired
  '/redeem-backup':                { to: 'https://www.ofidcrypt.com/', status: 'decided' },         // retired
  '/swap-test':                    { to: 'https://www.ofidcrypt.com/', status: 'decided' },         // retired
  '/test-sdk':                     { to: 'https://www.ofidcrypt.com/', status: 'decided' },         // retired
};

export function oldPagePath(pathname) {
  return String(pathname || '').toLowerCase().replace(/\.html$/, '').replace(/\/+$/, '');
}

// Where an old page now lives, as a full address, or null to serve the request as it is.
export function oldPageRedirect(url, site) {
  if (site && !site.page) return null;   // folder, redirect and admin domains keep their own addresses
  const line = Object.hasOwn(OLD_PAGES, oldPagePath(url.pathname)) ? OLD_PAGES[oldPagePath(url.pathname)] : null;
  if (!line) return null;
  const to = new URL(line.to);
  if (!to.search && url.search) to.search = url.search;
  if (to.host === url.host && oldPagePath(to.pathname) === oldPagePath(url.pathname)) return null;   // already there
  return to.toString();
}

// ---------- admin addresses ----------
export const ADMIN_HOST = 'admin.giddys.ca';   // the Giddy's admin, where old admin addresses are sent
/** Which admin an address is ('giddys' or 'ofidcrypt'), or null when it isn't an admin address. */
export function adminSiteOf(hostname) {
  return siteFor(hostname)?.admin || null;
}
// /admin/... on any address that isn't the admin one. Decoded and with doubled slashes folded, so /%61dmin/ or //admin/ can't slip past.
export function isAdminPath(pathname) {
  let p = String(pathname || '');
  try { p = decodeURIComponent(p); } catch { /* keep as is */ }
  p = p.replace(/\/{2,}/g, '/').toLowerCase();
  return p === '/admin' || p.startsWith('/admin/') || p === '/admin.html';
}

const b64urlBytes = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

let certCache = { team: '', at: 0, keys: [] };
async function accessKeys(team, fetcher) {
  if (certCache.team === team && Date.now() - certCache.at < 60 * 60 * 1000 && certCache.keys.length) return certCache.keys;
  const res = await fetcher(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('certs ' + res.status);
  const keys = (await res.json()).keys || [];
  certCache = { team, at: Date.now(), keys };
  return keys;
}
export function resetAccessKeyCache() { certCache = { team: '', at: 0, keys: [] }; }

function tokenFrom(request) {
  const h = request.headers.get('Cf-Access-Jwt-Assertion');
  if (h) return h.trim();
  const m = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('Cookie') || '');
  return m ? m[1] : '';
}

// Checks the sign-in that Cloudflare Access attaches to each request it lets through. Fails closed: with no
// ACCESS_TEAM_DOMAIN / ACCESS_AUD set, or any doubt about the token, the admin pages stay shut.
// Optional ADMIN_EMAILS (comma-separated) narrows it further to those emails.
export async function accessCheck(request, env = {}, fetcher = fetch) {
  const team = String(env.ACCESS_TEAM_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '').toLowerCase();
  const auds = String(env.ACCESS_AUD || '').split(',').map((a) => a.trim()).filter(Boolean);
  if (!team || !auds.length) return { ok: false, status: 503, reason: 'not set up' };
  const token = tokenFrom(request);
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, status: 403, reason: 'no sign-in' };
  try {
    const head = b64urlJson(parts[0]);
    const claims = b64urlJson(parts[1]);
    if (head.alg !== 'RS256') return { ok: false, status: 403, reason: 'bad token' };
    const now = Math.floor(Date.now() / 1000);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!aud.some((a) => auds.includes(a))) return { ok: false, status: 403, reason: 'wrong app' };
    if (claims.iss !== `https://${team}`) return { ok: false, status: 403, reason: 'wrong issuer' };
    if (typeof claims.exp !== 'number' || claims.exp < now) return { ok: false, status: 403, reason: 'expired' };
    if (typeof claims.nbf === 'number' && claims.nbf > now + 60) return { ok: false, status: 403, reason: 'not yet valid' };
    const emails = String(env.ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    if (emails.length && !emails.includes(String(claims.email || '').toLowerCase())) return { ok: false, status: 403, reason: 'not an admin' };
    const keys = await accessKeys(team, fetcher);
    const jwk = keys.find((k) => k.kid === head.kid);
    if (!jwk) return { ok: false, status: 403, reason: 'unknown key' };
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const signed = new TextEncoder().encode(parts[0] + '.' + parts[1]);
    const good = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), signed);
    return good ? { ok: true, email: claims.email || '' } : { ok: false, status: 403, reason: 'bad signature' };
  } catch {
    return { ok: false, status: 403, reason: 'bad token' };
  }
}

const ADMIN_HEADERS = { 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
function adminHeaders(res) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(ADMIN_HEADERS)) out.headers.set(k, v);
  return out;
}
async function notFound(request, env, url) {
  try {
    const page = await env.ASSETS.fetch(new Request(new URL('/404', url), { method: 'GET', headers: request.headers }));
    if (page.ok) return new Response(page.body, { status: 404, headers: { 'Content-Type': page.headers.get('Content-Type') || 'text/html; charset=utf-8' } });
  } catch { /* fall through */ }
  return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export function siteFor(hostname) {
  return SITES[String(hostname || '').toLowerCase().replace(/\.$/, '')] || null;
}

// Where to look for the request on this domain. null means: serve it as the normal site.
export function plan(site, pathname) {
  if (!site) return null;
  if (site.page) {
    if (site.page === '/') return null;
    return pathname === '/' || pathname === '/index.html' ? [site.page] : null;
  }
  if (site.folder) {
    const base = site.folder.replace(/\/$/, '');
    if (pathname === base || pathname.startsWith(base + '/')) return null; // already a full address
    return [base + pathname];
  }
  return null;
}

// Search and share tags for a page served on a listed domain.
// sitePath is the file the address was served from (for a folder domain, with the folder in front). Left out, it is
// worked out from the address as if the folder had the file.
export function tagsFor(site, host, pathname, sitePath) {
  const path = pathname === '/index.html' ? '/' : pathname;
  // A page domain's front page is its own (or the domain's `canonical`); every other page names its home from
  // cloudflare/page-homes.mjs. Pages that table keeps as they are (and admin pages) keep the old rule.
  const front = Boolean(site.page) && path === '/';
  const resolved = sitePath ?? (site.folder ? site.folder.replace(/\/$/, '') + path : path);
  const home = front || site.admin ? null : homeOf(resolved);
  const own = site.page && path !== '/' ? MAIN + path : `https://${host}${path}`;
  return {
    canonical: home ? home.url : (site.canonical || own),
    swap: (value) => {
      for (const from of site.from || []) {
        if (value && value.toLowerCase().startsWith(from.toLowerCase())) return `https://${host}` + value.slice(from.length);
      }
      return value;
    },
  };
}

// robots.txt and sitemap.xml for a listed domain (the normal site keeps its own files).
export function robotsFor(site, host) {
  if (site.canonical || site.door) return 'User-agent: *\nAllow: /\n';
  return `User-agent: *\nAllow: /\nSitemap: https://${host}/sitemap.xml\n`;
}
export function sitemapFor(site, host) {
  if (site.canonical || site.door || site.sitemap === 'own') return null;
  const urls = ['/', ...(site.pages || [])].map((p) => `  <url><loc>https://${host}${p}</loc></url>\n`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`;
}

// head: the front page's head when it isn't the line's own (a store's, merged in cloudflare/store-seo.mjs).
function retag(res, site, host, pathname, sitePath, head) {
  const type = res.headers.get('Content-Type') || '';
  if (!type.includes('text/html') || typeof HTMLRewriter === 'undefined') return res;
  const t = tagsFor(site, host, pathname, sitePath);
  let hasCanonical = false;
  const front = pathname === '/' || pathname === '/index.html';
  const h = front ? (head || site.head) : null;
  const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const set = (value) => ({ element(el) { if (value) el.setAttribute('content', value); } });
  const extra = [];
  for (const ld of h?.jsonlds || (h?.jsonld ? [h.jsonld] : [])) extra.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  if (h?.noindex) extra.push('<meta name="robots" content="noindex">');
  if (site.verify && front) extra.push(`<meta name="google-site-verification" content="${esc(site.verify)}">`);
  return new HTMLRewriter()
    .on('title', { element(el) { if (h?.title) el.setInnerContent(h.title); } })
    .on('meta[name="description"], meta[property="og:description"], meta[name="twitter:description"]', set(h?.description))
    .on('meta[property="og:title"], meta[name="twitter:title"]', set(h?.title))
    .on('meta[property="og:site_name"]', set(h?.siteName))
    .on('link[rel="canonical"]', { element(el) { hasCanonical = true; el.setAttribute('href', t.canonical); } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute('content', t.canonical); } })
    .on('meta[property="og:image"], meta[name="twitter:image"]', { element(el) { el.setAttribute('content', h?.image || t.swap(el.getAttribute('content'))); } })
    .on('meta[property="og:image:alt"], meta[name="twitter:image:alt"]', set(h?.imageAlt))
    .on('head', { element(el) { el.onEndTag((end) => {
      if (!hasCanonical) end.before(`<link rel="canonical" href="${esc(t.canonical)}">`, { html: true });
      for (const x of extra) end.before(x, { html: true });
    }); } })
    .transform(res);
}

// ---------- cash links ----------
// The public copy of cashlinks-data.json goes out without the cash links themselves. The page gets a card's link
// from /api/cashlinks/claim (functions/api/cashlinks/claim.js) only after Google confirms the reCAPTCHA answer.
export function isCashLinksData(pathname) {
  let p = String(pathname || '');
  try { p = decodeURIComponent(p); } catch { /* keep as is */ }
  return p.replace(/\/{2,}/g, '/').toLowerCase() === '/cashlinks-data.json';
}
export function withoutCashLinks(cards) {
  if (!Array.isArray(cards)) return [];
  return cards.map((card) => {
    if (!card || typeof card !== 'object') return card;
    const { cashLink, ...rest } = card;
    return { ...rest, claim: 'server' };
  });
}
async function publicCashLinksData(request, next) {
  const res = await next();
  if (!res.ok) return res;
  try {
    const cards = withoutCashLinks(await res.json());
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(cards, null, 2), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response('[]', { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
}

// ---------- security headers ----------
// Sent with every response on every domain (www.ofidcrypt.com and pages.dev included). A header the response
// already has is kept (admin pages keep their stricter Referrer-Policy).
// Framing: no other site may show these pages inside its own page (clickjacking, copies passed off as ours),
// except Giddy's Blinko, which Trip Sheet and our own sites show in a frame (apps/giddys-blinko/src/config.js frameHosts).
export const BLINKO_FRAME_ANCESTORS = [
  'https://giddys.ca', 'https://*.giddys.ca', 'https://ofidcrypt.com', 'https://*.ofidcrypt.com',
  'https://trip-sheet.com', 'https://*.trip-sheet.com', 'https://trip-sheet-app.pages.dev', 'https://trip-sheet.ca', 'https://*.trip-sheet.ca',
  'capacitor://localhost', 'https://localhost',   // store app builds, same list as the game's own
];
export function isBlinkoAddress(host, pathname) {
  return host === 'blinko.giddys.ca' || /^\/apps\/giddys-blinko(\/|\.html$|$)/i.test(String(pathname || ''));
}
export function securityHeaders(host, pathname) {
  const blinko = isBlinkoAddress(host, pathname);
  const headers = {
    'Content-Security-Policy': `frame-ancestors 'self'${blinko ? ' ' + BLINKO_FRAME_ANCESTORS.join(' ') : ''}`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    // About six months (180 days). Every domain on this project answered over HTTPS when this was raised (Dec 26, 2026).
    // includeSubDomains would also bind subdomains served elsewhere (Railway, GoDaddy forwards), so it waits; never preload.
    'Strict-Transport-Security': 'max-age=15552000',
  };
  if (!blinko) headers['X-Frame-Options'] = 'SAMEORIGIN';   // older browsers; Blinko relies on frame-ancestors alone
  return headers;
}
export function withSecurityHeaders(res, host, pathname) {
  if (!res || res.status === 101) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(securityHeaders(host, pathname))) if (!out.headers.has(k)) out.headers.set(k, v);
  if (isOpenFeed(host, pathname)) out.headers.set('Access-Control-Allow-Origin', '*');
  return out;
}

// ---------- open feeds ----------
// The blog's latest.json (titles, dates, pictures, brands; public on the blog already) can be read from another address: the
// Giddy's Shop app's side panel reads the live list from blog.ofidcrypt.com, so new posts show without a new app build
// (Madden, Jan 1, 2027). Only this file; nothing else on the site is opened to other addresses.
export function isOpenFeed(host, pathname) {
  const blog = SITES[host]?.folder === '/blog/';
  return pathname === '/blog/latest.json' || (blog && pathname === '/latest.json');
}

// ---------- search headers ----------
// X-Robots-Tag: noindex on pages.dev copies and on the pages that cloudflare/page-homes.mjs keeps out of search.
// A response that already has one (admin pages) keeps its own.
export function withSearchHeaders(res, host, pathname) {
  const value = robotsHeader(host, pathname);
  if (!value || !res || res.status === 101 || res.headers.has('X-Robots-Tag')) return res;
  const out = new Response(res.body, res);
  out.headers.set('X-Robots-Tag', value);
  return out;
}

// ---------- page homes ----------
// The address of a page's home when this response is that page served on another domain, or null to serve it here.
// Only a page that was found (200, HTML) moves: shared files, missing pages and Pages' own tidy-up redirects stay.
export function homeFor(request, res, url, sitePath) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!res || res.status !== 200 || !isPageAddress(url.pathname)) return null;
  const type = res.headers.get('Content-Type');
  if (type && !type.includes('text/html')) return null;
  return homeRedirect(url, sitePath);
}

// ---------- trying another domain on a preview ----------
// A pages.dev preview can't be opened as giddys.ca or www.ofidcrypt.com, so the per-domain rules (page homes, tags,
// sitemaps) can't be seen there. On a pages.dev address only, ?_as=<domain> serves the request as that domain would:
//   https://seo-page-homes.giddys-ofidcrypt.pages.dev/tokens?_as=www.ofidcrypt.com  ->  301 to https://giddys.ca/tokens
// A redirect then lands on the real (live) domain. Never for an admin address. Real domains ignore _as.
export function previewAs(url) {
  if (!url.hostname.toLowerCase().endsWith('.pages.dev')) return null;
  const as = String(url.searchParams.get('_as') || '').toLowerCase();
  if (!as || adminSiteOf(as) || !(Object.hasOwn(SITES, as) || as === MAIN_HOST)) return null;
  const to = new URL(url);
  to.hostname = as;
  to.searchParams.delete('_as');
  return to;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const as = previewAs(url);
  const ctx = as ? { ...context, request: new Request(as.toString(), context.request) } : context;
  return withSearchHeaders(withSecurityHeaders(await route(ctx), host, url.pathname), host, url.pathname);
}

async function route({ request, env, next }) {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const site = siteFor(host);
  // Every domain, pages.dev included: the cash links file never carries the links.
  if (isCashLinksData(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) return publicCashLinksData(request, next);
  // The old address of the cash links admin tool now lives on the admin address.
  if (/^\/cashlinks-updater(\.html)?\/?$/i.test(url.pathname)) return Response.redirect(`https://${ADMIN_HOST}/cashlinks`, 301);
  // Admin pages exist only on the admin addresses. Everywhere else (other domains, pages.dev, www) they don't.
  if (!site?.admin && isAdminPath(url.pathname)) return notFound(request, env, url);
  // Old ofidcrypt.com pages that now live elsewhere (OLD_PAGES above).
  const oldTo = oldPageRedirect(url, site);
  if (oldTo) return Response.redirect(oldTo, 301);
  if (!site) {
    // www.ofidcrypt.com serves the normal site; a Giddy's page (or a docs or blog page) opened there goes home.
    // Other unlisted domains (pages.dev previews) serve everything as it is, so a branch can be checked whole.
    const res = await next();
    const to = host === MAIN_HOST ? homeFor(request, res, url, url.pathname) : null;
    return to ? Response.redirect(to, 301) : res;
  }
  if (site.admin) {
    const check = await accessCheck(request, env);
    if (!check.ok) {
      const msg = check.status === 503 ? 'Admin sign-in is not set up yet.' : 'Sign in through Cloudflare Access to open the admin pages.';
      return new Response(msg, { status: check.status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...ADMIN_HEADERS } });
    }
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...ADMIN_HEADERS } });
    if (url.pathname === '/sitemap.xml') return notFound(request, env, url);
    return adminHeaders(await serveSite(request, env, next, url, site, host));
  }
  return serveSite(request, env, next, url, site, host);
}

async function serveSite(request, env, next, url, site, host) {

  if (site.redirect) {
    return Response.redirect(`https://${site.redirect}${url.pathname}${url.search}`, 301);
  }

  const old = url.pathname.toLowerCase().replace(/\.html$/, '').replace(/\/+$/, '');
  const moved = site.moved && Object.hasOwn(site.moved, old) ? site.moved[old] : null;
  if (moved) {
    const to = new URL(moved, url);
    if (!to.search && url.search) to.search = url.search;   // keep the address's query
    return Response.redirect(to.toString(), 301);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();

  if (url.pathname === '/robots.txt') {
    return new Response(robotsFor(site, host), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (url.pathname === '/sitemap.xml') {
    const own = site.store ? await storeSitemap(env, site.store, host) : null;   // a store's own, with its product photos
    if (own) return new Response(own, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    const xml = sitemapFor(site, host);
    if (xml) return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    if (site.door) return notFound(request, env, url);   // the home domain's sitemap lists these pages
  }

  // A phone app's App Link statement or sign-in return page on its own domain (cloudflare/app-links.mjs). Served as it is:
  // Android refuses an assetlinks.json behind a redirect, and the return page must stay on this domain.
  const appFile = appLinkFile(host, url.pathname);
  if (appFile) return env.ASSETS.fetch(new Request(new URL(appFile, url), request));

  if (Object.hasOwn(GIDDYS_FILES, url.pathname) && GIDDYS_HOSTS.includes(host)) {
    return env.ASSETS.fetch(new Request(new URL(GIDDYS_FILES[url.pathname], url), request));
  }

  // Serve the page, or send it to its home domain if this domain isn't it (cloudflare/page-homes.mjs).
  // A page domain's front page and the admin pages are always served here.
  const front = Boolean(site.page) && (url.pathname === '/' || url.pathname === '/index.html');
  const finish = async (res, sitePath) => {
    const to = front || site.admin || site.door ? null : homeFor(request, res, url, sitePath);
    if (to) return Response.redirect(to, 301);
    const head = front && site.store && res.ok ? mergeHead(site.head, await storeHead(env, site.store, host)) : null;
    return retag(res, site, host, url.pathname, sitePath, head);
  };

  const tries = plan(site, url.pathname);
  if (!tries) return finish(await next(), url.pathname);   // a page domain's other pages, or a folder's full address

  for (const path of tries) {
    const target = new URL(path + url.search, url);
    const res = await env.ASSETS.fetch(new Request(target, request));
    if (res.status === 404) continue;
    // Pages tidies addresses with a redirect (for example /x/index.html to /x/). Keep the visitor
    // on their own domain's address by taking the folder back out of the redirect.
    if (res.status >= 300 && res.status < 400 && site.folder) {
      const loc = res.headers.get('Location');
      if (loc) {
        const to = new URL(loc, target);
        const base = site.folder.replace(/\/$/, '');
        if (to.host === url.host && (to.pathname === base || to.pathname.startsWith(base + '/'))) {
          to.pathname = to.pathname.slice(base.length) || '/';
          return new Response(null, { status: res.status, headers: { Location: to.pathname + to.search } });
        }
      }
    }
    return finish(res, path);   // found in the folder (or a page domain's front page)
  }
  return finish(await next(), url.pathname);   // not in the folder: the normal site's file of that name
}
