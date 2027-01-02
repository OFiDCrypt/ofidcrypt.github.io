// ================================================================
// apps/giddys-shop/site/app-pay/app-pay.js
// Giddy's Shop Android app: the card step, in a browser tab (shop.giddys.ca/app-pay?h=<key>, apps/giddys-shop/site/README.md).
// Google Pay on the web refuses to run inside an app's own web view (Google's OR_BIBED_21, Madden Dec 27), so the app's
// checkout hands its cart to the server (POST /api/payments/card/handoff) and opens this page in a browser tab.
//
//   1. GET /api/payments/card/handoff/<key>: the cart, the delivery details and the server's total.
//   2. Square's own card form and Google Pay button (liquidity/store/card-square.js, the same adapter as the shop's checkout).
//   3. Pay: POST /api/payments/card/pay with the hand-off key as its idempotency key, so a second press pays once and the
//      app already knows the order id.
//   4. Paid: back to the app (an intent: link to https://shop.giddys.ca/app-paid, which the app claims). The app asks the server
//      whether the order is paid; nothing this page says is taken as payment.
//      Pay by phone (from=desktop: a computer's checkout showed this page as a QR code): no app to go back to; the computer asks.
// ================================================================

import { mount, tokenize } from '/liquidity/store/card-square.js';

// ====================== SETTINGS ======================
const API = (globalThis.GIDDYS_SERVERS && globalThis.GIDDYS_SERVERS.swap) || 'https://api.giddys.ca';
const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const APP_RETURN = (orderId) => `intent://shop.giddys.ca/app-paid?order=${encodeURIComponent(orderId)}#Intent;scheme=https;package=ca.giddys.shop;end`;

const $ = (id) => document.getElementById(id);
const key = new URLSearchParams(location.search).get('h') || '';
let order = null;     // the hand-off: { app, items, testCode, shipping, catalog, store, lines, totalCad, currency }
let busy = false;

// ====================== HELPERS ======================
async function call(path, options = {}) {
    const res = await fetch(API + path, { ...options, headers: { 'Content-Type': 'application/json' } });
    let body = {};
    try { body = await res.json(); } catch { /* empty */ }
    if (res.status === 202) return { ...body, pending: true };
    if (!res.ok || body.success === false) throw new Error(body.error || 'Something went wrong. Please try again.');
    return body;
}
const money = (n, cur) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: cur || 'CAD' }).format(Number(n) || 0);
function say(title, text, bad) {
    $('msg').innerHTML = '';
    const box = document.createElement('div');
    box.className = bad ? 'msg bad' : 'msg';
    const b = document.createElement('b'); b.textContent = title;
    const p = document.createElement('div'); p.textContent = text;
    box.append(b, p);
    $('msg').append(box);
}
function line(label, value) {
    const li = document.createElement('li');
    const a = document.createElement('span'); a.textContent = label;
    const b = document.createElement('span'); b.textContent = value;
    li.append(a, b);
    return li;
}

// ====================== PAYING ======================
async function pay(wallet) {
    if (busy) return;
    busy = true;
    $('pay').disabled = true;
    say('Paying…', 'Please keep this page open.');
    try {
        const { token, verificationToken } = await tokenize({ total: order.totalCad, currency: order.currency, shipping: order.shipping, wallet });
        const r = await call('/api/payments/card/pay', { method: 'POST', body: JSON.stringify({
            app: order.app, sourceId: token, verificationToken, idempotencyKey: key,
            items: order.items, testCode: order.testCode, shipping: order.shipping, catalog: order.catalog,
            store: order.store,   // the store the cart is from (checkout for every store); none means Giddy's Shop
        }) });
        done(r.orderId, r.pending);
    } catch (err) {
        busy = false;
        $('pay').disabled = false;
        if (err && err.cancelled) { $('msg').innerHTML = ''; return; }
        say('Payment not taken', (err && err.message) || 'Please try again.', true);
    }
}

function done(orderId, pending) {
    $('card').hidden = true;
    $('pay').hidden = true;
    $('title').textContent = pending ? 'Payment on its way' : 'Paid, thank you';
    // Pay by phone (a computer's checkout showed this page as a QR code): the computer finishes the order, there is no app to go back to
    if (order.from === 'desktop') return say(pending ? 'Your bank is still approving it' : 'Your order is in', 'Your computer finishes the order now. You can close this page.');
    say(pending ? 'Your bank is still approving it' : 'Your order is in', 'Going back to the Giddy\u2019s Shop app. If it doesn\u2019t open, tap the button.');
    const back = $('back');
    back.textContent = 'Back to the Giddy\u2019s Shop app';
    back.href = /Android/.test(navigator.userAgent) ? APP_RETURN(orderId) : 'https://shop.giddys.ca/';
    back.hidden = false;
    try { location.href = back.href; } catch { /* the button */ }
}

// ====================== START ======================
(async function start() {
    if (!KEY.test(key)) { $('lead').textContent = 'This page takes a payment started in the Giddy\u2019s Shop app. Start the payment again in the app.'; return; }
    try {
        order = await call(`/api/payments/card/handoff/${key}`);
        const config = (await call(`/api/payments/config?app=${encodeURIComponent(order.app)}`)).card;
        if (!config) throw new Error('Card payments are not open right now.');
        $('lead').textContent = `${order.from === 'desktop' ? 'From your computer\u2019s checkout. ' : ''}For ${order.shipping.name}, delivered to ${order.shipping.city}.`;
        (order.lines || []).forEach((l) => $('lines').append(line(`${l.title} × ${l.quantity}`, money(l.cad * l.quantity, order.currency))));
        (order.taxLines || []).forEach((t) => $('lines').append(line(`${t.name} (${t.ratePct}%)`, money(t.cad, order.currency))));
        $('total').replaceChildren(...line('Total', money(order.totalCad, order.currency)).childNodes);
        $('total').hidden = false;
        await mount($('card'), config, { total: order.totalCad, currency: order.currency, onWallet: (w) => pay(w) });
        $('pay').textContent = `Pay ${money(order.totalCad, order.currency)}`;
        $('pay').hidden = false;
        $('pay').addEventListener('click', () => pay());
    } catch (err) {
        $('lead').textContent = (err && err.message) || 'This payment link has run out. Please start the payment again in the app.';
    }
})();

// ================================================================
// End of apps/giddys-shop/site/app-pay/app-pay.js
// ================================================================
