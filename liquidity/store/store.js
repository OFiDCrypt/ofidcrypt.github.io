// Liquidity store: the storefront. One file of store data (products, tokens, copy, server) drives it:
//   <main data-store="stores/giddys/store.json" data-commerce="giddys">  Giddy's Shop (shop.html), or
//   <main data-store-page>  any Commerce store (pages/store.html?s=ADDRESS), then this module.
// Where the file comes from, and which parts are OFiDCrypt's own (checkout, shipping): load-store.js. The sheets: frame.js.
// Layout lives in store.css, colours in the brand pack, checkout in checkout.js.
// checkout.mode "live" uses checkout-live.js (server + wallet module); "demo" uses checkout-demo.js; "test" uses
// checkout-test.js (the app's test shop: no real money, products from the server, see stores/giddys-test/store.json).
// checkout.demo (Madden, Dec 27): while live checkout is off and the owner has the test shop on (admin.giddys.ca/test-shop),
// the store's own Checkout runs the test checkout on the store's own products, marked Demo: Square sandbox cards and
// Solana devnet tokens, with the payment settings of the store file that demo.store names and the words in demo.note.
// Card payments go through pay-card.js and the provider adapter the server names (card-square.js).

import { esc, money, keep } from './format.js';
import { createCart } from './cart.js';
import { initSheets, openSheet, closeSheet, openSheetId, onSheetChange } from './sheets.js';
import { createCheckout } from './checkout.js?v=2027-01-02s3'; // versioned: phones keep unversioned liquidity files up to 4 hours
import { createCardPay } from './pay-card.js';
import { createPhonePay } from './pay-phone.js?v=2027-01-02s3';
import { loadStore } from './load-store.js?v=2027-01-02s3';
import { mountFrame } from './frame.js?v=2027-01-02s3';
import { createDistributor } from './distributor.js';
import { createNavPop } from '../nav-pop.js?v=2026-12-31a';
import { fadeIn } from '../dom.js';   // pictures fade in once loaded, never pop in
/** Every picture just drawn into el fades in (product cards, the gallery, the cart, promos) */
const fadeAll = (el) => el.querySelectorAll('img.fade-in').forEach(fadeIn);

const $ = (id) => document.getElementById(id);
mountFrame();   // the cart bar and the sheets, the same on every store page
const root = document.querySelector('[data-store], [data-store-page]');
const store = await loadStore(root).catch((err) => {
    // pages/store.html with no live store at that address: say so plainly, in the page's own middle
    root.innerHTML = `<section class="group"><h1>${err?.status === 404 ? 'We couldn\u2019t find that store' : 'This store didn\u2019t load'}</h1>`
        + '<p class="lead">Check the address, or try again in a moment.</p></section>';
    root.dataset.ready = '';
    throw err;
});
if (root.dataset.storePage !== undefined) showStoreName(store);
const fmt = (v) => money(v, store.currency, store.locale);

// Owner test mode: ?testcode=CODE from the shop bot's /testcode opens checkout in this tab for the hidden test item
const testCode = new URLSearchParams(location.search).get('testcode');
const demo = store.checkout.mode === 'demo';
// The store file's own checkout. The Demo checkout (on only while live checkout is off and the server says the test shop is on)
// is asked for below without holding up the page: the page waits for it at most DEMO_WAIT, then draws as it is and switches the
// checkout over when the answer comes (Madden, Jan 2: the shop was blank for 1 to 2 s on the website, and in the app the
// middle showed its 1.5 s fallback under the opening's squares, then hid and faded in again).
const DEMO_WAIT = 350;   // ms
const demoAnswer = demoCheckout(store.checkout);
const demoShop = await Promise.race([demoAnswer, new Promise((r) => setTimeout(() => r(undefined), DEMO_WAIT))]);
if (demoShop) store.checkout = demoShop;
// The Demo checkout is on for this wallet, so the Demo mode tab rises here too (liquidity/demo-tab.js). Its saved answer is kept
// per site address, and the wallet page that sets it lives at wallet.giddys.ca, so shop.giddys.ca never saw it (Madden, Jan 2:
// "The demo tab is lost from the shop on web"). In the app both pages share one address, which is why the app showed it.
if (demoShop) window.LiquidityDemoTab?.set(true);
let co = store.checkout;
const testShop = co.mode === 'test';
// The test shop's switch and products come from the server (the owner edits them at admin.giddys.ca/test-shop)
const shop = testShop && !demoShop ? await import('./checkout-test.js?v=2027-01-02s3').then((m) => m.loadShop(co.api)).catch(() => ({ on: false, products: [] })) : null;
let open = Boolean(co.enabled || demo || testCode || shop?.on || demoShop);

