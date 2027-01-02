// ================================================
// assets/js/webapp/wallet/token-rows.js
// Writes the wallet page's list rows (the ONE KIN community and the Kinnected token library) from the one token list,
// so a token is added in one place: its symbol in state.js (COMMUNITY_TOKENS or KINNECTED_TOKENS, and TOKEN_NAMES)
// and its mint, decimals and picture in swap-engine.js OFID_TOKENS. wallet.html keeps only the empty lists.
// Each row carries the ids the price and balance code fills in (value-, qty-, price-, price-currency-, change-).
// ================================================

import { COMMUNITY_TOKENS, KINNECTED_TOKENS, TOKEN_NAMES, tokenLabel } from './state.js';

// Which list gets which tokens. fade: pictures from other sites load late, so they fade in (wallet.css .trow img[data-fade]);
// the site's own coins are plain, as before.
const LISTS = [
    { id: 'community-rows', symbols: COMMUNITY_TOKENS, fade: false },
    { id: 'kinnected-rows', symbols: KINNECTED_TOKENS, fade: true },
];

const escapeAttr = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function coinHtml(sym, fade) {
    const src = escapeAttr(globalThis.OFID_TOKENS?.[sym]?.logo || '');
    return fade
        ? `<img src="${src}" alt="" width="44" height="44" loading="lazy" data-fade>`
        : `<img src="${src}" alt="">`;
}

function rowHtml(sym, fade) {
    return `<div class="trow" id="card-${sym}">${coinHtml(sym, fade)}`
        + `<div><h4>${tokenLabel(sym)}</h4><div class="sub">${escapeAttr(TOKEN_NAMES[sym] || sym)}</div></div>`
        + `<div class="val"><b id="value-${sym}">$0.00</b><span id="qty-${sym}">—</span></div>`
        + `<div class="go">`
        + `<span><span id="price-${sym}">…</span> <span id="price-currency-${sym}">CAD</span> <em class="chg" id="change-${sym}"></em></span>`
        + `<button class="btn" type="button" onclick="openSwap('${sym}', 'SOL')">Swap</button>`
        + `</div></div>`;
}

// A fading coin shows once its picture is ready, never pops in (it may already be loaded from the browser's cache)
function fadeInWhenLoaded(img) {
    const show = () => img.classList.add('is-ready');
    if (img.complete && img.naturalWidth) show();
    else img.addEventListener('load', show, { once: true });
}

// Fills each list once, before the page's other code looks for the rows (wallet.js calls this first)
export function drawTokenRows() {
    LISTS.forEach(({ id, symbols, fade }) => {
        const list = document.getElementById(id);
        if (!list) return;
        list.innerHTML = symbols.map((sym) => rowHtml(sym, fade)).join('');
        list.querySelectorAll('img[data-fade]').forEach(fadeInWhenLoaded);
    });
}
