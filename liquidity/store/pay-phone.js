// Liquidity store: "Pay with phone" on a computer's checkout (Madden, Jan 2 2027: beside the usual Pay button, desktop only,
// every store shares it). It opens team 2's pay-by-phone sheet (liquidity/pay-by-phone/pay-by-phone.js): a QR code that a
// phone scans to pay this cart with Giddy Key, Kinnected, the phone's camera or a card. The order server makes and checks the
// payment; this file only says which cart, which store and which checkout (live or the Demo checkout) it is.
//
//   const phone = createPhonePay({ store, server, demo, catalog });
//   phone.shown()                              true on a computer with a real order server (not the no-server demo)
//   phone.open({ cart, payToken, card, onPaid }) cart: { items, shipping, testCode? }; card: true when the card tile is on
//
// A plug-in: remove this file and checkout.js's lines that name `phone` to take the button away.

const SHEET = '/liquidity/pay-by-phone/pay-by-phone.js';
const STYLE = '/liquidity/pay-by-phone/pay-by-phone.css';
// A computer: a mouse or trackpad and a wide window (phones and tablets pay in their own wallet instead)
const COMPUTER = '(pointer: fine) and (min-width: 900px)';

/** The sheet's styles, added to the page the first time the sheet opens */
function addStyle() {
    if (document.querySelector(`link[href^="${STYLE}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = STYLE;
    document.head.append(link);
}

/**
 * store    the store file (its id is the Commerce store the server prices: 'giddys' for Giddy's Shop)
 * server   the order server's address (the store file's checkout.api)
 * demo     true for the store's Demo checkout or the test shop: testers' wallets, test tokens and test cards only
 * catalog  the test shop's product list for a Demo checkout ('shop': the store's own products)
 */
export function createPhonePay({ store, server, demo = false, catalog }) {
    const computer = () => Boolean(window.matchMedia?.(COMPUTER).matches);
    return {
        shown: () => Boolean(server) && computer(),
        async open({ cart, payToken, card = false, onPaid }) {
            addStyle();
            const { openPayByPhone } = await import(SHEET);
            return openPayByPhone({
                server,
                mode: demo ? 'demo' : 'live',
                methods: card ? ['tokens', 'card'] : ['tokens'],
                cart: { ...cart, store: store.id, ...(catalog ? { catalog } : {}) },
                payToken,
                onPaid,
            });
        },
    };
}
