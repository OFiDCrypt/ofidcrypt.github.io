// Liquidity store: demo stand-ins for previews. Same exports as checkout-live.js.
// Nothing leaves the page: no server, no wallet, no payment. Used only when the store's
// checkout.mode is "demo", and the page says so.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLE_PRICES = { SOL: 182.4, USDC: 1, EXPB: 0.0142, GIDDY: 0.73, ONE: 0.0031, KIN: 0.000021, DOBBY: 0.0008, DUNO: 0.0042, MYLO: 0.0015, CPT: 0.012, SINU: 0.0006 };
const SAMPLE_BALANCES = { SOL: 0.84, USDC: 12.5, EXPB: 4200, GIDDY: 60, ONE: 25000, KIN: 0, DOBBY: 0, DUNO: 0, MYLO: 0, CPT: 0, SINU: 0 };

export function createApi(_base, store) {
    const orders = new Map();
    const cadUsd = store.checkout.cadUsd || 0.73;
    return {
        // One group of the store's own tokens: the demo doesn't ask the server
        async tokens() {
            await wait(150);
            return { groups: [{ id: 'demo', label: 'Pay with', on: true, tokens: store.checkout.tokens.map((t) => ({ sym: t.sym, discountPct: t.discountPct || 0 })) }] };
        },
        async prices() {
            await wait(250);
            return Object.fromEntries(Object.entries(SAMPLE_PRICES).map(([k, price]) => [k, { price, change24h: null }]));
        },
        async balances() { await wait(250); return { ...SAMPLE_BALANCES }; },
        async createOrder({ items, payToken }) {
            await wait(700);
            const byId = new Map(store.products.map((p) => [p.id, p]));
            const lines = items.map(({ id, quantity }) => ({ id, quantity, title: byId.get(id).title, cad: byId.get(id).price }));
            const subtotalCad = lines.reduce((n, l) => n + l.cad * l.quantity, 0);
            const tok = store.checkout.tokens.find((t) => t.sym === payToken);
            const discountPct = tok?.discountPct || 0;
            const totalCad = Math.round(subtotalCad * (1 - discountPct / 100) * 100) / 100;
            const totalUsd = Math.round(totalCad * cadUsd * 100) / 100;
            const ui = payToken === 'GIDDY' ? totalCad : (totalUsd / SAMPLE_PRICES[payToken]) * (payToken === 'USDC' ? 1 : 1.01);
            const orderId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
            const order = { orderId, expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(), lines, subtotalCad, discountPct, totalCad, totalUsd, payToken,
                payRaw: String(Math.ceil(ui * 10 ** (tok?.decimals ?? 6))), payUi: ['GIDDY', 'USDC'].includes(payToken) ? ui : null, transaction: 'demo', status: 'awaiting_payment' };
            orders.set(orderId, order);
            return { success: true, ...order };
        },
        async confirm({ orderId }) {
            await wait(1200);
            const o = orders.get(orderId);
            if (!o) throw Object.assign(new Error('Order not found.'), { status: 404 });
            o.status = 'paid';
            return { success: true, status: 'paid', orderId };
        },
        async order(orderId) { await wait(200); return { success: true, ...(orders.get(orderId) || { status: 'unknown' }) }; },
        async paymentsConfig() { await wait(150); return { success: true, card: { provider: 'demo', env: 'demo' } }; },
        async cardPay({ items }) {
            await wait(1200);
            const byId = new Map(store.products.map((p) => [p.id, p]));
            const lines = items.map(({ id, quantity }) => ({ id, quantity, title: byId.get(id).title, cad: byId.get(id).price }));
            const totalCad = Math.round(lines.reduce((n, l) => n + l.cad * l.quantity, 0) * 100) / 100;
            const orderId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
            return { success: true, status: 'paid', orderId, lines, subtotalCad: totalCad, totalCad, currency: 'CAD', card: { brand: 'VISA', last4: '1111' }, receiptUrl: null };
        },
    };
}

export const cardAdapters = { demo: () => import('./card-demo.js') };

export function createWallet() {
    let address = null;
    const listeners = new Set();
    const tell = () => listeners.forEach((cb) => cb());
    return {
        list: () => [{ name: 'Demo wallet', icon: '' }],
        async connect() { await wait(500); address = 'DemoWa11et1111111111111111111111111111111111'; tell(); return address; },
        async restore() { return null; },
        async disconnect() { address = null; tell(); },
        get address() { return address; },
        get name() { return address ? 'Demo wallet' : null; },
        async signAndSend() { await wait(1400); return 'demo' + Math.random().toString(36).slice(2).padEnd(80, 'x'); },
        getLinks: () => [{ name: 'Kinnected', note: 'Android, on Google Play', url: '#' }, { name: 'Solflare', note: 'iPhone, Android and desktop', url: '#' }],
        openInApp: () => [],
        onChange: (cb) => listeners.add(cb),
    };
}
