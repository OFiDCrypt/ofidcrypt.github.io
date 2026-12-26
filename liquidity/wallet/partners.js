/* Liquidity wallet: partner offers (referral links), one list and one way to draw them.
   An offer shows the partner's offer with the referral code and a Copy button, and a button that opens the partner's own
   site in a new tab; a partner still to come (no link yet) shows Coming soon instead. Used in two places:
     - the balance card's right tile: Withdraw, for a currency with a withdraw partner (KOHO for CAD, Flipeet for NGN), opens the
       partner sheet (wallet.html #partner-sheet), laid out like the Get Solana sheet: the partner's mark, title and line
     - the Get Solana sheet (wallet/modals.js openOnOffRampModal): Wealthsimple under the buy buttons, with its name
   Words, codes and links are Madden's own (Dec 26). A partner's official logo goes in logo once there is a file for it;
   until then its mark is its name on a round tile.
   wallet.css (Partner offers) draws them.

   Exports: createPartnerOffer(key) · showCurrencyPartner(code) · openPartnerSheet(key) · closePartnerSheet() */

// ---------- the partners ----------
export const PARTNERS = {
    koho: {
        name: 'KOHO',
        title: 'Get KOHO',
        withdraw: 'CAD', // the balance card's Withdraw, for this currency
        line: 'KOHO gives you Cash Back + e-Transfers + Top-Up all in one. Perfect for casual spenders.',
        offer: 'Use code I51IWVKDSN to get a bonus!',
        code: 'I51IWVKDSN',
        url: 'https://referral.koho.ca/mzS3QXI',
    },
    flipeet: {
        name: 'Flipeet',
        title: 'Flipeet',
        withdraw: 'NGN',
        line: 'USDC to Naira.',
        soon: true, // a placeholder until the Flipeet partnership (and its API) is in place
    },
    wealthsimple: {
        name: 'Wealthsimple',
        line: 'Premium banking with investing built in.',
        offer: 'Link your bank. Fund and get $25 with code ABIAYV.',
        code: 'ABIAYV',
        url: 'https://wealthsimple.com/invite/ABIAYV',
    },
};

// ---------- one offer ----------
function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
        withName ? `<div class="partner-top"><b>${esc(p.name)}</b><span>${esc(p.line)}</span></div>` : '',
        p.offer ? `<p class="partner-offer">${esc(p.offer)}</p>` : '',
        p.code ? `<div class="partner-code"><code>${esc(p.code)}</code><button type="button" class="btn btn-sm">Copy code</button></div>` : '',
        p.url ? `<a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open ${esc(p.name)}</a>`
              : `<button type="button" class="btn btn-primary" disabled>Coming soon</button>`,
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
const withdrawFor = (code) => Object.keys(PARTNERS).find((k) => PARTNERS[k].withdraw === code);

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

// The partner's mark: its logo file, or its name on a round tile until there is one
function markHtml(p) {
    return p.logo ? `<img src="${esc(p.logo)}" alt="" width="72" height="72">` : `<span>${esc(p.name)}</span>`;
}

// ---------- the partner sheet ----------
export function openPartnerSheet(key) {
    const sheet = document.getElementById('partner-sheet');
    const box = document.getElementById('partnerOffer');
    const offer = createPartnerOffer(key, { withName: false });
    if (!sheet || !box || !offer) return;
    const p = PARTNERS[key];
    document.getElementById('partnerMark').innerHTML = markHtml(p);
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
