// Liquidity store: the Square card form (Web Payments SDK), the adapter behind pay-card.js.
// Square draws the card fields in its own frames and gives back a one-time token; Square also asks the
// buyer's bank to verify the payment (3-D Secure) when the bank wants it. The SDK is loaded from Square
// only when the card form opens, and only from Square's two own addresses.
// Same exports in every card adapter: mount(el, config), tokenize({ total, currency, shipping }), unmount().

const SDK_URLS = ['https://sandbox.web.squarecdn.com/v1/square.js', 'https://web.squarecdn.com/v1/square.js'];
let sdk = null;       // one script load per page
let payments = null;  // one Square payments object per application and location
let paymentsKey = '';
let card = null;

function loadSdk(url) {
    if (!SDK_URLS.includes(url)) return Promise.reject(new Error('Card payments are not set up correctly.'));
    sdk ||= new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.onload = () => (window.Square ? resolve(window.Square) : reject(new Error('The card form did not load.')));
        s.onerror = () => { sdk = null; reject(new Error('The card form did not load. Please check your connection.')); };
        document.head.appendChild(s);
    });
    return sdk;
}

// The form's colours come from the page's brand pack, so it matches whichever theme the store uses
function brandStyle() {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    return {
        '.input-container': { borderColor: v('--line'), borderRadius: '14px' },
        '.input-container.is-focus': { borderColor: v('--brand') },
        '.input-container.is-error': { borderColor: v('--soon') },
        input: { backgroundColor: v('--surface'), color: v('--ink'), fontSize: '16px' },
        'input::placeholder': { color: v('--ink-muted') },
        '.message-text': { color: v('--ink-soft') },
        '.message-icon': { color: v('--ink-soft') },
        '.message-text.is-error': { color: v('--soon') },
        '.message-icon.is-error': { color: v('--soon') },
    };
}

export async function mount(el, config) {
    const Square = await loadSdk(config.sdkUrl);
    const key = `${config.applicationId}|${config.locationId}`;
    if (!payments || paymentsKey !== key) { payments = Square.payments(config.applicationId, config.locationId); paymentsKey = key; }
    await unmount();
    card = await payments.card({ style: brandStyle() });
    await card.attach(el);
}

export async function tokenize({ total, currency, shipping }) {
    if (!card) throw new Error('Please enter your card details.');
    const [givenName, ...rest] = String(shipping.name || '').trim().split(/\s+/);
    const result = await card.tokenize({
        amount: Number(total).toFixed(2),
        currencyCode: currency,
        intent: 'CHARGE',
        customerInitiated: true,
        sellerKeyedIn: false,
        billingContact: {
            givenName, familyName: rest.join(' '), email: shipping.email,
            addressLines: [shipping.address1, shipping.address2].filter(Boolean),
            city: shipping.city, state: shipping.region, postalCode: shipping.postal, countryCode: shipping.country,
        },
    });
    if (result.status === 'OK') return { token: result.token };
    throw new Error(result.errors?.[0]?.message || 'Please check your card details.');
}

export async function unmount() {
    const old = card;
    card = null;
    try { await old?.destroy(); } catch { /* already gone */ }
}
