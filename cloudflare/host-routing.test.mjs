// Checks functions/_middleware.js with a stand-in for Cloudflare's asset server.
// Run: node cloudflare/host-routing.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The repo's package.json says CommonJS, but Pages Functions are ES modules: load a copy as .mjs.
const copy = join(mkdtempSync(join(tmpdir(), 'hosts-')), 'middleware.mjs');
writeFileSync(copy, readFileSync(new URL('../functions/_middleware.js', import.meta.url)));
const { onRequest, plan, siteFor, tagsFor, robotsFor, sitemapFor, SITES } = await import(copy);

// Pretend build: a few files, and Pages' habit of redirecting /x/index.html to /x/ and serving /shop for shop.html.
const FILES = new Set(['/', '/shop', '/tokens', '/brands/ofidcrypt/brand.css', '/apps/giddys-blinko/', '/apps/giddys-blinko/src/main.js', '/apps/giddys-blinko/sw.js', '/favicon.png', '/giddys/',
  '/learn/', '/learn/tokens/overview', '/learn/tokens/overview.md', '/learn/llms.txt', '/learn/sitemap.xml', '/learn/search-index.json']);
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
  ['https://www.ofidcrypt.com/shop', 200, 'file /shop'],
  ['https://ofidcrypt-github-io.pages.dev/', 200, 'file /'],
  ['https://blinko.giddys.ca/nothing-here', 404, null],
  ['https://docs.ofidcrypt.com/', 200, 'file /learn/'],
  ['https://docs.ofidcrypt.com/tokens/overview', 200, 'file /learn/tokens/overview'],   // same address as on Mintlify
  ['https://docs.ofidcrypt.com/tokens/overview.md', 200, 'file /learn/tokens/overview.md'],
  ['https://docs.ofidcrypt.com/llms.txt', 200, 'file /learn/llms.txt'],
  ['https://docs.ofidcrypt.com/search-index.json', 200, 'file /learn/search-index.json'],
  ['https://docs.ofidcrypt.com/brands/ofidcrypt/brand.css', 200, 'file /brands/ofidcrypt/brand.css'], // shared Liquidity files
];
for (const [address, status, body] of checks) {
  const r = await run(address);
  assert.equal(r.status, status, address);
  if (body) assert.equal(r.body, body, address);
}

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
assert.match((await run('https://docs.ofidcrypt.com/robots.txt')).body, /Sitemap: https:\/\/docs\.ofidcrypt\.com\/sitemap\.xml/);
assert.equal(tagsFor(SITES['docs.ofidcrypt.com'], 'docs.ofidcrypt.com', '/tokens/overview').canonical, 'https://docs.ofidcrypt.com/tokens/overview');

// Share and search tags
const shop = tagsFor(SITES['shop.giddys.ca'], 'shop.giddys.ca', '/');
assert.equal(shop.canonical, 'https://shop.giddys.ca/');
assert.equal(shop.swap('https://www.ofidcrypt.com/assets/images/webp/digital-gift-toy-poster.webp'), 'https://shop.giddys.ca/assets/images/webp/digital-gift-toy-poster.webp');
assert.equal(tagsFor(SITES['shop.giddys.ca'], 'shop.giddys.ca', '/bouncyball').canonical, 'https://www.ofidcrypt.com/bouncyball');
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
const listed = ld['@graph'].find((n) => n['@type'] === 'ItemList').itemListElement.map((e) => [e.item.name, Number(e.item.offers.price)]);
assert.deepEqual(listed, store.products.map((p) => [p.title, p.price]), 'shop.html schema.org prices differ from stores/giddys/store.json');

console.log(`host routing: ${checks.length + 24} checks passed`);
