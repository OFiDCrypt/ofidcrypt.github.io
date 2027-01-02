// Liquidity store: the checkout flow, in one bottom sheet.
//   1 Delivery   where the order ships (kept in this tab only)
//   2 Payment    tokens (connect a wallet, pick a token, see an estimate) or card (when the server has a card provider on)
//   3 Pay        tokens: the server prices the cart and builds the payment; the buyer's wallet signs it;
//                the server checks it on Solana and marks the order paid.
//                card: the provider's own card form gives a one-time token; the server prices the cart and charges it
//                (pay-card.js; card numbers never touch this page's code or the server)
// Store data, the server and the wallet are passed in, so any Liquidity store can reuse this.
// phone (optional, pay-phone.js): "Pay with phone" beside the usual button on a computer; a phone pays the same cart.
// Which tokens it offers, and under which group headings, comes from the order server (api.tokens());
// the store data only says how each token looks (label, picture, decimals).

import { esc, money, amount, round2, fromRaw, shortId, keep } from './format.js';
import { openSheet, onSheetChange } from './sheets.js';

export function createCheckout({ store, cart, api, wallet, card, phone = null, priceOf, titleOf, imgOf, say, testCode, demo, testShop }) {
    const co = store.checkout;
    const cur = store.currency;
    const fmt = (v) => money(v, cur, store.locale);
    const ship = store.shipping;
    const looks = Object.fromEntries(co.tokens.map((t) => [t.sym, t]));   // how each token looks, from the store data
    let groups = [];                                                       // the server's groups that are on, once loaded
    let bySym = { ...looks };
    const shipKey = `lq-ship-${store.id}`;
    const pendingKey = `lq-pending-${store.id}`;
    const body = document.getElementById('coBody');

    const s = {
        step: 'ship',
        method: 'token',   // 'token' or 'card'
        shipping: readJson('session', shipKey) || { region: ship.defaultRegion },
        token: co.tokens[0].sym,
        tokens: null, tokensFailed: false, prices: null, balances: null,
        order: null, signature: null,
        quoted: null,      // the server's totals for this cart, way of paying and province (POST quote), tax included
        busy: false, msg: null, errors: {},
    };
    let timer = null;
    let cardShown = false;   // the provider's card form is drawn in the review step
    const isCard = () => s.method === 'card';

    // ---------- money maths for the estimate (the server's numbers always win) ----------
    // The server's quote, once loaded for this exact cart, way of paying and province, gives the totals and any sales tax;
    // until then the page works them out the same way, without tax.
    const quoteKey = (sym = s.token) => [s.method, isCard() ? '' : sym, s.shipping.region || '', JSON.stringify(cart.items())].join('|');
    const served = (sym) => (s.quoted && s.quoted.key === quoteKey(sym) ? s.quoted : null);
    function quote(sym = s.token) {
        const subtotal = cart.subtotal();
        const q = served(sym);
        if (isCard()) {
            if (q) return { subtotal: q.subtotalCad, discount: 0, tax: q.taxLines || [], total: q.totalCad, usd: q.totalUsd, est: null };
            return { subtotal, discount: 0, tax: [], total: round2(subtotal), usd: round2(subtotal * co.cadUsd), est: null };
        }
        const t = bySym[sym];
        const discount = q ? round2(q.subtotalCad * (q.discountPct || 0) / 100) : round2(subtotal * (t.discountPct || 0) / 100);
        const tax = q ? q.taxLines || [] : [];
        const total = q ? q.totalCad : round2(subtotal - discount);
        const usd = q ? q.totalUsd : round2(total * co.cadUsd);
        let est = null;
        if (t.fixedCad) est = total / t.fixedCad;
        else if (t.fixedUsd) est = usd / t.fixedUsd;
        else if (s.prices?.[sym]?.price) est = usd / s.prices[sym].price;
        return { subtotal: q ? q.subtotalCad : subtotal, discount, tax, total, usd, est };
    }

    /** Loads the server's totals for what's on screen now (a page without a quote route keeps its own maths) */
    async function refreshQuote() {
        if (!api.quote || !cart.count()) return;
        const key = quoteKey();
        if (s.quoted?.key === key) return;
        try {
            const r = await api.quote({ items: cart.items(), payToken: isCard() ? undefined : s.token, region: s.shipping.region, testCode: testCode || undefined });
            s.quoted = { ...r, key };
        } catch { s.quoted = null; }
    }

    // ---------- rendering ----------
    const STEPS = [['ship', 'Delivery'], ['pay', 'Payment'], ['review', 'Pay']];
    function stepper() {
        const at = { ship: 0, pay: 1, review: 2, paying: 2, done: 3 }[s.step] ?? 0;
        return `<ol class="costeps" aria-label="Checkout steps">${STEPS.map(([, label], i) =>
            `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"${i === at ? ' aria-current="step"' : ''}>${label}</li>`).join('')}</ol>`;
    }
    // The store's contact line; a Commerce store that hasn't set its contact email yet shows none
    const askLine = (lead) => (store.contact
        ? `<p class="note">${esc(lead)} <a href="mailto:${esc(store.contact)}">${esc(store.contact)}</a></p>` : '');
    const info = (title, text, tone = '') => `<div class="dev ${tone}"><b>${esc(title)}</b>${text ? esc(text) : ''}</div>`;
    const msgBox = () => (s.msg ? info(s.msg.title, s.msg.text, s.msg.tone) : '');
    const demoBox = () => (demo ? info('Demo checkout', 'Nothing is charged and no wallet is used. The real shop uses the same steps.') : '');
    // The test checkout's note: the store's own words (the shop's Demo checkout has its own), else the test shop's
    const testBox = () => (testShop ? info(co.testNote?.title || 'Test shop: no real money', co.testNote?.text || 'Cards are Square test cards and tokens are Solana devnet tokens. Nothing is charged or shipped.')
        : testCode ? info('Owner test mode', 'Checkout is open in this tab only, for the hidden test item.') : '');
    // Where a token payment can be seen on Solana (the test shop's go to devnet's explorer)
    const explorerUrl = (sig) => co.explorer + sig + (co.explorerQuery || '');
    const explorerName = co.explorerName || 'Solscan';

    function render() {
        const views = { ship: viewShip, pay: viewPay, review: isCard() ? viewCardReview : viewReview, paying: viewPaying, done: viewDone };
        const withCard = s.step === 'review' && isCard();
        if (cardShown && !withCard) { card.unmount(); cardShown = false; }
        body.innerHTML = `<h2 id="coH">${s.step === 'done' ? 'Thank you' : 'Checkout'}</h2>${s.step === 'done' ? '' : stepper()}${demoBox()}${testBox()}${views[s.step]()}`;
        if (withCard) showCardForm();
    }

    function field(name, label, opts = {}) {
        const v = s.shipping[name] || '';
        const err = s.errors[name];
        return `<label class="field${opts.wide ? ' wide-field' : ''}">${esc(label)}${opts.optional ? ' <span class="opt">optional</span>' : ''}
            <input name="${name}" value="${esc(v)}" autocomplete="${opts.ac || 'on'}" ${opts.type ? `type="${opts.type}"` : ''} ${opts.mode ? `inputmode="${opts.mode}"` : ''} aria-invalid="${err ? 'true' : 'false'}">
            ${err ? `<span class="ferr">${esc(err)}</span>` : ''}</label>`;
    }

    function viewShip() {
        return `<form class="coform" id="shipForm" novalidate>
            ${field('name', 'Full name', { ac: 'name', wide: true })}
            ${field('email', 'Email', { ac: 'email', type: 'email', mode: 'email', wide: true })}
            ${field('address1', 'Street address', { ac: 'address-line1', wide: true })}
            ${field('address2', 'Apartment or unit', { ac: 'address-line2', optional: true, wide: true })}
            ${field('city', 'City', { ac: 'address-level2' })}
            <label class="field">${esc(ship.regionLabel)}<select name="region" autocomplete="address-level1">${ship.regions.map(([c, n]) =>
                `<option value="${c}"${c === s.shipping.region ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
            ${field('postal', ship.postalLabel, { ac: 'postal-code' })}
            <label class="field">Country<input value="${esc(ship.countryName)}" disabled></label>
            <p class="note wide-field">We use these details only to ship this order and send its receipt.</p>
            <button class="btn btn-primary wide-field" type="submit">Continue to payment</button>
        </form>
        <button class="cancel" type="button" data-co="cart">Back to cart</button>`;
    }

    function walletBlock() {
        if (wallet.address) {
            const a = wallet.address;
            return `<div class="wstate on"><i></i><span>${esc(wallet.name || 'Wallet')} connected · ${esc(a.slice(0, 4))}…${esc(a.slice(-4))}</span>
                <button class="linkbtn" type="button" data-co="disconnect">Disconnect</button></div>`;
        }
        const found = wallet.list();
        if (found.length) {
            return `<div class="wallets">${found.map((w) => `<button class="choice" type="button" data-co="connect" data-wallet="${esc(w.name)}">
                ${w.icon ? `<img src="${esc(w.icon)}" alt="">` : `<span class="tile">${esc(w.name[0])}</span>`}
                <div><b>Connect ${esc(w.name)}</b><span>You keep your own keys</span></div></button>`).join('')}</div>`;
        }
        const open = wallet.openInApp();
        const get = wallet.getLinks();
        return `${info('No Solana wallet in this browser', 'Open this page in your wallet app, or get a wallet first.')}
            <div class="wallets">${open.map((w) => `<a class="choice" href="${esc(w.url)}"><span class="tile">${esc(w.name[0])}</span><div><b>Open in ${esc(w.name)}</b><span>Continue checkout inside the app</span></div></a>`).join('')}
            ${get.map((w) => `<a class="choice" href="${esc(w.url)}"><span class="tile">${esc(w.name[0])}</span><div><b>Get ${esc(w.name)}</b><span>${esc(w.note || '')}</span></div></a>`).join('')}</div>
            <p class="note">Write your recovery phrase on paper, keep it offline, then come back and connect.</p>`;
    }

    // The server's groups that are on, each token with its looks and the server's discount
    function useServerList(list) {
        groups = list.groups.filter((g) => g.on).map((g) => ({
            label: g.label,
            tokens: g.tokens.filter((t) => looks[t.sym]).map((t) => ({ ...looks[t.sym], discountPct: t.discountPct })),
        })).filter((g) => g.tokens.length);
        const on = groups.flatMap((g) => g.tokens);
        bySym = { ...looks, ...Object.fromEntries(on.map((t) => [t.sym, t])) };
        if (on.length && !on.some((t) => t.sym === s.token)) s.token = on[0].sym;
    }

    function tokenRows() {
        if (!s.tokens) return `<span class="label">Pay with</span>${s.tokensFailed ? info('Tokens didn\'t load', 'We couldn\'t reach the shop server. Please try again in a moment.', 'bad') : '<p class="note">Loading tokens…</p>'}`;
        return groups.map((g) => `<span class="label tgroup">${esc(g.label)}</span>${tokenGroup(g)}`).join('');
    }

    function tokenGroup(g) {
        return `<div class="list tlist" role="group" aria-label="${esc(g.label)}">${g.tokens.map((t) => {
            const q = quote(t.sym);
            const bal = s.balances?.[t.sym];
            const short = bal != null && q.est != null && bal < q.est;
            return `<button class="trow" type="button" data-co="token" data-sym="${t.sym}" aria-pressed="${t.sym === s.token}">
                <img src="${esc(t.img)}" alt="">
                <div><h4>${esc(t.label)} ${t.badge ? `<span class="badge ${t.discountPct ? 'badge-live' : 'badge-soon'}">${esc(t.badge)}</span>` : ''}</h4><div class="sub">${esc(t.name)}</div></div>
                <div class="val">${q.est != null ? `<b>${amount(q.est)}</b>` : '<b>Live price</b>'}${bal != null ? `<span class="${short ? 'short' : ''}">You have ${amount(bal)}</span>` : ''}</div>
            </button>`;
        }).join('')}</div>`;
    }

    function totals(o) {
        const byCard = o ? o.method === 'card' || Boolean(o.currency) : isCard();
        const t = bySym[o?.payToken || s.token];
        const taxOf = (lines) => round2((lines || []).reduce((n, x) => n + x.cad, 0));
        const q = o
            ? { subtotal: o.subtotalCad, tax: o.taxLines || [], discount: round2(o.subtotalCad - (o.totalCad - taxOf(o.taxLines))), total: o.totalCad, usd: o.totalUsd }
            : quote();
        const rows = [['Subtotal', fmt(q.subtotal)]];
        if (q.discount > 0) rows.push([`${t.label} discount`, '−' + fmt(q.discount)]);
        for (const x of q.tax || []) rows.push([`${esc(x.name)} ${esc(x.ratePct)}%`, fmt(x.cad)]);
        rows.push(['Total', `<b>${fmt(q.total)}</b>`]);
        if (!byCard) rows.push(['About in USD', money(q.usd, 'USD', store.locale)]);
        if (!o && q.est != null) rows.push([`About in ${t.label}`, `${amount(q.est)} ${esc(t.label)}`]);
        return `<div class="list sum">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
    }

    // "Pay with phone" beside the usual button, on a computer only (pay-phone.js); the usual button stays as it was
    const withPhone = (primary) => (phone?.shown()
        ? `<div class="btn-row"><button class="btn" type="button" data-co="phone">Pay with phone</button>${primary}</div>`
        : primary);

    function viewPay() {
        const c = co.card || {};
        const cardOn = Boolean(card?.ready);
        const tiles = `<div class="pay">
                <button class="ptile" type="button" data-co="method" data-m="token" aria-pressed="${!isCard()}"><b>Tokens</b><span>Solana tokens, with perks</span></button>
                <button class="ptile" type="button" ${cardOn ? `data-co="method" data-m="card" aria-pressed="${isCard()}"` : 'disabled aria-disabled="true"'}><b>${esc(c.label || 'Card')}</b><span>${esc(c.note || '')}</span>${cardOn || !card?.loaded ? '' : '<span class="badge badge-soon">Coming soon</span>'}</button>
            </div>`;
        if (isCard()) {
            return `${tiles}
            ${totals()}
            <p class="note">Card payments are in ${esc(cur)}. You enter your card on the next step, in the card processor's secure form.</p>
            ${msgBox()}
            ${withPhone('<button class="btn btn-primary" type="button" data-co="toReview">Review order</button>')}
            <button class="cancel" type="button" data-co="ship">Back to delivery</button>`;
        }
        return `${tiles}
            <span class="label">Your wallet</span>
            ${walletBlock()}
            ${tokenRows()}
            ${totals()}
            <p class="note">${esc(store.priceNote || '')} Estimates use live prices; you see the exact amount before you pay.</p>
            ${msgBox()}
            ${withPhone(`<button class="btn btn-primary" type="button" data-co="toReview"${wallet.address ? '' : ' disabled'}>${wallet.address ? 'Review order' : 'Connect a wallet to continue'}</button>`)}
            <button class="cancel" type="button" data-co="ship">Back to delivery</button>`;
    }

    function linesList(lines) {
        return `<div class="lines">${lines.map((l) => `<div class="line"><img src="${esc(imgOf(l.id))}" alt="">
            <div><h4>${esc(l.title || titleOf(l.id))}</h4><div class="sub">${l.quantity} × ${fmt(l.cad ?? priceOf(l.id))}</div></div>
            <b class="lt">${fmt((l.cad ?? priceOf(l.id)) * l.quantity)}</b></div>`).join('')}</div>`;
    }

    function shipSummary() {
        const a = s.shipping;
        const region = ship.regions.find(([c]) => c === a.region)?.[1] || a.region;
        return `<div class="side"><div><b>Ship to</b><span>${esc(a.name)}, ${esc(a.address1)}${a.address2 ? ', ' + esc(a.address2) : ''}, ${esc(a.city)}, ${esc(region)} ${esc(a.postal)}</span><span>${esc(a.email)}</span></div>
            <button class="linkbtn" type="button" data-co="ship">Edit</button></div>`;
    }

    function payBox() {
        const o = s.order;
        const t = bySym[o.payToken] || bySym[s.token];
        const swap = o.payUi == null;
        const pay = swap ? fromRaw(o.payRaw, t.decimals) : o.payUi;
        const left = Math.max(0, Date.parse(o.expiresAt) - Date.now());
        const mm = Math.floor(left / 60000), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
        return `<div class="paybox">
            <span class="label">You pay</span>
            <div class="big">${swap ? 'Up to ' : ''}${amount(pay)} ${esc(t.label)}</div>
            <span class="note">${swap ? `Your ${esc(t.label)} is swapped to USDC on the way. Your wallet shows the exact amount, usually a little less.` : 'Sent straight to the shop.'}</span>
            <span class="hold" id="coHold">Price held for ${mm}:${ss}</span>
        </div>`;
    }

    function viewReview() {
        const o = s.order;
        return `${shipSummary()}
            <div class="side"><div><b>Pay with</b><span>${esc(bySym[s.token].label)} from ${esc(wallet.name || 'your wallet')}</span></div><button class="linkbtn" type="button" data-co="pay">Edit</button></div>
            ${linesList(o ? o.lines : cart.lines.map((l) => ({ id: l.id, quantity: l.q, cad: priceOf(l.id) })))}
            ${totals(o)}
            ${o ? payBox() : ''}
            ${msgBox()}
            ${o ? `<button class="btn btn-primary" type="button" data-co="sign"${s.busy ? ' disabled' : ''}>Pay in ${esc(wallet.name || 'wallet')}</button>`
                : `<button class="btn btn-primary" type="button" data-co="order"${s.busy ? ' disabled' : ''}>${s.busy ? 'Getting the exact amount…' : 'Get exact amount'}</button>`}
            ${askLine('Questions about an order:')}
            <button class="cancel" type="button" data-co="pay">Back to payment</button>`;
    }

    // Card: the provider's form is drawn into #coCard after render. While paying, only the button and the
    // message change (no render), so the form and what's typed in it stay put.
    function viewCardReview() {
        const total = quote().total;
        return `${shipSummary()}
            <div class="side"><div><b>Pay with</b><span>${esc(co.card?.label || 'Card')}</span></div><button class="linkbtn" type="button" data-co="pay">Edit</button></div>
            ${linesList(cart.lines.map((l) => ({ id: l.id, quantity: l.q, cad: priceOf(l.id) })))}
            ${totals()}
            <span class="label">Card details</span>
            <div class="cardform" id="coCard"><p class="note">Loading the secure card form…</p></div>
            <div id="coCardMsg">${msgBox()}</div>
            <button class="btn btn-primary" type="button" data-co="cardpay" id="coCardPay">Pay ${fmt(total)}</button>
            <p class="note">Your card details go straight to the card processor. ${esc(store.name)} never sees them.</p>
            ${askLine('Questions about an order:')}
            <button class="cancel" type="button" data-co="pay">Back to payment</button>`;
    }

    async function showCardForm() {
        const el = document.getElementById('coCard');
        try {
            // Apple Pay / Google Pay buttons, where the server lists them, pay the same total on a tap
            await card.mount(el, { total: quote().total, currency: cur, onWallet: (wallet) => { if (!s.busy) payByCard(wallet); } });
            cardShown = true;
        } catch (err) {
            el.innerHTML = info('The card form didn\'t load', err?.message || 'Please try again in a moment.', 'bad');
        }
    }

    function cardState(busy, msg) {
        s.busy = busy;
        const btn = document.getElementById('coCardPay');
        if (btn) { btn.disabled = busy; btn.textContent = busy ? 'Paying…' : `Pay ${fmt(quote().total)}`; }
        const box = document.getElementById('coCardMsg');
        if (box) box.innerHTML = msg ? info(msg.title, msg.text, msg.tone) : '';
    }

    async function payByCard(wallet) {
        cardState(true, null);
        try {
            const r = await card.pay({ items: cart.items(), testCode, shipping: s.shipping, total: quote().total, currency: cur, wallet });
            if (r.status === 'paid') { s.order = r; return finish(); }
            if (r.pending && r.orderId) {
                cardState(true, r.inTab
                    ? { title: 'Finish paying in your browser', text: 'Pay on the page that opened. This page shows the order once the payment is in.' }
                    : { title: 'Confirming your payment', text: 'Your bank is still approving it. Please keep this page open and don\'t pay again.' });
                const paid = await waitForCardOrder(r.orderId, r.inTab ? 200 : 20);   // a tab: up to 10 minutes to pay there
                if (paid) { s.order = { ...paid, method: 'card' }; return finish(); }
                if (r.inTab) return cardState(false, { title: 'Payment not taken', text: 'The payment wasn\'t finished in the browser. Press Pay to try again.', tone: 'bad' });
                return cardState(true, { title: 'Still confirming', text: `We'll email ${s.shipping.email} once it's through. Please don't pay again. Order ${shortId(r.orderId)}.` });
            }
            cardState(false, { title: 'Payment not taken', text: r.error || 'Please try again.', tone: 'bad' });
        } catch (err) {
            cardState(false, err?.cancelled ? null : { title: 'Payment not taken', text: err?.message || 'Please try again.', tone: 'bad' });
        }
    }

    // A payment the bank is still approving is finished by the server; ask for the order's status for up to a minute
    async function waitForCardOrder(orderId, tries = 20) {
        for (let i = 0; i < tries; i++) {
            await new Promise((r) => setTimeout(r, 3000));
            try {
                const o = await api.order(orderId);
                if (o.status === 'paid') return o;
                if (o.status === 'payment_failed') return null;
            } catch { /* try again */ }
        }
        return null;
    }

    function viewPaying() {
        const sig = s.signature;
        return `<div class="paybox center">
                <span class="spinner" aria-hidden="true"></span>
                <div class="big">${sig ? 'Checking the payment' : 'Approve in your wallet'}</div>
                <span class="note">${sig ? 'Solana usually confirms in a few seconds. Please keep this page open.' : `Open ${esc(wallet.name || 'your wallet')} and approve the payment.`}</span>
            </div>
            ${msgBox()}
            ${s.order ? `<p class="note">Order ${esc(shortId(s.order.orderId))}</p>` : ''}
            ${sig && !s.busy ? `<button class="btn btn-primary" type="button" data-co="recheck">Check again</button>` : ''}
            ${sig ? `<a class="cancel" href="${esc(explorerUrl(sig))}" target="_blank" rel="noopener">View the payment on ${esc(explorerName)}</a>` : ''}`;
    }

    function viewDone() {
        const o = s.order || {};
        const paidCard = o.card?.last4 ? `<span class="note">Paid by ${esc(o.card.brand ? o.card.brand.replace(/_/g, ' ') : 'card')} ending ${esc(o.card.last4)}</span>` : '';
        // A test or Demo order says plainly that nothing was charged (the store's own words, else the test shop's)
        const practice = testShop ? `<span class="note">${esc(co.testNote?.done || 'This was a test order. Nothing was charged and nothing will be shipped.')}</span>` : '';
        const big = testShop ? co.testNote?.doneTitle || 'Test order complete' : 'Your order is paid';
        return `<div class="paybox center ok"><div class="big">${esc(big)}</div><span class="note">Order ${esc(shortId(o.orderId))}</span>${paidCard}${practice}</div>
            ${o.lines ? linesList(o.lines) : ''}
            ${o.totalCad != null ? totals(o) : ''}
            ${askLine('Keep your order number. Questions:')}
            ${s.signature && !demo && !o.card ? `<a class="btn" href="${esc(explorerUrl(s.signature))}" target="_blank" rel="noopener">View the payment on ${esc(explorerName)}</a>` : ''}
            ${o.receiptUrl && /^https:\/\//.test(o.receiptUrl) ? `<a class="btn" href="${esc(o.receiptUrl)}" target="_blank" rel="noopener">View your card receipt</a>` : ''}
            <button class="btn btn-primary" type="button" data-close>Back to the shop</button>`;
    }

    // ---------- steps ----------
    function go(step) {
        s.step = step; s.msg = null;
        render();
        body.scrollTop = 0;
        if (step === 'pay') loadPricesAndBalances();
    }
    // The Payment step redraws once the server's totals for the chosen way of paying are in
    const requote = () => refreshQuote().then(() => { if (s.step === 'pay') render(); });

    async function loadPricesAndBalances() {
        if (card && !card.ready) card.load().then((on) => { if (on && s.step === 'pay') render(); });
        if (!s.tokens) {
            try { s.tokens = await api.tokens(); useServerList(s.tokens); s.tokensFailed = false; } catch { s.tokens = null; s.tokensFailed = true; }
        }
        if (!s.prices) {
            try { s.prices = await api.prices(); } catch { s.prices = null; }
        }
        if (wallet.address) {
            try { s.balances = await api.balances(wallet.address); } catch { s.balances = null; }
        }
        if (s.step === 'pay') render();
        await requote();
        if (testShop) coverableToken();
    }

    function validateShipping(form) {
        const data = Object.fromEntries(new FormData(form).entries());
        const e = {};
        if (!data.name?.trim()) e.name = 'Please add your name';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email || '')) e.email = 'Please check your email';
        if (!data.address1?.trim()) e.address1 = 'Please add your street address';
        if (!data.city?.trim()) e.city = 'Please add your city';
        if (!new RegExp(ship.postalPattern).test((data.postal || '').trim())) e.postal = `Please check your ${ship.postalLabel.toLowerCase()}`;
        s.shipping = { ...data, country: ship.country, postal: (data.postal || '').trim().toUpperCase() };
        keep('session', shipKey, JSON.stringify(s.shipping));
        s.errors = e;
        return !Object.keys(e).length;
    }

    function startHoldTimer() {
        clearInterval(timer);
        timer = setInterval(() => {
            if (!s.order || s.step !== 'review') return clearInterval(timer);
            const left = Date.parse(s.order.expiresAt) - Date.now();
            const el = document.getElementById('coHold');
            if (left <= 0) {
                clearInterval(timer);
                s.order = null;
                s.msg = { title: 'The price hold ended', text: 'Prices move, so each amount is held for a few minutes. Get a new amount to carry on.' };
                return render();
            }
            if (el) el.textContent = `Price held for ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
        }, 1000);
    }

    // The test shop pays from the tester's devnet test tokens, which are few (Madden's wallet: 0.05 test SOL, no test USDC,
    // 1,000 test GIDDY). A payment the wallet can't cover fails in the wallet's own confirm sheet with only "There was an
    // error preparing your transaction" (Dec 27), so the test shop picks a token the wallet can cover, and stops here with
    // plain words before asking the wallet to sign one it can't.
    const shortOf = (sym) => { const bal = s.balances?.[sym], q = quote(sym); return bal != null && q.est != null && Number(bal) < q.est ? { bal: Number(bal), need: q.est } : null; };
    function coverableToken() {
        if (!shortOf(s.token)) return;
        const ok = groups.flatMap((g) => g.tokens).find((t) => !shortOf(t.sym) && quote(t.sym).est != null);
        if (ok) { s.token = ok.sym; s.order = null; render(); }
    }

    /** True (with the reason on screen) when the test shop's chosen token is more than the wallet holds */
    function stopIfShort() {
        const short = testShop && !isCard() ? shortOf(s.token) : null;
        if (!short) return false;
        s.msg = { title: `Not enough t${s.token}`,   // Demo mode names the test token tSOL, tUSDC (Madden, Dec 28)
                   text: `Your wallet has ${amount(short.bal)} and this order needs ${amount(short.need)}. Pick another test token, or add more on Solana's devnet.`, tone: 'bad' };
        render();
        return true;
    }

    async function placeOrder() {
        if (stopIfShort()) return;
        s.busy = true; s.msg = null; render();
        try {
            s.order = await api.createOrder({ items: cart.items(), payToken: s.token, buyerWallet: wallet.address, testCode: testCode || undefined, shipping: s.shipping });
            startHoldTimer();
        } catch (err) {
            s.msg = err.status === 503
                ? { title: 'Checkout isn\'t open yet', text: 'Card and token payments open when the shop launches.' }
                : { title: 'We couldn\'t start this order', text: err.message, tone: 'bad' };
        }
        s.busy = false; render();
    }

    async function signAndPay() {
        s.busy = true; s.step = 'paying'; s.msg = null; render();
        try {
            s.signature = await wallet.signAndSend(s.order.transaction);
        } catch (err) {
            s.busy = false; s.step = 'review';
            s.msg = { title: 'Payment not sent', text: /reject|cancel|denied/i.test(err?.message || '') ? 'You closed the request in your wallet. Nothing was paid.' : (err?.message || 'Your wallet could not send the payment.'), tone: 'bad' };
            return render();
        }
        writePending();
        await confirmLoop();
    }

    async function confirmLoop(tries = 20) {
        s.busy = true; s.step = 'paying'; s.msg = null; render();
        for (let i = 0; i < tries; i++) {
            try {
                const r = await api.confirm({ orderId: s.order.orderId, signature: s.signature });
                if (r.status === 'paid') return finish();
            } catch (err) {
                s.busy = false;
                s.msg = err.status === 0
                    ? { title: 'Still checking', text: 'We lost the connection. Your payment is safe on Solana; tap Check again.' }
                    : { title: 'We couldn\'t confirm this payment', text: `${err.message} Please ${store.contact ? `email ${store.contact}` : 'contact the store'} with order ${shortId(s.order.orderId)}.`, tone: 'bad' };
                return render();
            }
            await new Promise((r) => setTimeout(r, 3000));
        }
        s.busy = false;
        s.msg = { title: 'Still waiting for Solana', text: 'The payment was sent but isn\'t confirmed yet. Tap Check again in a moment.' };
        render();
    }

    // A phone pays this cart (pay-phone.js); once the server says it's paid, the thank-you shows the order as usual
    async function payByPhone() {
        s.msg = null;
        try {
            await phone.open({
                cart: { items: cart.items(), shipping: s.shipping, testCode: testCode || undefined },
                payToken: isCard() ? null : s.token,
                card: Boolean(card?.ready),
                onPaid: async ({ orderId, method }) => {
                    let o = null;
                    try { o = await api.order(orderId); } catch { /* the thank-you then shows the order number alone */ }
                    s.method = method === 'card' ? 'card' : 'token';
                    s.order = { ...(o || {}), orderId };
                    finish();
                },
            });
        } catch (err) {
            s.msg = { title: 'Pay with phone didn\'t open', text: err?.message || 'Please try again in a moment.', tone: 'bad' };
            render();
        }
    }

    function finish() {
        s.busy = false; s.step = 'done';
        if (!isCard()) clearPending();
        cart.clear();
        render();
    }

    // A payment sent before the page closed is checked again next time
    function writePending() {
        keep('local', pendingKey, JSON.stringify({ order: s.order && { ...s.order, transaction: undefined }, signature: s.signature }));
    }
    function clearPending() { keep('local', pendingKey, null); }
    const pending = () => readJson('local', pendingKey);

    // ---------- events ----------
    body.addEventListener('submit', (e) => {
        if (e.target.id !== 'shipForm') return;
        e.preventDefault();
        if (validateShipping(e.target)) go('pay'); else render();
    });

    body.addEventListener('click', async (e) => {
        const el = e.target.closest('[data-co]');
        if (!el || s.busy && !['recheck'].includes(el.dataset.co)) return;
        const act = el.dataset.co;
        if (act === 'cart') return openSheet('cart');
        if (act === 'ship' || act === 'pay') { s.order = null; return go(act); }
        if (act === 'token') { s.token = el.dataset.sym; s.order = null; s.msg = null; render(); return requote(); }
        if (act === 'method') { s.method = el.dataset.m === 'card' && card?.ready ? 'card' : 'token'; s.order = null; s.msg = null; render(); return requote(); }
        if (act === 'connect') {
            try { await wallet.connect(el.dataset.wallet); s.msg = null; say?.(`${wallet.name} connected`); }
            catch (err) { s.msg = { title: 'Wallet not connected', text: err?.message || 'The wallet did not connect.', tone: 'bad' }; }
            return loadPricesAndBalances().then(render);
        }
        if (act === 'disconnect') { await wallet.disconnect(); s.balances = null; return render(); }
        // A card's Pay button shows the exact total, so the server's quote is in before the card step opens
        if (act === 'toReview') { if (stopIfShort()) return; if (isCard() || wallet.address) { if (isCard()) await refreshQuote(); go('review'); } return; }
        if (act === 'cardpay') return payByCard();
        if (act === 'phone') return payByPhone();
        if (act === 'order') return placeOrder();
        if (act === 'sign') return signAndPay();
        if (act === 'recheck') return confirmLoop(5);
    });

    wallet.onChange(() => { if (s.step === 'pay') render(); });
    onSheetChange((id) => { if (id !== 'checkout') clearInterval(timer); else if (s.step === 'review' && s.order) startHoldTimer(); });

    return {
        start() {
            if (s.step === 'done') s.step = 'ship';
            if (!['paying'].includes(s.step)) { s.order = null; s.step = 'ship'; }
            render();
            openSheet('checkout');
            wallet.restore?.().catch(() => {});
        },
        pending,
        resume() {
            const p = pending();
            if (!p?.order || !p.signature) return;
            s.order = p.order; s.signature = p.signature;
            openSheet('checkout');
            confirmLoop(5);
        },
    };
}

function readJson(kind, key) {
    try { return JSON.parse(keep(kind, key)); } catch { return null; }
}