/** A Commerce store's page (pages/store.html) takes the store's own name in its title and header */
function showStoreName(file) {
    document.title = `${file.name} | OFiDCrypt Commerce`;
    const brand = document.getElementById('storeName');
    if (brand) brand.textContent = file.name;
}

/** The Demo checkout's settings: the named store file's payment settings with the demo's words, or null while it is off */
async function demoCheckout(live) {
    const d = live.demo;
    if (!d || live.enabled || testCode || live.mode !== 'live') return null;
    try {
        const { loadShop } = await import('./checkout-test.js?v=2027-01-02s3');
        const [status, test] = await Promise.all([loadShop(live.api), fetch(d.store).then((r) => r.json())]);
        return status.on ? { ...test.checkout, demoOf: 'shop', testNote: d.note, button: d.button } : null;
    } catch { return null; }
}

const products = shop
    ? shop.products.map((p) => ({ id: p.id, title: p.title, kind: p.kind, price: p.price, desc: p.desc, pics: [[p.image, p.title]] }))
    : [...store.products];
if (testCode && co.testItem) products.push({ ...co.testItem, kind: 'Owner test', pics: [[store.products[0].pics[0][0], '']], hidden: true });
const byId = new Map(products.map((p) => [p.id, p]));
const priceOf = (id) => byId.get(id)?.price ?? null;
const cart = createCart(store.id, priceOf);

// ---------- static parts from the store file ----------
$('heroImg').src = store.hero.image;
fadeIn($('heroImg'));   // a store's own picture fades in over the page's first one, never pops in
$('heroImg').alt = store.hero.alt;
$('heroTitle').textContent = store.hero.title;
$('heroText').textContent = store.hero.text;

const NOTICE_KEY = `lq-notice-${store.id}`;
// A notice marked "always" (the test shop's "no real money") shows even while checkout is open
if (store.notice && (!open || store.notice.always) && keep('local', NOTICE_KEY) !== 'off') {
    $('noticeTitle').textContent = store.notice.title;
    $('noticeText').textContent = store.notice.text;
    $('notice').hidden = false;
}

// Optional promo strip: a store without promos shows none
if ($('promos')) $('promos').innerHTML = (store.promos || []).map((p) =>
    `<a class="promo" href="${esc(p.href)}"${/^https?:/.test(p.href) ? ' target="_blank" rel="noopener sponsored"' : ''}>` +
    `<img class="fade-in" src="${esc(p.img)}" alt="${esc(p.alt)}" width="800" height="99" loading="lazy"></a>`).join('');
if ($('promos')) fadeAll($('promos'));
if ($('promoGroup')) $('promoGroup').hidden = !(store.promos || []).length;

// ---------- products, and where they are bought (here, or the optional distributor) ----------
const dist = createDistributor(store, renderBuy);
// The distributor's button. With its logo the words stay short (the logo names the place); a product
// with no address there yet (nor a store address) shows Coming soon, switched off.
const awayLink = (p, cls, id = '') => {
    const url = dist.urlOf(p);
    const full = url ? `Buy on ${dist.name}` : `Coming soon on ${dist.name}`;
    const words = dist.logo ? (url ? 'Buy' : 'Coming soon') : full;
    const inner = `${dist.logo ? `<img src="${esc(dist.logo)}" alt="" width="18" height="18">` : ''}${esc(words)}`;
    const label = ` aria-label="${esc(full)}" title="${esc(full)}"`;
    return url
        ? `<a class="${cls}"${id}${label} href="${esc(url)}" target="_blank" rel="noopener">${inner}</a>`
        : `<button class="${cls}"${id}${label} type="button" disabled>${inner}</button>`;
};

