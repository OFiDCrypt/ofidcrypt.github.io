// Liquidity store: the Square card form (Web Payments SDK), the adapter behind pay-card.js.
// Square draws the card fields in its own frames and gives back a one-time token; Square also asks the
// buyer's bank to verify the payment (3-D Secure) when the bank wants it. The SDK is loaded from Square
// only when the card form opens, and only from Square's two own addresses.
// Apple Pay and Google Pay (Square's own buttons) show above the card fields when the server lists them in config.wallets
// (SQUARE_WALLETS on the swap server); a button the phone or browser can't use is simply left out.
// Same exports in every card adapter: mount(el, config, { total, currency, onWallet }), tokenize({ total, currency, shipping, wallet }), unmount().

const SDK_URLS = ['https://sandbox.web.squarecdn.com/v1/square.js', 'https://web.squarecdn.com/v1/square.js'];
let sdk = null;       // one script load per page
let payments = null;  // one Square payments object per application and location
let paymentsKey = '';
let card = null;
let wallets = {};     // the wallet buttons drawn now: { googlePay, applePay }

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

/** Apple Pay and Google Pay buttons for this total, each of which pays on a tap (onWallet); none the device can't use */
async function mountWallets(box, config, { total, currency, onWallet }) {
    const list = (config.wallets || []).filter((w) => ['googlePay', 'applePay'].includes(w));
    if (!list.length || !onWallet) return;
    const request = payments.paymentRequest({ countryCode: 'CA', currencyCode: currency, total: { amount: Number(total).toFixed(2), label: 'Total' } });
    for (const name of list) {
        try {
            const holder = document.createElement('div');
            holder.className = `cardwallet cardwallet-${name}`;
            box.appendChild(holder);
            if (name === 'googlePay') {
                const gp = await payments.googlePay(request);
                await gp.attach(holder, { buttonColor: 'black', buttonSizeMode: 'fill', buttonType: 'long' });
                wallets.googlePay = gp;
            } else {
                wallets.applePay = await payments.applePay(request);   // throws where Apple Pay isn't available or the domain isn't checked
                holder.innerHTML = '<button type="button" class="apple-pay" aria-label="Pay with Apple Pay"></button>';
            }
            holder.addEventListener('click', () => onWallet(name));
        } catch { box.lastChild?.remove(); }
    }
}

export async function mount(el, config, extras = {}) {
    const Square = await loadSdk(config.sdkUrl);
    const key = `${config.applicationId}|${config.locationId}`;
    if (!payments || paymentsKey !== key) { payments = Square.payments(config.applicationId, config.locationId); paymentsKey = key; }
    await unmount();
    el.innerHTML = '<div class="cardwallets"></div><div class="cardfields"></div>';
    await mountWallets(el.firstChild, config, extras);
    card = await payments.card({ style: brandStyle() });
    await card.attach(el.lastChild);
}

export async function tokenize({ total, currency, shipping, wallet }) {
    if (wallet) {
        // Apple Pay or Google Pay: the phone's own sheet asks the buyer, then gives the same kind of one-time token
        if (!wallets[wallet]) throw new Error('That way of paying is not available here.');
        const r = await wallets[wallet].tokenize();
        if (r.status === 'OK') return { token: r.token };
        throw Object.assign(new Error(r.errors?.[0]?.message || 'The payment was not finished.'), { cancelled: r.status === 'Cancel' });
    }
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
    const old = [card, ...Object.values(wallets)];
    card = null;
    wallets = {};
    for (const x of old) { try { await x?.destroy(); } catch { /* already gone */ } }
}
