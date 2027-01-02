// Checks functions/_middleware.js with a stand-in for Cloudflare's asset server.
// Run: node cloudflare/host-routing.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { loadMiddleware } from './load-middleware.mjs';

// The repo's package.json says CommonJS, but Pages Functions are ES modules: load-middleware.mjs loads a copy.
const { onRequest, plan, siteFor, tagsFor, robotsFor, sitemapFor, SITES, isAdminPath, accessCheck, resetAccessKeyCache } = await loadMiddleware();

// Pretend build: a few files, and Pages' habit of redirecting /x/index.html to /x/ and serving /shop for shop.html.
const FILES = new Set(['/', '/shop', '/wallet', '/assets/js/webapp/wallet.js', '/tokens', '/brands/ofidcrypt/brand.css', '/apps/giddys-blinko/', '/apps/giddys-blinko/src/main.js', '/apps/giddys-blinko/sw.js', '/favicon.png', '/giddys/',
  '/admin/', '/admin/cashlinks', '/admin/test/swap', '/learn/', '/learn/tokens/overview', '/learn/tokens/overview.md', '/learn/llms.txt', '/learn/sitemap.xml', '/learn/search-index.json',
  '/blog/', '/blog/readme-welcome', '/blog/latest.json', '/blog/sitemap.xml', '/blog/feed.xml', '/blog/media/readme-welcome-1.webp']);
const ASSETS = {
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname.endsWith('/index.html')) return new Response(null, { status: 308, headers: { Location: u.pathname.replace(/index\.html$/, '') } });
    return FILES.has(u.pathname) ? new Response('file ' + u.pathname, { status: 200 }) : new Response('not found', { status: 404 });
  },
};
const run = async (address) => {
  const request = new Request(address);
  let passed = null;
  const res = await onRequest({ request, env: { ASSETS }, next: async () => { passed = new URL(request.url).pathname; return ASSETS.fetch(request); } });
  return { status: res.status, body: res.status === 200 ? await res.text() : null, location: res.headers.get('Location'), passed };
};

const checks = [
  ['https://blinko.giddys.ca/', 200, 'file /apps/giddys-blinko/'],
  ['https://blinko.giddys.ca/src/main.js', 200, 'file /apps/giddys-blinko/src/main.js'],
  ['https://blinko.giddys.ca/sw.js', 200, 'file /apps/giddys-blinko/sw.js'],
  ['https://blinko.giddys.ca/favicon.png', 200, 'file /favicon.png'],          // not in the folder: shared file
  ['https://blinko.giddys.ca/apps/giddys-blinko/src/main.js', 200, 'file /apps/giddys-blinko/src/main.js'],
  ['https://shop.giddys.ca/', 200, 'file /shop'],
  ['https://shop.giddys.ca/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'],
  ['https://wallet.giddys.ca/', 200, 'file /wallet'],
  ['https://wallet.giddys.ca/assets/js/webapp/wallet.js', 200, 'file /assets/js/webapp/wallet.js'],
  ['https://SHOP.giddys.ca/', 200, 'file /shop'],
  ['https://giddys.ca/', 200, 'file /giddys/'],
  ['https://commerce.ofidcrypt.com/', 200, 'file /'],
  ['https://ofidcrypt.com/', 301, null],
  ['https://www.giddys.ca/', 301, null],
  ['https://cadgold.ca/', 200, 'file /tokens'],
  ['https://expb.ca/', 200, 'file /tokens'],
  ['https://expb.fun/', 200, 'file /tokens'],
  ['https://giddydollar.com/', 200, 'file /tokens'],
  ['https://giddydollar.ca/', 200, 'file /tokens'],
  ['https://cadgold.ca/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'],
  ['https://www.cadgold.ca/', 301, null],
  ['https://www.ofidcrypt.com/', 200, 'file /'],
  ['https://www.ofidcrypt.com/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'], // pages opened on the wrong domain: page-homes.test.mjs
  ['https://ofidcrypt-github-io.pages.dev/', 200, 'file /'],
  ['https://blinko.giddys.ca/nothing-here', 404, null],
  ['https://docs.ofidcrypt.com/', 200, 'file /learn/'],
  ['https://docs.ofidcrypt.com/tokens/overview', 200, 'file /learn/tokens/overview'],   // same address as on Mintlify
  ['https://docs.ofidcrypt.com/tokens/overview.md', 200, 'file /learn/tokens/overview.md'],
  ['https://docs.ofidcrypt.com/llms.txt', 200, 'file /learn/llms.txt'],
  ['https://docs.ofidcrypt.com/wallets/phantom', 301, null],                        // old Mintlify page, now Solflare
  ['https://docs.ofidcrypt.com/search-index.json', 200, 'file /learn/search-index.json'],
  ['https://blog.ofidcrypt.com/', 200, 'file /blog/'],
  ['https://blog.ofidcrypt.com/readme-welcome', 200, 'file /blog/readme-welcome'],   // same address as on the old HVR blog
  ['https://blog.ofidcrypt.com/feed.xml', 200, 'file /blog/feed.xml'],
  ['https://blog.ofidcrypt.com/media/readme-welcome-1.webp', 200, 'file /blog/media/readme-welcome-1.webp'],
  ['https://blog.giddys.ca/', 200, 'file /blog/'],                                   // Giddy's door to the same blog (Jan 1, 2027)
  ['https://blog.giddys.ca/readme-welcome', 200, 'file /blog/readme-welcome'],        // served here, not sent to blog.ofidcrypt.com
  ['https://blog.giddys.ca/test', 301, null],
  ['https://docs.ofidcrypt.com/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'], // shared Liquidity files
];
for (const [address, status, body] of checks) {
  const r = await run(address);
  assert.equal(r.status, status, address);
  if (body) assert.equal(r.body, body, address);
}

