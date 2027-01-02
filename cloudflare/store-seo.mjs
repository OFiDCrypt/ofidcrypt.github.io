// ================================================================
// cloudflare/store-seo.mjs
// Search data for a store's page, from OFiDCrypt Commerce (Madden, Jan 2, 2027: "handle SEO and thumbnails and stuff for
// people stores"). A domain line in functions/_middleware.js with `store: '<store id>'` gets, on its front page:
//   - the store's own title, description, site name and share picture, only where the store set them in Commerce
//     (otherwise the page keeps the words written in its file),
//   - schema.org data for every product with its price and availability, so search shows the products,
//   - noindex when the store chose to stay out of search,
// and its sitemap.xml from Commerce, with the product photos. Commerce's answers are kept 5 minutes. When Commerce is slow
// or down, or COMMERCE_URL (a Pages setting) is missing, the page goes out exactly as its file has it.
// ================================================================

const KEEP_MS = 5 * 60 * 1000, WAIT_MS = 2500, MAX = 100;
const kept = new Map();   // "<kind> <store> <host>" -> { at, value }

async function ask(env, kind, store, host, fetcher) {
  const base = String(env.COMMERCE_URL || '').replace(/\/+$/, '');
  if (!base || !/^[a-z0-9-]{1,60}$/.test(store)) return null;
  const key = `${kind} ${store} ${host}`;
  const hit = kept.get(key);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.value;
  const path = kind === 'head' ? 'seo' : 'sitemap.xml';
  const res = await fetcher(`${base}/v1/commerce/stores/${store}/${path}?url=${encodeURIComponent(`https://${host}/`)}`, { signal: AbortSignal.timeout(WAIT_MS) }).catch(() => null);
  let value = null;
  if (res && res.ok) value = kind === 'head' ? await res.json().catch(() => null) : await res.text().catch(() => null);
  if (kind === 'sitemap' && value && !value.startsWith('<?xml')) value = null;
  if (kept.size >= MAX) kept.delete(kept.keys().next().value);
  kept.set(key, { at: Date.now(), value });
  return value;
}

/** The store's head from Commerce ({ title?, description?, siteName?, image?, imageAlt?, index, jsonld? }), or null */
export const storeHead = (env, store, host, fetcher = fetch) => ask(env, 'head', store, host, fetcher);
/** The store's sitemap.xml from Commerce, or null */
export const storeSitemap = (env, store, host, fetcher = fetch) => ask(env, 'sitemap', store, host, fetcher);
export function forgetStoreSeo() { kept.clear(); }

/** The domain line's own head with the store's on top: the store's words win where it set them; both schema.org blocks go in. */
export function mergeHead(siteHead, store) {
  if (!store) return siteHead || null;
  const h = { ...(siteHead || {}) };
  for (const k of ['title', 'description', 'siteName', 'image', 'imageAlt']) if (typeof store[k] === 'string' && store[k]) h[k] = store[k];
  h.jsonlds = [siteHead?.jsonld, store.jsonld].filter((x) => x && typeof x === 'object');
  delete h.jsonld;
  if (store.index === false) h.noindex = true;
  return h;
}

// ================================================================
// End of cloudflare/store-seo.mjs
// ================================================================
