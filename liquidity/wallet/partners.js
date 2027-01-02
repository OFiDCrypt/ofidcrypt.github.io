/* Liquidity wallet: partner offers (referral links), one list and one way to draw them.
   An offer shows the partner's offer with the referral code and a Copy button, and a button that opens the partner's own
   site in a new tab; a partner still to come (no link yet) shows Coming soon instead. Used in two places:
     - the balance card's right tile: Withdraw, for a currency with a withdraw partner (KOHO for CAD, Flipeet for NGN), opens the
       partner sheet (wallet.html #partner-sheet), laid out like the Get Solana sheet: the partner's mark, title and line
     - the Get Solana sheet (wallet/modals.js openOnOffRampModal): Wealthsimple under the buy buttons, with its name;
       and on Sell USDC, Sell for cash opens the same partner sheet as Withdraw for the chosen currency
   Words, codes and links are Tokin's own (Dec 26), and so are the logos (brands/ofidcrypt/media/partners, which the Giddy's Shop app copies: resized, and cut
   free of their backgrounds). mark 'giddy' sets a logo on the purple-pink Giddy's circle; others sit on white.
   A partner with no logo yet shows its name on a round tile. site is the partner's main site, for Learn more.
   wallet.css (Partner offers) draws them.

   Exports: PARTNERS · markHtml(p) · markClass(p) · createPartnerOffer(key) · withdrawFor(code) · showCurrencyPartner(code) · openPartnerSheet(key) · closePartnerSheet() */

// ---------- the partners ----------
export const PARTNERS = {
    koho: {
        name: 'KOHO',
        title: 'Get KOHO',
        withdraw: 'CAD', // the balance card's Withdraw, for this currency
        logo: '/brands/ofidcrypt/media/partners/koho.webp', // KOHO's lime wordmark, its white made see-through
        mark: 'giddy', // on the purple-pink Giddy's circle
        line: 'KOHO gives you Cash Back + e-Transfers + Top-Up all in one. Perfect for casual spenders.',
        // KOHO's crypto page (Dec 26) lists Solana, deposits from outside wallets and sells straight to CAD; Tokin sends USDC too
        points: ['Send your Solana or USDC to KOHO, sell it for Canadian dollars and spend it with your KOHO card.'],
        offer: 'Use code I51IWVKDSN to get a bonus!',
        code: 'I51IWVKDSN',
        url: 'https://referral.koho.ca/mzS3QXI',
        site: 'https://www.koho.ca/crypto/',
    },
    flipeet: {
        name: 'Flipeet',
        title: 'Flipeet',
        withdraw: 'NGN',
        logo: '/brands/ofidcrypt/media/partners/flipeet-badge.webp', // Tokin's Digitized Retail badge, cut round
        mark: 'giddy',
        line: 'USDC to Naira.',
        soon: true, // a placeholder until the Flipeet partnership (and its API) is in place
    },
    wealthsimple: {
        name: 'Wealthsimple',
        logo: '/brands/ofidcrypt/media/partners/wealthsimple.webp',
        line: 'Premium banking with investing built in.',
        points: ['Buy Solana with your new account, and switch your bank to Wealthsimple for promotional rates.'],
        code: 'ABIAYV',
        url: 'https://wealthsimple.com/invite/ABIAYV',
        site: 'https://www.wealthsimple.com',
    },
    // NDAX: on the Getting SOL and USDC help page only (pages/get-sol.html). No referral link yet (Madden sends it);
    // until then the page opens NDAX's own site with no Referral link label.
    ndax: {
        name: 'NDAX',
        logo: '/brands/ofidcrypt/media/partners/ndax.webp', // Madden's NDAX logo (Jan 2): its stacked-square mark, cut free of its background
        line: 'A Canadian crypto exchange.',
        site: 'https://ndax.io',
    },
};