// blog.giddys.ca: no sitemap of its own and no Sitemap line (blog.ofidcrypt.com is every post's search home)
const doorRobots = await run('https://blog.giddys.ca/robots.txt');
assert.equal(doorRobots.status, 200);
assert.doesNotMatch(doorRobots.body, /Sitemap:/);
assert.equal((await run('https://blog.giddys.ca/sitemap.xml')).status, 404);

// The blog's latest.json can be read from another address (the Giddy's Shop app's Read list); other files can't
const openFeed = async (address) => (await onRequest({
  request: new Request(address),
  env: { ASSETS },
  next: async () => ASSETS.fetch(new Request(address)),
})).headers.get('Access-Control-Allow-Origin');
assert.equal(await openFeed('https://blog.ofidcrypt.com/latest.json'), '*');
assert.equal(await openFeed('https://blog.giddys.ca/latest.json'), '*');
assert.equal(await openFeed('https://blog-x.giddys-ofidcrypt.pages.dev/blog/latest.json'), '*');
assert.equal(await openFeed('https://blog.ofidcrypt.com/readme-welcome'), null);
assert.equal(await openFeed('https://giddys.ca/shop'), null);

// A redirect inside the folder comes back without the folder in it
const r = await run('https://blinko.giddys.ca/index.html');
assert.equal(r.status, 308);
assert.equal(r.location, '/');

// POST and other methods are never rewritten
const post = await onRequest({ request: new Request('https://shop.giddys.ca/', { method: 'POST' }), env: { ASSETS }, next: async () => new Response('next', { status: 200 }) });
assert.equal(await post.text(), 'next');

assert.equal(siteFor('blinko.giddys.ca.').folder, '/apps/giddys-blinko/');
assert.equal(plan(null, '/'), null);
// Redirects keep the path
assert.equal((await run('https://ofidcrypt.com/shop?x=1')).location, 'https://www.ofidcrypt.com/shop?x=1');
assert.equal((await run('https://www.giddys.ca/')).location, 'https://giddys.ca/');
assert.equal((await run('https://www.giddydollar.ca/')).location, 'https://giddydollar.ca/');
assert.equal(tagsFor(SITES['cadgold.ca'], 'cadgold.ca', '/').canonical, 'https://giddys.ca/tokens');
assert.doesNotMatch((await run('https://expb.fun/robots.txt')).body, /Sitemap/);

