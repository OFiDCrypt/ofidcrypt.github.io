/* Liquidity wallet: the balance card's total (wallet.html #totalAmount), drawn in one place.
   The row's data-state says what it shows:
     empty    no wallet connected: the chosen currency's flag, waving, then its code (CAD), with no dash
     loading  a wallet is connected and its balance is on its way: a small spinner, then the code
     value    the balance, then the code
     note     a short line in place of the total (a balance that failed to load)
   The currency's flag hangs from a thin pole to the right of the balance, and shows only with a balance (Madden, Dec 27):
   the balance slides in from the left, then the flag fades in and slides over to its spot. On the way out it is the exact
   reverse: the flag slides back and fades, then the balance slides out to the left. All inside a row whose height never
   changes, so the card never jumps. A new value in the same state (a price refresh) changes in place, and the pole glides if
   the balance got longer or shorter. A change of currency fades the flag across; the balance in the new currency, when it
   comes, slides out and in while the pole glides to its new place. The code (CAD) is read out, not shown.
   Under the total, two columns split it: Giddy money on the left (Bouncy: eXPB, the Bouncy Ball; Cash: GIDDY) and
   Other money on the right (SOL, USDC). wallet.js hands showSplit each one's value, already written in the currency.
   wallet.css (Balance card) draws the flag, the spinner, the note and the split.

   Exports: showTotal(kind, text) · totalState() · setTotalCurrency(code) · SPLIT_TOKENS · showSplit(values) */

// The flag shown beside each currency the card can show in (wallet.html .seg)
const FLAGS = { CAD: '🇨🇦', USD: '🇺🇸', MXN: '🇲🇽', NGN: '🇳🇬' };
const SLIDE = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
const GLIDE = { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' };   // the flag and the code moving to their new size and place
// The balance comes and goes on the left, away from the pole on its right
const OUT = [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-16px)', opacity: 0 }];
const IN = [{ transform: 'translateX(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
const FADE = { duration: 140, easing: 'ease-in' };   // the flag fading across on a change of currency
// The flag on its pole, once the balance is in: fades in and slides over from the balance's side; out is the same backwards
const POLE_IN = [{ transform: 'translateX(-18px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
const POLE_OUT = [...POLE_IN].reverse();
const POLE = { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' };

let target = { kind: 'empty', text: '' }; // what the row shows, or is on its way to showing
let turn = 0; // the newest change wins when calls come quickly
let switched = false; // the currency changed while a balance showed: its balance in the new currency slides in

const parts = () => {
    const row = document.getElementById('totalAmount');
    return row && { row, inner: row.querySelector('.amount-in'), value: document.getElementById('totalValue'),
        flag: document.getElementById('totalFlag'), code: document.getElementById('totalCurrency'), pole: row.querySelector('.amount-pole') };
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

function fill({ row, inner, value }, kind, text) {
    row.dataset.state = kind;
    value.textContent = kind === 'value' || kind === 'note' ? text : '';
    fit(row, inner);
}

// The total follows its own length: a balance with more digits gets just small enough to keep the flag, the balance and the
// code on one line inside the card, on any phone (Madden, Dec 27: "as long as the total amount adapts to character length so
// large numbers still fit"). A balance that already fits keeps the card's own size (wallet.css .amount).
const MIN_PX = 16;
function fit(row, inner) {
    if (!inner) return;
    row.style.fontSize = '';
    // A few passes, because the code (CAD) keeps its own size while the balance and the flag shrink
    for (let pass = 0; pass < 4; pass++) {
        const room = row.clientWidth, need = inner.getBoundingClientRect().width;
        if (!room || need <= room) return;
        const size = parseFloat(getComputedStyle(row).fontSize);
        if (size <= MIN_PX) return;
        row.style.fontSize = `${Math.max(MIN_PX, Math.floor(size * (room / need) * 10) / 10 - 0.5)}px`;
    }
}
if (typeof window !== 'undefined') window.addEventListener('resize', () => { const p = parts(); if (p) fit(p.row, p.inner); });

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
    const motion = !!p.value?.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const slide = motion && (kind !== target.kind || (kind === 'value' && switched));
    switched = false;
    if (!slide && motion && kind === target.kind) {   // a new value in place: the pole glides if the balance changed length
        target = { kind, text };
        ++turn;
        glideApart([p.pole], () => fill(p, kind, text));
        return;
    }
    const was = target.kind;
    const had = was !== 'empty';   // the empty row has nothing in the middle to slide out
    target = { kind, text };
    const mine = ++turn;
    if (!slide) { fill(p, kind, text); return; }
    const flagStays = was === 'value' && kind === 'value';   // a new currency's balance: the flag stays, its pole glides
    if (was === 'value' && !flagStays && p.pole) {   // the flag first: back over to the balance, fading
        await p.pole.animate(POLE_OUT, { ...POLE, fill: 'forwards' }).finished.catch(() => {});
        if (mine !== turn) return;
    }
    if (had) {
        await p.value.animate(OUT, { ...SLIDE, fill: 'forwards' }).finished.catch(() => {});
        if (mine !== turn) return; // a newer change took over while this one slid out
    }
    p.pole?.getAnimations().forEach((a) => a.cancel());
    p.value.getAnimations().forEach((a) => a.cancel());
    if (flagStays) glideApart([p.pole], () => fill(p, kind, text)); else fill(p, kind, text);
    if (kind !== 'empty') p.value.animate(IN, { ...SLIDE, delay: 80, fill: 'backwards' });
    if (kind === 'value' && !flagStays && p.pole) p.pole.animate(POLE_IN, { ...POLE, delay: 80 + SLIDE.duration, fill: 'backwards' });   // then the flag
}

/** Show the currency's code (read out) and its flag: the flag fades across on its pole. */
let fading = 0;
export async function setTotalCurrency(code) {
    const p = parts();
    if (!p?.code || !p.flag || p.code.textContent === code) return;
    if (target.kind === 'value') switched = true;   // the balance in the new currency slides in when it comes
    const swap = () => { p.code.textContent = code; p.flag.textContent = FLAGS[code] || ''; };
    if (!p.flag.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return; }
    const mine = ++fading;
    const outs = [p.flag.animate([{ opacity: 1 }, { opacity: 0 }], { ...FADE, fill: 'forwards' })];
    await Promise.all(outs.map((a) => a.finished.catch(() => {})));
    if (mine !== fading) return;   // a newer switch took over
    glideApart([p.pole], swap);
    outs.forEach((a) => a.cancel());
    p.flag.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', delay: 60, fill: 'backwards' });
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
