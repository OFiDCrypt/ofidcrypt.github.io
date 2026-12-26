// Liquidity store: card payments, provider-neutral. checkout.js talks only to this file.
//   load()                 asks the order server which card provider is on (GET /api/payments/config); null = off
//   loaded / ready         the server has answered / a provider is on and its adapter loaded
//   mount(el) / unmount()  draws or removes the provider's own card form inside el
//   pay({ ... })           card form -> one-time token -> POST /api/payments/card/pay; answers the server's order
//
// The provider's adapter does the drawing and the token (card-square.js today, card-demo.js in previews);
// `adapters` maps a provider name to a loader, so another provider is one more adapter file and one more entry.
// Card numbers stay inside the provider's form: this file only ever sees the one-time token.

export function createCardPay({ api, app, adapters }) {
    let config = null;
    let adapter = null;
    let loading = null;
    let loaded = false;

    async function load() {
        loading ||= (async () => {
            try {
                config = (await api.paymentsConfig(app))?.card || null;
                adapter = config && adapters[config.provider] ? await adapters[config.provider]() : null;
            } catch {
                config = null; adapter = null;
            }
            loaded = true;
            return Boolean(adapter);
        })();
        return loading;
    }

    return {
        load,
        get loaded() { return loaded; },
        get ready() { return Boolean(adapter); },
        get env() { return config?.env || null; },
        mount: (el) => adapter.mount(el, config),
        unmount: () => adapter?.unmount(),
        // A new idempotency key for each Pay press; the server makes one order per key, so a double tap pays once
        async pay({ items, testCode, shipping, total, currency }) {
            const { token, verificationToken } = await adapter.tokenize({ total, currency, shipping });
            return api.cardPay({
                app, sourceId: token, verificationToken, idempotencyKey: crypto.randomUUID(),
                items, testCode: testCode || undefined, shipping,
            });
        },
    };
}
