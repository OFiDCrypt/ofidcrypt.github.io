/* Liquidity wallet: the balance card's total (wallet.html #totalAmount), drawn in one place.
   The row's data-state says what it shows:
     empty    no wallet connected: the chosen currency's flag, waving, then its code (CAD), with no dash
     loading  a wallet is connected and its balance is on its way: a small spinner, then the code
     value    the balance, then the code
     note     a short line in place of the total (a balance that failed to load)
   A change of state slides the old content out to the left and the new in from the right, inside a row whose
   height never changes, so the card never jumps. A new value in the same state (a price refresh) changes in place.
   Under the total, two columns split it: Giddy money on the left (Bouncing: eXPB, the Bouncy Ball; Cash: GIDDY) and
   Other money on the right (SOL, USDC). wallet.js hands showSplit each one's value, already written in the currency.
   wallet.css (Balance card) draws the flag, the spinner, the note and the split.

   Exports: showTotal(kind, text) · totalState() · setTotalCurrency(code) · SPLIT_TOKENS · showSplit(values) */

// The flag shown beside each currency the card can show in (wallet.html .seg)
const FLAGS = { CAD: '🇨🇦', USD: '🇺🇸', MXN: '🇲🇽', NGN: '🇳🇬' };
const SLIDE = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
const OUT = [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-24px)', opacity: 0 }];
const IN = [{ transform: 'translateX(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }];

let target = { kind: 'empty', text: '' }; // what the row shows, or is on its way to showing
let turn = 0; // the newest change wins when calls come quickly

const parts = () => {
    const row = document.getElementById('totalAmount');
    return row && { row, inner: row.querySelector('.amount-in'), value: document.getElementById('totalValue') };
};

function fill({ row, value }, kind, text) {
    row.dataset.state = kind;
    value.textContent = kind === 'value' || kind === 'note' ? text : '';
}

/** What the total row shows (or is about to): 'empty', 'loading', 'value' or 'note'. */
export function totalState() {
    return target.kind;
}

/**
 * Show the total as one of the states above; text is the balance (value) or the line (note).
 * @param {'empty'|'loading'|'value'|'note'} kind
 * @param {string} [text]
 */
export async function showTotal(kind, text = '') {
    const p = parts();
    if (!p) return;
    if (kind === target.kind && text === target.text) return;
    const slide = kind !== target.kind && p.inner?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    target = { kind, text };
    const mine = ++turn;
    if (!slide) { fill(p, kind, text); return; }
    await p.inner.animate(OUT, SLIDE).finished.catch(() => {});
    if (mine !== turn) return; // a newer change took over while this one slid out
    fill(p, kind, text);
    p.inner.animate(IN, SLIDE);
}

/** Show the currency's code, and its flag for the empty state. */
export function setTotalCurrency(code) {
    const cur = document.getElementById('totalCurrency');
    const flag = document.getElementById('totalFlag');
    if (cur) cur.textContent = code;
    if (flag) flag.textContent = FLAGS[code] || '';
}

// ---------- the split under the total ----------
/** The tokens the split shows, each with its own line (wallet.html #split-<SYMBOL>). */
export const SPLIT_TOKENS = ['EXPB', 'GIDDY', 'SOL', 'USDC'];

/** Show each split line's value: values is { EXPB: '$0.00', ... }, already written in the chosen currency. */
export function showSplit(values) {
    for (const sym of SPLIT_TOKENS) {
        const el = document.getElementById(`split-${sym}`);
        if (el && values[sym] != null) el.textContent = values[sym];
    }
}
