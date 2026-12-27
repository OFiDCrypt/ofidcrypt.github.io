/* Liquidity wallet: the balance card's total (wallet.html #totalAmount), drawn in one place.
   The row's data-state says what it shows:
     empty    no wallet connected: the chosen currency's flag, waving, then its code (CAD), with no dash
     loading  a wallet is connected and its balance is on its way: a small spinner, then the code
     value    the balance, then the code
     note     a short line in place of the total (a balance that failed to load)
   The flag always sits on the left and the code on the right: big and side by side with no wallet, smaller and apart once
   a wallet connects. A change of state slides the old middle (spinner, balance, note) out to the left while the flag and
   the code glide to their new size and place, then slides the new middle in from the right, inside a row whose height
   never changes, so the card never jumps. A new value in the same state (a price refresh) changes in place.
   Under the total, two columns split it: Giddy money on the left (Bouncing: eXPB, the Bouncy Ball; Cash: GIDDY) and
   Other money on the right (SOL, USDC). wallet.js hands showSplit each one's value, already written in the currency.
   wallet.css (Balance card) draws the flag, the spinner, the note and the split.

   Exports: showTotal(kind, text) · totalState() · setTotalCurrency(code) · SPLIT_TOKENS · showSplit(values) */

// The flag shown beside each currency the card can show in (wallet.html .seg)
const FLAGS = { CAD: '🇨🇦', USD: '🇺🇸', MXN: '🇲🇽', NGN: '🇳🇬' };
const SLIDE = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
const GLIDE = { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' };   // the flag and the code moving to their new size and place
const OUT = [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-16px)', opacity: 0 }];
const IN = [{ transform: 'translateX(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }];

let target = { kind: 'empty', text: '' }; // what the row shows, or is on its way to showing
let turn = 0; // the newest change wins when calls come quickly

const parts = () => {
    const row = document.getElementById('totalAmount');
    return row && { row, inner: row.querySelector('.amount-in'), value: document.getElementById('totalValue'),
        flag: document.getElementById('totalFlag'), code: document.getElementById('totalCurrency') };
};

// Runs change(), then moves each element from where (and how big) it was to where it now is: they glide, with no jump.
// (The "FLIP" pattern: first, last, invert, play.)
function glideApart(els, change) {
    const first = els.map((el) => el?.getBoundingClientRect());
    change();
    els.forEach((el, i) => {
        if (!el || !first[i]?.height) return;
        const last = el.getBoundingClientRect();
        if (!last.height) return;
        const dx = first[i].left - last.left;
        const dy = (first[i].top + first[i].height / 2) - (last.top + last.height / 2);
        const scale = first[i].height / last.height;
        el.animate([{ transformOrigin: 'left center', transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
            { transformOrigin: 'left center', transform: 'none' }], GLIDE);
    });
}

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
    const slide = kind !== target.kind && p.value?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const had = target.kind !== 'empty';   // the empty row has nothing in the middle to slide out
    target = { kind, text };
    const mine = ++turn;
    if (!slide) { fill(p, kind, text); return; }
    if (had) {
        await p.value.animate(OUT, SLIDE).finished.catch(() => {});
        if (mine !== turn) return; // a newer change took over while this one slid out
    }
    glideApart([p.flag, p.code], () => fill(p, kind, text));
    if (kind !== 'empty') p.value.animate(IN, { ...SLIDE, delay: 80, fill: 'backwards' });
}

/** Show the currency's code and its flag. */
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
