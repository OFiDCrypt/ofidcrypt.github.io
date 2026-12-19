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
// Two kinds of line:
//   page:   '/shop'                 the domain's front page is this page; every other address is the
//                                   normal site, so shared files (brands/, liquidity/, stores/...) just work.
//                                   Write pages without .html (Pages serves /shop for shop.html).
//   folder: '/apps/giddys-blinko/'  the domain is this folder: /src/main.js is served from
//                                   /apps/giddys-blinko/src/main.js. Anything the folder doesn't have
//                                   falls back to the normal site.
// A domain that isn't listed (ofidcrypt.com, www.ofidcrypt.com, the pages.dev address) gets the
// normal site, starting at the main OFiDCrypt home.

export const SITES = {
  'blinko.giddys.ca':        { folder: '/apps/giddys-blinko/' },   // the Giddy's Blinko game
  'shop.giddys.ca':          { page: '/shop' },                    // Giddy's Shop
  'giddys.ca':               { page: '/' },                        // Giddy's home: not built yet, shows the main home for now
  'www.giddys.ca':           { page: '/' },                        // same as giddys.ca
  'commerce.ofidcrypt.com':  { page: '/' },                        // OFiDCrypt Commerce: not built yet, shows the main home for now
};

export function siteFor(hostname) {
  return SITES[String(hostname || '').toLowerCase().replace(/\.$/, '')] || null;
}

// Where to look for the request on this domain, in order. null means: serve it as the normal site.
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

export async function onRequest({ request, env, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next();
  const url = new URL(request.url);
  const site = siteFor(url.hostname);
  const tries = plan(site, url.pathname);
  if (!tries) return next();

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
    return res;
  }
  return next();
}