function renderBuy() {
    const away = dist.away();
    const shown = products.filter((p) => !p.hidden);
    if (!shown.length) { $('products').innerHTML = `<p class="empty">${shop ? 'The test shop is switched off right now.' : 'No products yet.'}</p>`; return; }
    $('products').innerHTML = shown.map((p) => `
    <article class="card pcard">
      <button class="pic" type="button" data-product="${p.id}" aria-label="See ${esc(p.title)}">
        <img class="fade-in" src="${esc(p.pics[0][0])}" alt="" width="640" height="640" loading="lazy"></button>
      <div class="ptxt"><span class="kind">${esc(p.kind)}</span><h3>${esc(p.title)}</h3></div>
      <div class="price">${fmt(p.price)}</div>
      ${away ? awayLink(p, 'btn') : `<button class="btn btn-primary" type="button" data-add="${p.id}">Add to cart</button>`}
    </article>`).join('');
    fadeAll($('products'));
    $('buySwitch').hidden = !dist.on;
    $('buySwitch').textContent = away ? 'Buy here instead' : `Also on ${dist.name}`;
    $('buySwitch').setAttribute('aria-pressed', String(away));
    const keepsCart = 'Your cart here stays as it is.';
    $('priceNote').innerHTML = !away ? esc(store.priceNote || '')
        : dist.storeUrl
        ? `<a href="${esc(dist.storeUrl)}" target="_blank" rel="noopener">See all of ${esc(store.name)} on ${esc(dist.name)}</a><br>Opens in a new tab; ${esc(dist.name)} sets the price and delivery. ${keepsCart}`
        : `<span class="badge badge-soon">Coming soon</span><br>${esc(store.name)} on ${esc(dist.name)}<br>${keepsCart}`;
    if (shownId != null) showBuy(byId.get(shownId));
}
function showBuy(p) {
    const away = dist.away();
    $('pAdd').hidden = away;
    $('pAway').hidden = !away;
    if (away) $('pAway').outerHTML = awayLink(p, 'btn btn-primary', ' id="pAway"');
}

// ---------- the little message ("... added", "Cart cleared") ----------
// A tab that rises from behind the lower nav, or from behind the cart bar while that shows (liquidity/nav-pop.js; Madden, Dec 29:
// in the style of the Demo mode tab, which is Trip Sheet's cabin calculator tab). say() is also handed to checkout.js.
const pop = createNavPop($('toast'));
function say(msg) { pop(msg); }

// ---------- product sheet ----------
let shownId = null;
function showProduct(id) {
    const p = byId.get(id);
    shownId = id;
    $('gallery').innerHTML = p.pics.map(([src, cap]) =>
        `<figure><img class="fade-in" src="${esc(src)}" alt="" width="640" height="640"><figcaption>${esc(cap)}</figcaption></figure>`).join('');
    fadeAll($('gallery'));
    $('gallery').scrollLeft = 0;
    $('dots').innerHTML = p.pics.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('');
    $('pH').textContent = p.title;
    $('pPrice').textContent = fmt(p.price);
    $('pDesc').textContent = p.desc;
    showBuy(p);
    openSheet('product');
}
$('gallery').addEventListener('scroll', (e) => {
    const g = e.target, i = Math.round(g.scrollLeft / g.clientWidth);
    [...$('dots').children].forEach((d, k) => d.classList.toggle('on', k === i));
}, { passive: true });

// ---------- cart sheet ----------
let checkout = null;

function renderCart() {
    const n = cart.count();
    $('count').textContent = n || '';
    $('cartBarCount').textContent = n || '';
    $('cartBar').classList.toggle('is-on', n > 0 && !openSheetId());   // the cart bar, while the cart has something and no sheet is open
    const lines = cart.lines;
    $('lines').innerHTML = n ? lines.map((l) => { const p = byId.get(l.id); return `
        <div class="line">
          <img class="fade-in" src="${esc(p.pics[0][2] || p.pics[0][0])}" alt="">
          <div><h4>${esc(p.title)}</h4><div class="sub">${fmt(p.price * l.q)}</div></div>
          <div class="qty"><button type="button" data-q="${p.id}" data-d="-1" aria-label="One less ${esc(p.title)}">−</button><b>${l.q}</b><button type="button" data-q="${p.id}" data-d="1" aria-label="One more ${esc(p.title)}">+</button></div>
        </div>`; }).join('') : '<p class="empty">Your cart is empty.</p>';
    fadeAll($('lines'));
    $('cartMore').hidden = !n;
    const disc = co.tokens.find((t) => t.discountPct);
    $('cartSum').innerHTML = `<div><span>Subtotal</span><b>${fmt(cart.subtotal())}</b></div>`
        + (disc ? `<div><span>Pay with ${esc(disc.label)}</span><b>${disc.discountPct}% off</b></div>` : '');
    const p = checkout?.pending();
    $('pendingBox').hidden = !p?.signature;
    $('coClosed').hidden = open;
    $('toCheckout').disabled = !open;
    $('toCheckout').textContent = open ? (co.button || 'Checkout') : 'Checkout opens soon';   // the Demo checkout says so on its button
    $('addTest').hidden = !(testCode && co.testItem);
}
cart.onChange(renderCart);
onSheetChange(renderCart);

