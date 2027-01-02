// ================================================================
// liquidity/pay-by-phone/pay-by-phone.js
// Pay by phone, the computer's side: a sheet with a QR code that a phone scans to pay this cart, for Giddy's Shop and
// Commerce stores alike (Madden, Jan 2 2027: the Commerce page's Kinnected checkout video, a desktop Pay button with "a QR that
// pops up for GIDDY KEY or KINNECTED to scan to checkout from mobile").
//
//   import { openPayByPhone } from '/liquidity/pay-by-phone/pay-by-phone.js';
//   const sheet = openPayByPhone({
//       server,        the order server (window.GIDDYS_SERVERS.swap)
//       mode,          'live' or 'demo' (the store's Demo checkout: testers' wallets, devnet and Square's sandbox only)
//       methods,       the ways offered, first one showing: ['tokens', 'card'] (the server says which are open)
//       cart,          { items, shipping, testCode?, catalog? }  the same cart the store's own checkout sends
//       payToken,      optional: the token the store's checkout has picked (a Solana Pay wallet that can't choose pays in it)
//       onPaid,        ({ orderId, method, network, payToken }) once the server says the order is paid
//       onClose,       () when the sheet closes without a payment
//   });
//   sheet.close()
//
// The server makes one short-lived, single-use payment request per code (giddy-key-swaps payByPhone/):
//   tokens   the code is a link: the phone's camera opens our wallet page (wallet.giddys.ca/pay) to pay with Giddy Key; a wallet
//            app that reads Solana Pay codes (Kinnected, Solflare) pays it straight from its own scanner
//   card     the code opens the card page on the phone (the card provider that's switched on: Square today)
// The sheet only shows what the server says. The order is paid when the server says so, never because of anything here.
// Needs /liquidity/vendor/cabin-link/qr.js (the shared QR maker, loaded here when the sheet first opens) and pay-by-phone.css.
// To take it out: delete this folder and the store's one call to openPayByPhone.
// ================================================================

// ====================== SETTINGS ======================
const POLL_MS = 2000;
const QR_SRC = '/liquidity/vendor/cabin-link/qr.js';
export const METHOD_LABELS = Object.freeze({ tokens: 'Tokens', card: 'Card' });

// ====================== WORDS (pure, tested) ======================
/** What the sheet says for a request's state */
export function stateText(state, method) {
    switch (state) {
        case 'waiting': return method === 'card' ? 'Scan with your phone\u2019s camera to pay by card.' : 'Scan with Giddy Key, Kinnected or your phone\u2019s camera.';
        case 'opened': return method === 'card' ? 'Your phone has the order. Pay there to finish.' : 'Your phone has the order.';
        case 'signing': return 'Approve the payment on your phone.';
        case 'paid': return 'Paid. Thank you!';
        case 'expired': return 'This code ran out.';
        case 'cancelled': return 'This code was closed.';
        case 'failed': return 'The payment did not go through.';
        default: return '';
    }
}

