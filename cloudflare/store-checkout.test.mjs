// Checkout for every store (selling step 3, Madden Jan 2 2027: "Checkout first"). A store page's file: the store's own words and
// products from Commerce, OFiDCrypt's own checkout and shipping (a seller can't point checkout at another server), Giddy's Shop
// keeping its switches; every call that prices a cart names its store; and the shared sheets are drawn once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// The site's .js files load as modules in the browser; Node reads this repo's .js as CommonJS, so each is copied as .mjs,
// with its imports of other site files (the server list, the wallet) left out: these tests don't reach them.
const tmp = mkdtempSync(path.join(os.tmpdir(), 'store-checkout-'));
async function load(file) {
    const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
        .replace(/^import '[^']+';.*$/m, '')
        .replace(/^import \{ ofidWallet \} from '[^']+';$/m, 'const ofidWallet = {};');
    const out = path.join(tmp, path.basename(file).replace(/\.js$/, '.mjs'));
    writeFileSync(out, code);
    return import(pathToFileURL(out).href);
}
const { joinStore, addressOf } = await load('liquidity/store/load-store.js');
const { createApi } = await load('liquidity/store/checkout-live.js');
const { mountFrame } = await load('liquidity/store/frame.js');

const PLATFORM = JSON.parse(readFileSync(new URL('../stores/giddys/store.json', import.meta.url), 'utf8'));
const SELLER = {
    id: 'st-0a1b2c3d4e5f', name: 'Maple & Co', products: [{ id: 1, title: 'Soy candle', price: 24, pics: [['https://c/p1', '']] }],
    checkout: { enabled: true, mode: 'live', api: 'https://not-ours.example' }, shipping: { country: 'US' },
};

test('a seller\'s store: its own products and name, OFiDCrypt\'s checkout and shipping, checkout closed until the switch', () => {
    const file = joinStore(SELLER, PLATFORM);
    assert.equal(file.id, SELLER.id);
    assert.equal(file.products.length, 1);
    assert.equal(file.checkout.api, PLATFORM.checkout.api, 'never the seller\'s own server');
    assert.equal(file.checkout.enabled, false);
    assert.equal(file.checkout.testItem, undefined, 'the owner\'s test item is Giddy\'s alone');
    assert.deepEqual(file.checkout.demo, PLATFORM.checkout.demo, 'the Demo checkout for testers');
    assert.deepEqual(file.shipping, PLATFORM.shipping);
    assert.equal(file.hero.title, 'Maple & Co');
    assert.ok(file.hero.image, 'a picture even before the seller sets one');
    assert.equal(file.contact, '', 'no Giddy\'s contact on another store');
    assert.equal(file.notice.title, 'Checkout opens soon');
});

test('Giddy\'s Shop from Commerce keeps its own checkout switches and test item', () => {
    const content = { ...PLATFORM, products: [{ ...PLATFORM.products[0], price: 26 }], checkout: { enabled: true } };
    const file = joinStore(content, PLATFORM, { own: true });
    assert.equal(file.products[0].price, 26, 'the product editor\'s price');
    assert.deepEqual(file.checkout, PLATFORM.checkout, 'the git file\'s checkout, whatever Commerce says');
    assert.equal(file.contact, PLATFORM.contact);
});

test('a store\'s address comes from ?s= and nothing else gets through', () => {
    assert.equal(addressOf('?s=Maple-Co'), 'maple-co');
    assert.equal(addressOf('?s=../admin'), '');
    assert.equal(addressOf(''), '');
});

test('every call that prices a cart names the store', async () => {
    const sent = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts) => { sent.push([url, JSON.parse(opts.body || '{}')]); return { status: 200, ok: true, json: async () => ({}) }; };
    try {
        const api = createApi('https://api.test', { id: 'st-0a1b2c3d4e5f' });
        await api.quote({ items: [] });
        await api.createOrder({ items: [] });
        await api.cardPay({ items: [] });
        await api.cardHandoff({ items: [] });
        assert.deepEqual(sent.map(([, b]) => b.store), Array(4).fill('st-0a1b2c3d4e5f'));
        await createApi('https://api.test').quote({ items: [] });
        assert.equal(sent.at(-1)[1].store, undefined, 'no store: the server takes it as Giddy\'s Shop');
    } finally { globalThis.fetch = realFetch; }
});

test('the sheets are drawn once, and a page that has them keeps its own', () => {
    let html = '';
    const doc = { getElementById: (id) => (html.includes(`id="${id}"`) ? {} : null), body: { insertAdjacentHTML: (_, h) => { html += h; } } };
    assert.equal(mountFrame(doc), true);
    for (const id of ['cartBar', 'scrim', 'product', 'cart', 'checkout', 'toast', 'coBody', 'pendingCheck']) assert.match(html, new RegExp(`id="${id}"`));
    assert.equal(mountFrame(doc), false);
});

test('shop.html and the store page load the shared store file; the store page is kept out of search', () => {
    const shop = readFileSync(new URL('../shop.html', import.meta.url), 'utf8');
    const page = readFileSync(new URL('../pages/store.html', import.meta.url), 'utf8');
    assert.match(shop, /data-commerce="giddys"/);
    assert.doesNotMatch(shop, /id="checkout"/, 'the sheets come from frame.js');
    assert.match(page, /data-store-page/);
    assert.match(page, /<meta name="robots" content="noindex">/);
    assert.match(page, /<base href="\/">/);
});
