// Liquidity store: bottom sheets. One open at a time; page scroll is locked while one is open.
// Open and close use the same timing and distance (see .bsheet in store.css).

let current = null;
const listeners = new Set();

export function initSheets(scrim) {
    scrim.addEventListener('click', closeSheet);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
    document.addEventListener('click', (e) => {
        if (e.target.closest('[data-close]')) closeSheet();
        const opener = e.target.closest('[data-open]');
        if (opener) openSheet(opener.dataset.open);
    });
    initSheets.scrim = scrim;
}

// The site's one page lock (liquidity/core.js, LiquidityPageLock), so closing a sheet can't unlock the page under another
// panel such as the menu or Ask Giddy. The class by hand only on a page without core.js.
const pageLock = (on) => (window.LiquidityPageLock ? window.LiquidityPageLock.set('shop-sheet', on) : document.body.classList.toggle('is-locked', on));

export function openSheet(id) {
    const next = document.getElementById(id);
    if (!next) return;
    if (current && current !== next) current.classList.remove('is-open');
    current = next;
    current.classList.add('is-open');
    initSheets.scrim.classList.add('is-open');
    pageLock(true);
    listeners.forEach((cb) => cb(id));
}

export function closeSheet() {
    if (!current) return;
    current.classList.remove('is-open');
    initSheets.scrim.classList.remove('is-open');
    pageLock(false);
    current = null;
    listeners.forEach((cb) => cb(null));
}

export const openSheetId = () => (current ? current.id : null);
export const onSheetChange = (cb) => listeners.add(cb);
