// A store's search data from OFiDCrypt Commerce (cloudflare/store-seo.mjs and its use in functions/_middleware.js): the
// store's words only where it set them, both schema.org blocks kept, noindex when asked, the store's own sitemap, answers
// kept 5 minutes, and the page's own file whenever Commerce is missing, slow or wrong. Run: node --test cloudflare/store-seo.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { copyEsm } from './load-middleware.mjs';

const dir = copyEsm(['cloudflare/store-seo.mjs'], 'store-seo-');
const { storeHead, storeSitemap, mergeHead, forgetStoreSeo } = await import(join(dir, 'cloudflare/store-seo.mjs'));
const { loadMiddleware } = await import('./load-middleware.mjs');
const M = await loadMiddleware();

const HEAD = { url: 'https://shop.giddys.ca/', index: true, jsonld: { '@type': 'ItemList', itemListElement: [] } };
const SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset></urlset>\n';

test('the store\u2019s words win only where it set them, and both data blocks stay', () => {
  const site = { title: 'Giddy\u2019s Shop', description: 'Toys', jsonld: { '@type': 'Store' } };
  const h = mergeHead(site, HEAD);
  assert.equal(h.title, 'Giddy\u2019s Shop'); assert.equal(h.description, 'Toys');
  assert.deepEqual(h.jsonlds.map((x) => x['@type']), ['Store', 'ItemList']);
  assert.equal(h.noindex, undefined);
  const own = mergeHead(site, { ...HEAD, title: 'New title', image: 'https://x.example/s.jpg', index: false });
  assert.equal(own.title, 'New title'); assert.equal(own.image, 'https://x.example/s.jpg'); assert.equal(own.noindex, true);
  assert.equal(mergeHead(site, null), site);
});

test('answers come from COMMERCE_URL, are kept 5 minutes, and anything wrong gives null', async () => {
  forgetStoreSeo();
  const asked = [];
  const fetcher = async (url) => { asked.push(url); return url.includes('sitemap') ? new Response(SITEMAP) : Response.json(HEAD); };
  const env = { COMMERCE_URL: 'https://commerce.test/' };
  assert.deepEqual(await storeHead(env, 'giddys', 'shop.giddys.ca', fetcher), HEAD);
  await storeHead(env, 'giddys', 'shop.giddys.ca', fetcher);
  assert.equal(asked.length, 1, 'kept');
  assert.equal(asked[0], 'https://commerce.test/v1/commerce/stores/giddys/seo?url=https%3A%2F%2Fshop.giddys.ca%2F');
  assert.equal(await storeSitemap(env, 'giddys', 'shop.giddys.ca', fetcher), SITEMAP);
  assert.equal(await storeHead({}, 'giddys', 'shop.giddys.ca', fetcher), null, 'no COMMERCE_URL');
  assert.equal(await storeHead(env, '../x', 'shop.giddys.ca', fetcher), null, 'a bad store id is never asked for');
  assert.equal(await storeHead(env, 'down', 'shop.giddys.ca', async () => { throw new Error('down'); }), null);
  assert.equal(await storeSitemap(env, 'html', 'shop.giddys.ca', async () => new Response('<html>')), null, 'only an XML answer');
});

test('shop.giddys.ca is store giddys, and its sitemap comes from Commerce when it answers', async () => {
  assert.equal(M.SITES['shop.giddys.ca'].store, 'giddys');
  const ASSETS = { fetch: async () => new Response('file', { status: 200 }) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => (String(url).includes('/sitemap.xml') ? new Response(SITEMAP) : Response.json(HEAD));
  try {
    const request = new Request('https://shop.giddys.ca/sitemap.xml');
    const res = await M.onRequest({ request, env: { ASSETS, COMMERCE_URL: 'https://commerce.test' }, next: async () => ASSETS.fetch(request) });
    assert.equal(await res.text(), SITEMAP);
    const none = await M.onRequest({ request, env: { ASSETS }, next: async () => ASSETS.fetch(request) });
    assert.match(await none.text(), /<loc>https:\/\/shop\.giddys\.ca\/<\/loc>/, 'no COMMERCE_URL: the one-line sitemap as before');
    const page = await M.onRequest({ request: new Request('https://shop.giddys.ca/'), env: { ASSETS, COMMERCE_URL: 'https://commerce.test' }, next: async () => ASSETS.fetch(new Request('https://shop.giddys.ca/')) });
    assert.equal(page.status, 200);
  } finally { globalThis.fetch = realFetch; }
});