// robots.txt and sitemap.xml per domain
assert.match((await run('https://blinko.giddys.ca/robots.txt')).body, /Sitemap: https:\/\/blinko\.giddys\.ca\/sitemap\.xml/);
assert.match((await run('https://shop.giddys.ca/sitemap.xml')).body, /<loc>https:\/\/shop\.giddys\.ca\/<\/loc>/);
assert.doesNotMatch((await run('https://commerce.ofidcrypt.com/robots.txt')).body, /Sitemap/);
assert.match((await run('https://giddys.ca/sitemap.xml')).body, /<loc>https:\/\/giddys\.ca\/<\/loc>/);
assert.equal(sitemapFor(SITES['commerce.ofidcrypt.com'], 'commerce.ofidcrypt.com'), null);
// The docs keep their own full sitemap (learn/sitemap.xml)
assert.equal((await run('https://docs.ofidcrypt.com/sitemap.xml')).body, 'file /learn/sitemap.xml');
assert.equal((await run('https://blog.ofidcrypt.com/sitemap.xml')).body, 'file /blog/sitemap.xml');
assert.equal((await run('https://www.blog.ofidcrypt.com/readme-welcome')).location, 'https://blog.ofidcrypt.com/readme-welcome');
assert.match((await run('https://docs.ofidcrypt.com/robots.txt')).body, /Sitemap: https:\/\/docs\.ofidcrypt\.com\/sitemap\.xml/);
assert.equal(tagsFor(SITES['docs.ofidcrypt.com'], 'docs.ofidcrypt.com', '/tokens/overview').canonical, 'https://docs.ofidcrypt.com/tokens/overview');

// Giddy's Universe (ofidtales) moved onto the giddys.ca home; old #section links land on the same ids there
for (const old of ['/ofidtales', '/ofidtales.html', '/OFiDTales.html', '/ofidtales/']) {
  const m = await run('https://giddys.ca' + old);
  assert.equal(m.status, 301, old);
  assert.equal(m.location, 'https://giddys.ca/', old);
}
assert.equal((await run('https://giddys.ca/ofidtales-more')).status, 404);
assert.equal((await run('https://giddys.ca/constructor')).status, 404);
assert.equal((await run('https://giddys.ca/')).status, 200);

// Share and search tags
const shop = tagsFor(SITES['shop.giddys.ca'], 'shop.giddys.ca', '/');
assert.equal(shop.canonical, 'https://shop.giddys.ca/');
assert.equal(shop.swap('https://www.ofidcrypt.com/assets/images/webp/digital-gift-toy-poster.webp'), 'https://shop.giddys.ca/assets/images/webp/digital-gift-toy-poster.webp');
assert.equal(tagsFor(SITES['shop.giddys.ca'], 'shop.giddys.ca', '/bouncyball').canonical, 'https://www.ofidcrypt.com/bouncyball');
assert.equal(tagsFor(SITES['wallet.giddys.ca'], 'wallet.giddys.ca', '/').canonical, 'https://www.ofidcrypt.com/wallet.html');
const blinko = tagsFor(SITES['blinko.giddys.ca'], 'blinko.giddys.ca', '/');
assert.equal(blinko.canonical, 'https://blinko.giddys.ca/');
assert.equal(blinko.swap('https://GiddysBlinko.com/assets/share/giddys-blinko-share.png'), 'https://blinko.giddys.ca/assets/share/giddys-blinko-share.png');
assert.equal(tagsFor(SITES['giddys.ca'], 'giddys.ca', '/').canonical, 'https://giddys.ca/');
assert.equal(tagsFor(SITES['commerce.ofidcrypt.com'], 'commerce.ofidcrypt.com', '/').canonical, 'https://www.ofidcrypt.com/');
assert.equal(robotsFor(SITES['commerce.ofidcrypt.com'], 'commerce.ofidcrypt.com'), 'User-agent: *\nAllow: /\n');
assert.equal(SITES['blinko.giddys.ca'].head.siteName, "Giddy's");

