// Liquidity store: the test shop's connections for checkout (checkout.mode "test", the Giddy's Shop app's test mode).
// No real money moves: token payments go over Solana's devnet and cards to Square's sandbox (the server's test shop,
// giddy-key-swaps testShop/, refuses anything else). Same exports as checkout-live.js, which it builds on.
//   api     the test shop's routes on the order server, plus the shared order status and card routes
//   wallet  the site's wallet module, sending on devnet
//   loadShop(base)  the test shop's switch and its products, which the owner edits at admin.giddys.ca/test-shop
// createApi(base, store, { catalog }): catalog 'shop' has the server price the store's own products (the store's Demo checkout,
// any Commerce store: the store file's id names it); without it, the test shop's own test products.

import { createCaller, createWallet as createLiveWallet, cardAdapters } from './checkout-live.js?v=2027-01-02s3';
import { NETWORKS } from '../wallet/network.js';   // devnet's chain name

export { cardAdapters };

/** The wallet this phone or browser last connected (the wallet module's saved wallet), or '' */
export function savedWallet() {
    try { return JSON.parse(localStorage.getItem('ofid_wallet') || 'null')?.address || localStorage.getItem('wallet_address') || ''; } catch { return ''; }
}

/** { on, products: [{ id, title, kind, price, desc, image }], tokens: [{ sym, label, mint }] } from the server. Test list only
 *  (Madden, Dec 27): on is true only for a wallet on the owner's test list, so the saved wallet goes with the ask. */
export const loadShop = (base, wallet = savedWallet()) => createCaller(base)(`/api/test-shop${wallet ? `?wallet=${encodeURIComponent(wallet)}` : ''}`);

export function createApi(base, store, { catalog } = {}) {
    const call = createCaller(base);
    // The store goes with the test shop's own products too, where the server leaves it out
    const shop = catalog ? { catalog, store: store?.id || undefined } : {};
    const post = (path, body) => call(path, { method: 'POST', body: JSON.stringify({ ...body, ...shop }) });
    return {
        // The test shop takes devnet SOL and USDC, in one group
        async tokens() {
            const shop = await loadShop(base);
            return { groups: [{ id: 'devnet', label: 'Solana devnet (test tokens)', on: true, tokens: shop.tokens.map((t) => ({ sym: t.sym, mint: t.mint })) }] };
        },
        // The main network's prices, so the test estimates look like the real ones
        prices: () => call('/api/prices'),
        // The wallet's devnet test tokens, as numbers (the server reads them on devnet only)
        balances: async (wallet) => {
            const r = await call(`/api/test-shop/balances/${encodeURIComponent(wallet)}`);
            return Object.fromEntries(Object.entries(r.balances || {}).map(([sym, text]) => [sym, Number(text)]));
        },
        createOrder: ({ items, payToken, buyerWallet, shipping }) => post('/api/test-shop/token/order', { items, payToken, buyerWallet, shipping }),
        confirm: ({ orderId, signature }) => post('/api/test-shop/token/confirm', { orderId, signature }),
        order: (orderId) => call(`/api/checkout/order/${encodeURIComponent(orderId)}`),
        quote: ({ items, payToken, region }) => post('/api/test-shop/quote', { items, payToken, region }),
        paymentsConfig: (app) => call(`/api/payments/config?app=${encodeURIComponent(app)}`),
        cardPay: (body) => post('/api/payments/card/pay', body),
        cardHandoff: (body) => post('/api/payments/card/handoff', body),
    };
}

export function createWallet() {
    const wallet = createLiveWallet();
    const send = wallet.signAndSend;
    // Every payment from the test shop is sent on devnet, never the main network
    wallet.signAndSend = (base64) => send(base64, NETWORKS.devnet.chain);
    return wallet;
}