// ---------- clicks ----------
document.addEventListener('click', (e) => {
    const t = e.target;
    let el;
    if ((el = t.closest('[data-add]'))) { cart.add(+el.dataset.add); return say(`${byId.get(+el.dataset.add).title} added`); }
    if ((el = t.closest('[data-product]'))) return showProduct(+el.dataset.product);
    if (t.closest('#buySwitch')) {
        dist.set(!dist.away());
        if (!dist.away()) return say('Back to buying here');
        return say(dist.storeUrl ? `Buy buttons now open ${dist.name}` : `${dist.name} links are coming soon`);
    }
    if (t.closest('#pAdd')) { cart.add(shownId); say(`${byId.get(shownId).title} added`); return closeSheet(); }
    if ((el = t.closest('[data-q]'))) return cart.change(+el.dataset.q, +el.dataset.d);
    if (t.closest('#clear')) { cart.clear(); return say('Cart cleared'); }
    if (t.closest('#noticeX')) { $('notice').hidden = true; if ($('noticeOpt').checked) keep('local', NOTICE_KEY, 'off'); return; }
    if (t.closest('#toCheckout') && open && cart.count()) return checkout.start();
    if (t.closest('#pendingCheck')) return checkout.resume();
    if (t.closest('#addTest')) { cart.add(co.testItem.id); return say('Test item added'); }
});

initSheets($('scrim'));
renderBuy();
// The store's own words and products are in: the page may show its middle now. main.store stays hidden until this mark
// (store.css, website and app), so the page never flashes its placeholder ("Giddy's Shop", no products) first.
// After the 1.5 s fallback has already shown the middle, it doesn't fade in again (store.css data-ready="late").
root.dataset.ready = performance.now() > 1400 ? 'late' : '';

// ---------- checkout (loaded only when it can open) ----------
// A Demo checkout answer that came after DEMO_WAIT switches the checkout over now (the notice for a closed shop goes with it).
const lateDemo = demoShop === undefined ? await demoAnswer : null;
if (lateDemo) {
    store.checkout = co = lateDemo;
    open = true;
    if (!store.notice?.always) $('notice').hidden = true;
    window.LiquidityDemoTab?.set(true);
}
if (open) {
    const conn = demo ? await import('./checkout-demo.js') : co.mode === 'test' ? await import('./checkout-test.js?v=2027-01-02s3')
        : await import('./checkout-live.js?v=2027-01-02s3');
    const demoOfStore = Boolean(demoShop || lateDemo);
    const api = conn.createApi(co.api, store, demoOfStore ? { catalog: 'shop' } : {});
    // Pay with phone (computers only): the same cart, store and checkout; the no-server demo has none
    const phone = demo ? null : createPhonePay({ store, server: co.api, demo: co.mode === 'test', catalog: demoOfStore ? 'shop' : undefined });
    checkout = createCheckout({
        store, cart, say, testCode, demo, testShop: co.mode === 'test', api,
        wallet: conn.createWallet(),
        // Card payments: on only when the order server has a card provider switched on (pay-card.js)
        card: createCardPay({ api, app: co.app || 'shop', adapters: conn.cardAdapters }),
        phone,
        priceOf,
        titleOf: (id) => byId.get(id)?.title || `Item ${id}`,
        imgOf: (id) => byId.get(id)?.pics[0][0] || '',
    });
}
renderCart();