// ---------- one offer ----------
function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The partner's mark: its logo file, or its name on a round tile until there is one (partner-mark.css draws the tile).
// markClass gives the tile's extra class: is-giddy puts the logo on the purple-pink Giddy's circle (mark 'giddy').
export const markClass = (p) => (p.mark === 'giddy' ? 'is-giddy' : '');
export function markHtml(p) {
    return p.logo ? `<img src="${esc(p.logo)}" alt="" width="72" height="72">` : `<span>${esc(p.name)}</span>`;
}

/**
 * The offer for one partner: offer, code with Copy, and the link out (or Coming soon).
 * withName: lead with the partner's name and line (the Get Solana sheet); the partner sheet shows those itself.
 */
export function createPartnerOffer(key, { withName = true } = {}) {
    const p = PARTNERS[key];
    if (!p) return null;
    const el = document.createElement('div');
    el.className = 'partner';
    el.innerHTML = [
        withName ? `<div class="partner-top"><span class="partner-mark small ${markClass(p)}">${markHtml(p)}</span><b>${esc(p.name)}</b><span>${esc(p.line)}</span></div>` : '',
        ...(p.points || []).map((line) => `<p class="partner-point">${esc(line)}</p>`),
        p.offer ? `<p class="partner-offer">${esc(p.offer)}</p>` : '',
        p.code ? `<div class="partner-code"><code>${esc(p.code)}</code><button type="button" class="btn btn-sm">Copy code</button></div>` : '',
        p.url ? `<a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open ${esc(p.name)}</a>`
              : `<button type="button" class="btn btn-primary" disabled>Coming soon</button>`,
        p.site ? `<a class="textlink partner-more" href="${esc(p.site)}" target="_blank" rel="noopener">Learn more about ${esc(p.name)}</a>` : '',
    ].join('');
    const copy = el.querySelector('.partner-code button');
    copy?.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(p.code);
            copy.textContent = 'Copied';
        } catch {
            // Copying not allowed here: select the code so it can be copied by hand
            getSelection()?.selectAllChildren(el.querySelector('code'));
            copy.textContent = 'Hold to copy';
        }
        setTimeout(() => { copy.textContent = 'Copy code'; }, 1800);
    });
    return el;
}

// ---------- the balance card's Withdraw ----------
/** The withdraw partner's key for a currency (koho for CAD, flipeet for NGN), or undefined where there is none. */
export const withdrawFor = (code) => Object.keys(PARTNERS).find((k) => PARTNERS[k].withdraw === code);

/**
 * The balance card's right tile: Withdraw for a currency with a withdraw partner (CAD, NGN), otherwise the bouncing
 * ball, which plays only while it shows.
 */
export function showCurrencyPartner(code) {
    const btn = document.getElementById('currencyPartnerBtn');
    const ball = document.getElementById('currencyBall');
    if (!btn) return;
    const key = withdrawFor(code);
    btn.hidden = !key;
    if (key) btn.onclick = () => openPartnerSheet(key);
    if (!ball) return;
    ball.hidden = Boolean(key);
    if (key) ball.pause();
    else ball.play().catch(() => { /* the phone won't play it now (battery saver): its first frame stays */ });
}

// ---------- the partner sheet ----------
export function openPartnerSheet(key) {
    const sheet = document.getElementById('partner-sheet');
    const box = document.getElementById('partnerOffer');
    const offer = createPartnerOffer(key, { withName: false });
    if (!sheet || !box || !offer) return;
    const p = PARTNERS[key];
    const mark = document.getElementById('partnerMark');
    mark.innerHTML = markHtml(p);
    mark.className = `coin partner-mark ${markClass(p)}`;
    document.getElementById('partnerH').textContent = p.title || p.name;
    document.getElementById('partnerLine').textContent = p.line;
    box.replaceChildren(offer);
    sheet.classList.remove('hidden');
    sheet.style.display = 'flex';
}

export function closePartnerSheet() {
    const sheet = document.getElementById('partner-sheet');
    if (!sheet) return;
    sheet.style.display = 'none';
    sheet.classList.add('hidden');
}
