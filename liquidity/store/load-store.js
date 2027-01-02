// Liquidity store: where a store page gets its store file (selling step 3, every store on one checkout, Madden Jan 2 2027).
// Every store's own words and products come from OFiDCrypt Commerce, the ones its owner edits in the product editor.
// How it pays (the order server, tokens, cards, the Demo checkout) and where it ships always come from OFiDCrypt's own
// settings, Giddy's Shop's store file in git, so a seller can never point a checkout at another server.
//
//   <main data-store="stores/giddys/store.json" data-commerce="giddys">   Giddy's Shop (shop.html): OFiDCrypt's own store.
//        Its words and products come from Commerce's published file; when Commerce doesn't answer in time, the git file
//        is used whole, as before.
//   <main data-store-page>   pages/store.html?s=ADDRESS: any live Commerce store, by its address. A seller's store takes
//        practice payments (the Demo checkout, for testers) until SELLERS_LIVE, matching the order server's
//        COMMERCE_STORES_CHECKOUT switch (giddy-key-swaps checkout.js).
//
//   loadStore(root) -> the store file store.js reads, or throws when there is no such store

import '../../assets/js/site/servers.js';   // GIDDYS_SERVERS.commerce

const PLATFORM = '/stores/giddys/store.json';   // OFiDCrypt's own payment and shipping settings
const WAIT_MS = 1500;                            // how long Giddy's Shop waits for Commerce before using its git file
const SELLERS_LIVE = false;                      // true only together with COMMERCE_STORES_CHECKOUT=live on the order server
const ADDRESS = /^[a-z0-9][a-z0-9.-]{1,99}$/;   // a store's address on Commerce (commerce.store_addresses)
const DEFAULT_HERO = { image: '/brands/ofidcrypt/media/commerce-trailer-poster.webp', alt: '', text: '' };
const SELLER_NOTICE = {
    title: 'Checkout opens soon',
    text: 'This store is new on OFiDCrypt Commerce. You can fill your cart now and pay once checkout opens.',
};

const getJson = async (url, ms) => {
    const res = await fetch(url, ms ? { signal: AbortSignal.timeout(ms) } : {});
    if (!res.ok) throw Object.assign(new Error(`${url} answered ${res.status}`), { status: res.status });
    return res.json();
};

/** A store's published file from Commerce (its own words, products and pictures) */
function commerceFile(address, ms) {
    const base = String(globalThis.GIDDYS_SERVERS?.commerce || '').replace(/\/+$/, '');
    if (!base) return Promise.reject(new Error('Commerce is not set up here'));
    return getJson(`${base}/v1/commerce/stores/${encodeURIComponent(address)}`, ms);
}

/**
 * The store file a page shows: the store's own parts from Commerce, OFiDCrypt's checkout and shipping.
 * own: OFiDCrypt's own store (Giddy's Shop keeps its checkout switches); otherwise a seller's store, whose
 * checkout stays closed (Demo checkout only, for testers) until SELLERS_LIVE.
 */
export function joinStore(content, platform, { own = false } = {}) {
    const { checkout, shipping, ...rest } = content;   // a seller's own checkout and shipping settings are never used
    const pay = { ...platform.checkout };
    if (!own) {
        delete pay.testItem;   // the owner's hidden test item is Giddy's Shop's alone
        pay.enabled = SELLERS_LIVE && pay.enabled;
    }
    return {
        currency: platform.currency,
        locale: platform.locale,
        ...rest,
        hero: { ...DEFAULT_HERO, title: rest.name || '', ...(rest.hero || {}) },
        notice: rest.notice || (own ? platform.notice : SELLER_NOTICE),
        priceNote: rest.priceNote ?? (own ? platform.priceNote : 'Prices in CAD.'),
        contact: rest.contact || (own ? platform.contact : ''),
        products: rest.products || [],
        shipping: platform.shipping,
        checkout: pay,
    };
}

/** The store's address from pages/store.html?s=ADDRESS, or '' */
export function addressOf(search = location.search) {
    const s = new URLSearchParams(search).get('s') || '';
    return ADDRESS.test(s.toLowerCase()) ? s.toLowerCase() : '';
}

export async function loadStore(root) {
    const own = root.dataset.commerce;
    if (own) {
        // Giddy's Shop: the git file is the fallback for everything, and the payment settings whatever Commerce says
        const [platform, content] = await Promise.all([getJson(root.dataset.store), commerceFile(own, WAIT_MS).catch(() => null)]);
        return content && content.id === own ? joinStore(content, platform, { own: true }) : platform;
    }
    const address = addressOf();
    if (!address) throw Object.assign(new Error('No store was named.'), { status: 404 });
    const [platform, content] = await Promise.all([getJson(PLATFORM), commerceFile(address)]);
    return joinStore(content, platform);
}