// The shop's schema.org prices must match the store data, or search results show old prices
const store = JSON.parse(readFileSync(new URL('../stores/giddys/store.json', import.meta.url)));
const shopHtml = readFileSync(new URL('../shop.html', import.meta.url), 'utf8');
const ld = JSON.parse(shopHtml.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
// While checkout is off the shop lists no products there (Google's Merchant listings want stock, shipping and returns).
const itemList = ld['@graph'].find((n) => n['@type'] === 'ItemList');
if (itemList || store.checkout?.enabled) {
  const listed = itemList.itemListElement.map((e) => [e.item.name, Number(e.item.offers.price)]);
  assert.deepEqual(listed, store.products.map((p) => [p.title, p.price]), 'shop.html schema.org prices differ from stores/giddys/store.json');
}

// ---------- admin address ----------
// Hidden everywhere except admin.giddys.ca, whatever the spelling
for (const address of ['https://giddys.ca/admin/cashlinks', 'https://giddys.ca/admin/', 'https://giddys.ca/admin', 'https://shop.giddys.ca/admin/test/swap',
  'https://expb.ca/admin/cashlinks', 'https://blinko.giddys.ca/admin/cashlinks', 'https://giddys-ofidcrypt.pages.dev/admin/cashlinks',
  'https://www.ofidcrypt.com/admin/cashlinks', 'https://giddys.ca/ADMIN/cashlinks', 'https://giddys.ca/%61dmin/cashlinks', 'https://giddys.ca//admin/cashlinks',
  'https://www.giddys.ca/admin/cashlinks']) {
  assert.equal((await run(address)).status, 404, address);
}
assert.equal(isAdminPath('/administer'), false);
assert.equal((await run('https://giddys.ca/cashlinks-updater.html')).location, 'https://admin.giddys.ca/cashlinks');
assert.equal((await run('https://giddys-ofidcrypt.pages.dev/cashlinks-updater')).location, 'https://admin.giddys.ca/cashlinks');
assert.equal(isAdminPath('/cashlinks'), false);

// A stand-in Cloudflare Access: one RSA key, its certs address, and signed tokens
const TEAM = 'giddys.cloudflareaccess.com', AUD = 'aud-test-123';
const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
  true,
  ['sign', 'verify'],
);
const jwk = { ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1', alg: 'RS256' };
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => String(u) === `https://${TEAM}/cdn-cgi/access/certs` ? new Response(JSON.stringify({ keys: [jwk] }), { status: 200 }) : new Response('no', { status: 404 });
const b64u = (b) => Buffer.from(b).toString('base64url');
const sign = async (claims, kid = 'k1', key = privateKey) => {
  const head = b64u(JSON.stringify({ alg: 'RS256', kid })), body = b64u(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(new Uint8Array(sig));
};
const now = Math.floor(Date.now() / 1000);
const good = { aud: [AUD], iss: `https://${TEAM}`, exp: now + 3600, iat: now, email: 'owner@example.com' };
const ENV = { ASSETS, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
const admin = async (address, env, token, viaCookie = false) => {
  const headers = token ? (viaCookie ? { Cookie: `a=1; CF_Authorization=${token}` } : { 'Cf-Access-Jwt-Assertion': token }) : {};
  const request = new Request(address, { headers });
  const res = await onRequest({ request, env, next: async () => ASSETS.fetch(request) });
  return { status: res.status, body: await res.text(), robots: res.headers.get('X-Robots-Tag') };
};
// Shut until Access is set up, and shut without a valid sign-in
assert.equal((await admin('https://admin.giddys.ca/cashlinks', { ASSETS }, await sign(good))).status, 503);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, null)).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, 'not.a.token')).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, await sign({ ...good, aud: ['other-app'] }))).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, await sign({ ...good, iss: 'https://evil.cloudflareaccess.com' }))).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, await sign({ ...good, exp: now - 10 }))).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, await sign(good, 'unknown'))).status, 403);
const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', ENV, await sign(good, 'k1', other.privateKey))).status, 403);
assert.equal((await admin('https://admin.giddys.ca/cashlinks', { ...ENV, ADMIN_EMAILS: 'someone@example.com' }, await sign(good))).status, 403);
// Open with a valid sign-in, from the header or the cookie, and never indexed
let ok = await admin('https://admin.giddys.ca/cashlinks', ENV, await sign(good));
assert.equal(ok.status, 200); assert.equal(ok.body, 'file /admin/cashlinks'); assert.match(ok.robots, /noindex/);
ok = await admin('https://admin.giddys.ca/', { ...ENV, ADMIN_EMAILS: 'Owner@Example.com' }, await sign(good), true);
assert.equal(ok.status, 200); assert.equal(ok.body, 'file /admin/');
assert.equal((await admin('https://admin.giddys.ca/test/swap', ENV, await sign(good))).body, 'file /admin/test/swap');
assert.equal((await admin('https://admin.giddys.ca/brands/ofidcrypt/brand.css', ENV, await sign(good))).body, 'file /brands/ofidcrypt/brand.css');
assert.match((await admin('https://admin.giddys.ca/robots.txt', ENV, await sign(good))).body, /Disallow: \//);
assert.equal((await admin('https://admin.giddys.ca/robots.txt', ENV, null)).status, 403);
assert.equal((await accessCheck(new Request('https://admin.giddys.ca/'), { ACCESS_TEAM_DOMAIN: 'https://' + TEAM + '/', ACCESS_AUD: 'x,' + AUD }, globalThis.fetch)).reason, 'no sign-in');
resetAccessKeyCache();
globalThis.fetch = realFetch;

console.log(`host routing: ${checks.length + 57} checks passed`);
