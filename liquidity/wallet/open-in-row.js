/* Liquidity wallet: the "Wallet apps" row on the Connect sheet, for a phone browser that has no wallet in it.
   One full-width button. Tapping it turns the same row into a side-scrolling strip of wallet apps, each of which
   reopens this page inside that app's own browser (where the app's wallet then shows as installed), with a Back
   button on the right, laid out like the Redeem address field and its Mine button. Back turns it into the one
   button again. wallet.css (Wallet apps row) draws both states and the slide between them.

   Links only: it never connects or signs. The links come from assets/js/wallet/config.js OPEN_IN_APP.

   Exports: createOpenInRow({ links, label }) -> HTMLElement */

// ---------- helpers ----------

function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// The wallet's own logo, or its first letter on a tile when it has none
function logoHtml(w) {
    return w.logo ? `<img class="oi-logo" src="${esc(w.logo)}" alt="" width="28" height="28">` : `<span class="oi-tile">${esc(w.name[0])}</span>`;
}

// ---------- the row ----------

/**
 * Builds the row. Nothing is shown when there are no links.
 * @param {{ links: { name: string, url: string, logo?: string }[], label?: string }} opts
 * @returns {HTMLElement|null}
 */
export function createOpenInRow({ links, label = 'Open in a wallet app' }) {
    if (!links?.length) return null;

    const row = document.createElement('div');
    row.className = 'open-in';
    row.dataset.open = 'false';
    row.innerHTML = `
        <button type="button" class="lean open-in-main" aria-expanded="false">
            <span>${esc(label)}</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
        </button>
        <span class="hug-row open-in-strip" aria-hidden="true">
            <span class="hug-box"><span class="open-in-list">
                ${links.map((w) => `<a class="open-in-app" href="${esc(w.url)}" tabindex="-1">${logoHtml(w)}${esc(w.name)}</a>`).join('')}
            </span></span>
            <button type="button" class="lean lean-btn open-in-back" tabindex="-1">Back</button>
        </span>`;

    const main = row.querySelector('.open-in-main');
    const strip = row.querySelector('.open-in-strip');
    const list = row.querySelector('.open-in-list');
    const back = row.querySelector('.open-in-back');

    // Open or close the strip; only the side that shows can be tabbed to
    function setOpen(open) {
        row.dataset.open = String(open);
        main.setAttribute('aria-expanded', String(open));
        main.tabIndex = open ? -1 : 0;
        strip.setAttribute('aria-hidden', String(!open));
        strip.querySelectorAll('a, button').forEach((el) => { el.tabIndex = open ? 0 : -1; });
        if (open) { list.scrollLeft = 0; list.querySelector('a')?.focus({ preventScroll: true }); }
        else main.focus({ preventScroll: true });
    }

    main.addEventListener('click', () => setOpen(true));
    back.addEventListener('click', () => setOpen(false));
    return row;
}