/** m:ss left until expiresAt */
export function timeLeft(expiresAt, now = Date.now()) {
    const s = Math.max(0, Math.round((Date.parse(expiresAt) - now) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const money = (n, cur = 'CAD') => new Intl.NumberFormat('en-CA', { style: 'currency', currency: cur }).format(Number(n) || 0);

// ====================== SERVER ======================
/** The server's answer, or an Error with its shopper-safe words (and .code) */
export async function call(server, path, { method = 'GET', body, fetchImpl = fetch } = {}) {
    const res = await fetchImpl(server + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    let out = {};
    try { out = await res.json(); } catch { /* empty */ }
    if (!res.ok || out.success === false) throw Object.assign(new Error(out.error || 'Pay by phone is unavailable right now. Please try again.'), { code: out.code || null });
    return out;
}

// ====================== QR ======================
let qrLoading = null;
function loadQr() {
    if (window.kcQR) return Promise.resolve(window.kcQR);
    if (!qrLoading) qrLoading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = QR_SRC;
        s.onload = () => (window.kcQR ? resolve(window.kcQR) : reject(new Error('QR maker missing')));
        s.onerror = () => { qrLoading = null; reject(new Error('QR maker missing')); };
        document.head.append(s);
    });
    return qrLoading;
}

// ====================== THE SHEET ======================
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function openPayByPhone({ server, mode = 'live', methods = ['tokens'], cart, payToken = null, onPaid = () => {}, onClose = () => {}, fetchImpl = fetch }) {
    const root = el('div', 'pbp');
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Pay with your phone');
    const panel = el('div', 'pbp-panel');
    const close = el('button', 'pbp-x', '\u00d7');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    const title = el('h2', 'pbp-title', 'Pay with your phone');
    const tabs = el('div', 'pbp-tabs');
    const code = el('div', 'pbp-code');
    const total = el('p', 'pbp-total');
    const status = el('p', 'pbp-status');
    status.setAttribute('aria-live', 'polite');
    const clock = el('p', 'pbp-clock');
    const other = el('button', 'pbp-other', 'Using another Solana wallet? Show a Solana Pay code');
    other.type = 'button';
    const again = el('button', 'btn btn-primary pbp-again', 'Make a new code');
    again.type = 'button';
    const demo = el('p', 'pbp-demo', 'Demo checkout: testers\u2019 wallets only, with test tokens and test cards. No real money moves.');
    const privacy = el('p', 'pbp-note', 'The code holds a one-time payment link for this order only, and it runs out in 10 minutes.');
    panel.append(close, title, tabs, code, total, status, clock, other, again, ...(mode === 'demo' ? [demo] : []), privacy);
    root.append(panel);
    document.body.append(root);

    let req = null, method = methods[0], timer = null, ticking = null, solanaPay = false, done = false;

    const stop = () => { clearTimeout(timer); clearInterval(ticking); timer = null; ticking = null; };
    const drawCode = async (text) => {
        code.replaceChildren();
        try {
            const qr = await loadQr();
            code.innerHTML = qr(text, { ecl: 'M', quiet: 4 }).svg;   // our own markup from our own QR maker
        } catch { code.append(el('p', 'pbp-status', 'The code could not be drawn. Please reload the page.')); }
    };
    const show = (r) => {
        status.textContent = r.error && r.state !== 'paid' ? `${stateText(r.state, method)} ${r.error}` : stateText(r.state, method);
        root.dataset.state = r.state;
        again.hidden = !['expired', 'cancelled', 'failed'].includes(r.state);
        other.hidden = method !== 'tokens' || !req?.solanaPayLink || r.state !== 'waiting';
        if (['expired', 'cancelled', 'failed', 'paid'].includes(r.state)) { stop(); clock.textContent = ''; code.classList.add('pbp-dim'); }
    };

    async function poll() {
        if (!req || done) return;
        try {
            const r = await call(server, `/api/pay-by-phone/${req.key}`, { fetchImpl });
            show(r);
            if (r.state === 'paid') {
                done = true;
                setTimeout(() => { root.remove(); onPaid({ orderId: r.orderId, method: r.method, network: r.network, payToken: r.payToken }); }, 900);
                return;
            }
            if (['expired', 'cancelled', 'failed'].includes(r.state)) return;
        } catch (err) {
            if (err.code === 'gone') return show({ state: 'expired' });
        }
        timer = setTimeout(poll, POLL_MS);
    }

    async function start() {
        stop();
        done = false;
        solanaPay = false;
        other.textContent = 'Using another Solana wallet? Show a Solana Pay code';
        code.classList.remove('pbp-dim');
        code.replaceChildren(el('p', 'pbp-status', 'Making your code\u2026'));
        status.textContent = '';
        again.hidden = true;
        other.hidden = true;
        try {
            req = await call(server, '/api/pay-by-phone', { method: 'POST', fetchImpl, body: { method, mode, payToken, ...cart } });
        } catch (err) {
            req = null;
            code.replaceChildren();
            status.textContent = err.message;
            again.hidden = false;
            return;
        }
        total.textContent = `Total ${money(req.summary?.totalCad, req.summary?.currency)}${method === 'tokens' ? ', paid in the token you pick on your phone' : ''}`;
        await drawCode(req.link);
        show({ state: 'waiting' });
        const tick = () => { clock.textContent = `Code runs out in ${timeLeft(req.expiresAt)}`; };
        tick();
        ticking = setInterval(tick, 1000);
        timer = setTimeout(poll, POLL_MS);
    }

    // One tab per method, when there's more than one
    if (methods.length > 1) {
        methods.forEach((m) => {
            const b = el('button', 'pbp-tab', METHOD_LABELS[m] || m);
            b.type = 'button';
            b.setAttribute('aria-pressed', String(m === method));
            b.addEventListener('click', () => {
                if (m === method || done) return;
                if (req) call(server, `/api/pay-by-phone/${req.key}/cancel`, { method: 'POST', fetchImpl }).catch(() => {});
                method = m;
                tabs.querySelectorAll('.pbp-tab').forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
                start();
            });
            tabs.append(b);
        });
    }

    other.addEventListener('click', () => {
        solanaPay = !solanaPay;
        drawCode(solanaPay ? req.solanaPayLink : req.link);
        other.textContent = solanaPay ? 'Back to the Giddy Key code' : 'Using another Solana wallet? Show a Solana Pay code';
    });
    again.addEventListener('click', start);

    function shut() {
        stop();
        if (req && !done) call(server, `/api/pay-by-phone/${req.key}/cancel`, { method: 'POST', fetchImpl }).catch(() => {});
        root.remove();
        document.removeEventListener('keydown', onKey);
        if (!done) onClose();
    }
    const onKey = (e) => { if (e.key === 'Escape') shut(); };
    close.addEventListener('click', shut);
    root.addEventListener('click', (e) => { if (e.target === root) shut(); });
    document.addEventListener('keydown', onKey);

    start();
    close.focus();
    return { close: shut };
}

// ================================================================
// End of liquidity/pay-by-phone/pay-by-phone.js
// ================================================================
