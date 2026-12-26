// Checks the search fixes and security headers in functions/_middleware.js and the www sitemap.
// Run: node cloudflare/site-grooming.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
import { loadMiddleware } from './load-middleware.mjs';
const M = await loadMiddleware();

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); n++; };

// ---------- canonical: Giddy's pages belong to giddys.ca ----------
for (const host of ['giddys.ca', 'shop.giddys.ca', 'wallet.giddys.ca', 'commerce.ofidcrypt.com']) {
  const site = M.siteFor(host);
  for (const p of ['/tokens', '/tokens.html', '/collectibles', '/redeem', '/redeem.html', '/cashlinks']) {
    const want = 'https://giddys.ca' + p.replace(/\.html$/, '');
    const got = M.tagsFor(site, host, p).canonical;
    if (site.canonical) continue;   // wallet. and commerce. name one real copy for the whole domain
    eq(got, want, `${host}${p} canonical`);
  }
  if (!site.canonical) eq(M.tagsFor(site, host, '/pages/about').canonical, 'https://www.ofidcrypt.com/pages/about', `${host}/pages/about stays www`);
}
eq(M.tagsFor(M.siteFor('giddys.ca'), 'giddys.ca', '/').canonical, 'https://giddys.ca/', 'giddys.ca home');
eq(M.tagsFor(M.siteFor('expb.ca'), 'expb.ca', '/').canonical, 'https://giddys.ca/tokens', 'coin domain');

// The page files agree with the middleware.
for (const f of ['tokens.html', 'collectibles.html', 'redeem.html', 'cashlinks.html']) {
  const m = /<link rel="canonical" href="([^"]+)"/.exec(read(f));
  eq(m && m[1], 'https://giddys.ca/' + f.replace('.html', ''), `${f} own canonical`);
}

// ---------- giddys.ca sitemap ----------
const gx = M.sitemapFor(M.siteFor('giddys.ca'), 'giddys.ca');
eq([...gx.matchAll(/<loc>([^<]+)/g)].map((m) => m[1]), ['https://giddys.ca/', 'https://giddys.ca/tokens', 'https://giddys.ca/collectibles', 'https://giddys.ca/redeem', 'https://giddys.ca/blinko'], 'giddys.ca sitemap');
eq([...M.sitemapFor(M.siteFor('shop.giddys.ca'), 'shop.giddys.ca').matchAll(/<loc>/g)].length, 1, 'shop sitemap still one page');

// ---------- www sitemap ----------
const xml = read('sitemap.xml');
ok(/^<\?xml[^>]*>\s*(<!--[\s\S]*?-->\s*)?<urlset [^>]*>(\s*<url><loc>[^<]+<\/loc><\/url>)+\s*<\/urlset>\s*$/.test(xml), 'www sitemap is well formed');
const robots = read('robots.txt').split('\n').filter((l) => /^Disallow:/i.test(l)).map((l) => l.split(':')[1].trim()).filter(Boolean);
for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const u = new URL(loc);
  eq(u.host, 'www.ofidcrypt.com', `${loc}: www host`);
  const path = u.pathname === '/' ? 'index.html' : u.pathname.slice(1) + '.html';
  ok(existsSync(new URL(path, root)), `${loc}: page file ${path} exists`);
  ok(!M.oldPageRedirect(u, null), `${loc}: not an old page that redirects`);
  ok(!robots.some((d) => u.pathname === d || u.pathname.startsWith(d.endsWith('/') ? d : d + '/') || u.pathname === d.replace(/\/$/, '')), `${loc}: not blocked by robots.txt`);
  const canon = /<link rel="canonical" href="([^"]+)"/.exec(read(path));
  eq(canon && canon[1].replace(/\/$/, ''), loc.replace(/\/$/, ''), `${loc}: page's canonical is this address`);
}

// ---------- blog: Blinko 2.0 post moved off /test ----------
const blog = { request: new Request('https://blog.ofidcrypt.com/test'), env: { ASSETS: { fetch: async () => new Response('x') } }, next: async () => new Response('x') };
const moved = await M.onRequest(blog);
eq([moved.status, moved.headers.get('Location')], [301, 'https://blog.ofidcrypt.com/giddys-blinko-2-0'], 'blog /test moves');

// ---------- security headers ----------
const blinkoHosts = [...read('apps/giddys-blinko/src/config.js').matchAll(/frameHosts:\s*\[([\s\S]*?)\]/g)][0][1].match(/'[^']+'/g).map((s) => s.slice(1, -1));
const covered = (h) => M.BLINKO_FRAME_ANCESTORS.some((a) => a === h || (a.includes('://*.') && h.startsWith(a.split('*.')[0]) && h.endsWith('.' + a.split('*.')[1])));
for (const h of blinkoHosts) ok(covered(h), `Blinko frame host ${h} allowed by frame-ancestors`);

