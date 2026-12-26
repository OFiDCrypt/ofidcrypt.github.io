/* Liquidity wallet: partner offers (referral links), one list and one way to draw them.
   An offer shows the partner's name and line, its offer with the referral code and a Copy button, and a button that
   opens the partner's own site in a new tab. Used in two places:
     - the balance card: a currency's partner button (Get KOHO for CAD), which opens the partner sheet (wallet.html #partner-sheet)
     - the Get Solana sheet (wallet/modals.js openOnOffRampModal): Wealthsimple under the buy buttons
   Words, codes and links are Madden's own (Dec 26). To add a partner (Flipeet for NGN once it's approved), add it to PARTNERS.
   wallet.css (Partner offers) draws them.

   Exports: createPartnerOffer(key) · showCurrencyPartner(code) · openPartnerSheet(key) · closePartnerSheet() */

// ---------- the partners ----------
export const PARTNERS = {
    koho: {
        name: 'KOHO',
        action: 'Get KOHO', // the balance card's button
        currency: 'CAD',
        line: 'KOHO gives you Cash Back + e-Transfers + Top-Up all in one. Perfect for casual spenders.',
        offer: 'Use code I51IWVKDSN to get a bonus!',
        code: 'I51IWVKDSN',
        url: 'https://referral.koho.ca/mzS3QXI',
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

/** The offer for one partner: name, line, offer, code with Copy, and the link out. */
export function createPartnerOffer(key) {
    const p = PARTNERS[key];
    if (!p) return null;
    const el = document.createElement('div');
    el.className = 'partner';
    el.innerHTML = `
        <div class="partner-top"><b>${esc(p.name)}</b><span>${esc(p.line)}</span></div>
        <p class="partner-offer">${esc(p.offer)}</p>
        <div class="partner-code"><code>${esc(p.code)}</code><button type="button" class="btn btn-sm">Copy code</button></div>
        <a class="btn btn-primary" href="${esc(p.url)}" target="_blank" rel="noopener">Open ${esc(p.name)}</a>`;
    const copy = el.querySelector('.partner-code button');
    copy.addEventListener('click', async () => {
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

// ---------- the balance card's partner button ----------
const forCurrency = (code) => Object.keys(PARTNERS).find((k) => PARTNERS[k].currency === code);

/** Show the chosen currency's partner button on the balance card (none for a currency with no partner). */
export function showCurrencyPartner(code) {
    const btn = document.getElementById('currencyPartnerBtn');
    if (!btn) return;
    const key = forCurrency(code);
    btn.hidden = !key;
    if (!key) return;
    btn.textContent = PARTNERS[key].action;
    btn.onclick = () => openPartnerSheet(key);
}

// ---------- the partner sheet ----------
export function openPartnerSheet(key) {
    const sheet = document.getElementById('partner-sheet');
    const box = document.getElementById('partnerOffer');
    const offer = createPartnerOffer(key);
    if (!sheet || !box || !offer) return;
    document.getElementById('partnerH').textContent = PARTNERS[key].action || PARTNERS[key].name;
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
