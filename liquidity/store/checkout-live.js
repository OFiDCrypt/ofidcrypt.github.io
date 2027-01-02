// Liquidity store: the live connections for checkout.
//   api     talks to the store's order server (today: the giddy-key-swaps checkout and payments routes)
//   cardAdapters  the card form of each provider the server can switch on (pay-card.js picks one)
//   wallet  the site's swappable wallet module (Wallet Standard first; more providers plug into
//           assets/js/wallet/config.js without touching the store)
// A store that uses another server or wallet only needs a file with the same exports.
// Every store shares this checkout (selling step 3): each call that prices a cart names the store (its store file's id, the
// Commerce store the server prices from: 'giddys' for Giddy's Shop).

import { ofidWallet } from '../../assets/js/wallet/ofid-wallet.js';

/** One JSON call to the order server: its error text on failure, { pending: true } on a 202 */
export function createCaller(base) {
    const url = (path) => base.replace(/\/$/, '') + path;
    return async function call(path, options = {}) {
        let res;
        try {
            res = await fetch(url(path), { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } });
        } catch {
            throw Object.assign(new Error('Could not reach the shop server. Please check your connection and try again.'), { status: 0 });
        }
        let body = {};
        try { body = await res.json(); } catch { /* empty body */ }
        if (res.status === 202) return { ...body, pending: true };
        if (!res.ok || body.success === false) {
            throw Object.assign(new Error(body.error || 'Something went wrong. Please try again.'), { status: res.status });
        }
        return body;
    };
}

export function createApi(base, store = null) {
    const call = createCaller(base);
    const storeId = store?.id || undefined;   // the server takes a cart with no store as Giddy's Shop's
    return {
        // { groups: [{ id, label, on, tokens: [{ sym, mint, discountPct }] }] }: the checkout token list
        tokens: () => call('/api/checkout/tokens'),
        // { SYM: { price (USD), change24h } }
        prices: () => call('/api/prices'),
        // { SYM: "1,234" } as text from the server; turned into numbers here
        async balances(address) {
            const out = await call(`/api/balances/${encodeURIComponent(address)}`);
            const raw = out.balances || out;
            const nums = {};
            for (const [k, v] of Object.entries(raw)) {
                const n = Number(String(v).replace(/,/g, ''));
                if (Number.isFinite(n)) nums[k.toUpperCase()] = n;
            }
            return nums;
        },
        // Shipping details ride along; the server must save them before checkout is switched on.
        createOrder: ({ items, payToken, buyerWallet, testCode, shipping }) =>
            call('/api/checkout/order', { method: 'POST',
                body: JSON.stringify({ items, payToken, buyerWallet, testCode, shipping, store: storeId }) }),
        confirm: ({ orderId, signature }) =>
            call('/api/checkout/confirm', { method: 'POST', body: JSON.stringify({ orderId, signature }) }),
        order: (orderId) => call(`/api/checkout/order/${encodeURIComponent(orderId)}`),
        // The totals the server will charge (tax included once it's switched on): payToken for tokens, none for a card
        quote: ({ items, payToken, region, testCode }) =>
            call('/api/checkout/quote', { method: 'POST', body: JSON.stringify({ items, payToken, region, testCode, store: storeId }) }),
        // { card: null | { provider, env, sdkUrl, applicationId, locationId } }: which card provider is on
        paymentsConfig: (app) => call(`/api/payments/config?app=${encodeURIComponent(app)}`),
        // The card form's one-time token, the cart and the delivery details; the server prices and charges
        cardPay: (body) => call('/api/payments/card/pay', { method: 'POST', body: JSON.stringify({ ...body, store: storeId }) }),
        // The phone app's card step: the cart and delivery details, kept for the browser tab that pays (pay-card.js)
        cardHandoff: (body) => call('/api/payments/card/handoff', { method: 'POST', body: JSON.stringify({ ...body, store: storeId }) }),
    };
}

export const cardAdapters = { square: () => import('./card-square.js') };

export function createWallet() {
    return {
        list: () => ofidWallet.listWallets(),
        connect: (name) => ofidWallet.connect(name),
        restore: () => ofidWallet.restore(),
        disconnect: () => ofidWallet.disconnect(),
        get address() { return ofidWallet.address; },
        get name() { return ofidWallet.walletName; },
        // The server sends an unsigned transaction as base64; the wallet signs and sends it (chain: the main network unless given)
        signAndSend: (base64, chain) => ofidWallet.signAndSendTransaction(base64, chain ? { chain } : {}),
        getLinks: () => ofidWallet.getAWalletLinks(),
        openInApp: () => ofidWallet.openInAppLinks(),
        onChange: (cb) => { ofidWallet.on('change', cb); ofidWallet.on('wallets', cb); },
    };
}
