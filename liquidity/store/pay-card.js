// Liquidity store: card payments, provider-neutral. checkout.js talks only to this file.
//   load()                 asks the order server which card provider is on (GET /api/payments/config); null = off
//   loaded / ready         the server has answered / a provider is on and its adapter loaded
//   mount(el, extras) / unmount()  draws or removes the provider's own card form inside el; extras { total, currency, onWallet }
//                          also draws Apple Pay / Google Pay buttons where the server lists them (onWallet(name) on a tap)
//   pay({ ... })           card form -> one-time token -> POST /api/payments/card/pay; answers the server's order
//
// The provider's adapter does the drawing and the token (card-square.js today, card-demo.js in previews);
// `adapters` maps a provider name to a loader, so another provider is one more adapter file and one more entry.
// Card numbers stay inside the provider's form: this file only ever sees the one-time token.
//
// In the Android app (window.GIDDYS_APP_CARD_TAB, set by the app's native/card-tab.js) the card step runs in a browser tab:
// Google Pay on the web refuses an app's own web view (Google's OR_BIBED_21, Madden Dec 27). Then mount() draws a short note,
// and pay() hands the cart to the server (api.cardHandoff), opens the tab's page (shop.giddys.ca/app-pay) and answers
// { pending, inTab, orderId }: the checkout asks the server for that order's status, never the tab.

export function createCardPay({ api, app, adapters, tab = globalThis.GIDDYS_APP_CARD_TAB || null }) {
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

    function showTabNote(el) {
        el.innerHTML = '<p class="note">Pay opens a secure page in your browser, with Google Pay and the card form. Come back here when it says paid.</p>';
    }

    return {
        load,
        get loaded() { return loaded; },
        get ready() { return Boolean(adapter); },
        get env() { return config?.env || null; },
        get inTab() { return Boolean(tab); },
        mount: (el, extras) => (tab ? showTabNote(el) : adapter.mount(el, config, extras)),
        unmount: () => (tab ? undefined : adapter?.unmount()),
        // A new idempotency key for each Pay press; the server makes one order per key, so a double tap pays once
        // wallet: 'applePay' or 'googlePay' when one of those buttons was tapped, else the card form
        async pay({ items, testCode, shipping, total, currency, wallet }) {
            if (tab) {
                const h = await api.cardHandoff({ app, items, testCode: testCode || undefined, shipping });
                tab.open(h.url);
                return { pending: true, inTab: true, orderId: h.orderId };
            }
            const { token, verificationToken } = await adapter.tokenize({ total, currency, shipping, wallet });
            return api.cardPay({
                app, sourceId: token, verificationToken, idempotencyKey: crypto.randomUUID(),
                items, testCode: testCode || undefined, shipping,
            });
        },
    };
}