const ASSETS = { async fetch(req) { return new Response('<html><head><title>x</title></head></html>', { headers: { 'Content-Type': 'text/html' } }); } };
const get = async (address) => {
  const request = new Request(address);
  return M.onRequest({ request, env: { ASSETS }, next: async () => ASSETS.fetch(request) });
};
for (const address of ['https://giddys.ca/', 'https://giddys.ca/tokens', 'https://www.ofidcrypt.com/', 'https://www.ofidcrypt.com/pages/about', 'https://shop.giddys.ca/',
  'https://expb.ca/', 'https://docs.ofidcrypt.com/', 'https://blog.ofidcrypt.com/', 'https://giddys-ofidcrypt.pages.dev/', 'https://ofidcrypt.com/', 'https://www.ofidcrypt.com/bouncyball']) {
  const r = await get(address);
  eq(r.headers.get('X-Frame-Options'), 'SAMEORIGIN', `${address}: X-Frame-Options`);
  eq(r.headers.get('Content-Security-Policy'), "frame-ancestors 'self'", `${address}: frame-ancestors`);
  eq(r.headers.get('X-Content-Type-Options'), 'nosniff', `${address}: nosniff`);
  eq(r.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin', `${address}: referrer`);
  eq(r.headers.get('Strict-Transport-Security'), 'max-age=15552000', `${address}: HSTS about six months, no includeSubDomains or preload`);
  ok(/camera=\(\)/.test(r.headers.get('Permissions-Policy') || ''), `${address}: permissions`);
}
for (const address of ['https://blinko.giddys.ca/', 'https://blinko.giddys.ca/delete-account', 'https://www.ofidcrypt.com/apps/giddys-blinko/', 'https://www.ofidcrypt.com/apps/giddys-blinko/index.html?embed', 'https://giddys.ca/apps/giddys-blinko.html']) {
  const r = await get(address);
  eq(r.headers.get('X-Frame-Options'), null, `${address}: no X-Frame-Options (Trip Sheet frames Blinko)`);
  const fa = r.headers.get('Content-Security-Policy') || '';
  ok(fa.startsWith("frame-ancestors 'self' ") && fa.includes('https://*.trip-sheet.com') && fa.includes('https://*.giddys.ca'), `${address}: Trip Sheet and our sites may frame it`);
  ok(!fa.includes('*;') && !/frame-ancestors[^;]*\s\*(\s|$)/.test(fa), `${address}: no wildcard for every site`);
  eq(r.headers.get('X-Content-Type-Options'), 'nosniff', `${address}: nosniff`);
}
// Redirects carry the headers too, and a header a response already has is kept.
const redirect = await get('https://ofidcrypt.com/pages/about');
eq([redirect.status, redirect.headers.get('X-Frame-Options')], [301, 'SAMEORIGIN'], 'redirect carries headers');
const kept = M.withSecurityHeaders(new Response('x', { headers: { 'Referrer-Policy': 'no-referrer' } }), 'admin.giddys.ca', '/');
eq(kept.headers.get('Referrer-Policy'), 'no-referrer', 'admin keeps its stricter Referrer-Policy');
const admin = await M.onRequest({ request: new Request('https://admin.giddys.ca/cashlinks'), env: { ASSETS }, next: async () => new Response('x') });
eq([admin.headers.get('Referrer-Policy'), admin.headers.get('X-Frame-Options')], ['no-referrer', 'SAMEORIGIN'], 'admin sign-in page: no-referrer kept, framing blocked');

// ---------- shop: no product prices in search data while checkout is off ----------
const store = JSON.parse(read('stores/giddys/store.json'));
const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(read('shop.html'))[1];
if (!store.checkout?.enabled) ok(!/"@type":\s*"(Product|Offer|ItemList)"/.test(ld), 'shop: no Product or Offer markup while checkout is off');

// ---------- icons ----------
// Giddy's domains get Giddy's own favicon.ico and llms.txt; www.ofidcrypt.com keeps OFiDCrypt's.
for (const host of M.GIDDYS_HOSTS) {
  for (const [file, giddys] of Object.entries(M.GIDDYS_FILES)) {
    let asked = null;
    const r = await M.onRequest({ request: new Request(`https://${host}${file}`), env: { ASSETS: { fetch: async (req) => { asked = new URL(req.url).pathname; return new Response('giddys'); } } }, next: async () => new Response('ofidcrypt') });
    eq([r.status, asked], [200, giddys], `${host}: Giddy's ${file}`);
  }
}
for (const file of Object.keys(M.GIDDYS_FILES)) {
  const r = await M.onRequest({ request: new Request(`https://www.ofidcrypt.com${file}`), env: { ASSETS: { fetch: async () => new Response('giddys') } }, next: async () => new Response('ofidcrypt') });
  eq(await r.text(), 'ofidcrypt', `www.ofidcrypt.com: its own ${file}`);
}
for (const giddys of Object.values(M.GIDDYS_FILES)) ok(existsSync(new URL(giddys.slice(1), root)), `Giddy's ${giddys} file exists`);
for (const f of ['favicon.png', 'favicon.ico', M.GIDDYS_ICON.slice(1)]) ok(readFileSync(new URL(f, root)).length < 100_000, `${f} under 100 KB`);
const png = readFileSync(new URL('brands/ofidcrypt/media/ofidcrypt-share.png', root));
eq([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], 'OFiDCrypt share picture is 1200x630');
for (const f of ['index.html', 'docs/privacy-policy.html', 'promote.html', 'learn/index.html', 'blog/index.html']) ok(read(f).includes('ofidcrypt-share.png'), `${f}: full-size share picture`);

console.log(`site grooming: ${n} checks passed`);
