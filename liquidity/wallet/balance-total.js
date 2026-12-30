/* Liquidity wallet: the balance card's total (wallet.html #totalAmount), drawn in one place.
   The row's data-state says what it shows:
     empty    no wallet connected: the currency's flag on its pole, and no price
     loading  a wallet is connected and its balance is on its way: the flag, then a small spinner
     value    the flag, the balance, then the code (CAD)
     note     the flag, then a short line in place of the total (a balance that failed to load)
   The currency's flag hangs from a thin pole on the LEFT and is there from the start, in every state; it never moves
   (Madden, Dec 27: "The flag should start in position on the left with no price, and the country currency code should add on
   fade in after the price is populated and slide left"). The balance comes in to the flag's right; once it is in, the code
   fades in and slides left into place after it. On the way out it is the exact reverse: the code slides back right and fades,
   then the balance goes. All inside a row whose height never changes, so the card never jumps. A new value in the same state
   (a price refresh) changes in place, and the code glides if the balance got longer or shorter. A change of currency fades the
   flag and the code across; the balance in the new currency, when it comes, slides out and in while the code glides.
   Under the total, two columns split it: Giddy money on the left (Bouncy: eXPB, the Bouncy Ball; Cash: GIDDY) and
   Other money on the right (SOL, USDC). wallet.js hands showSplit each one's value, already written in the currency.
   wallet.css (Balance card) draws the flag, the pole, the code, the spinner, the note and the split.

   Exports: showTotal(kind, text) · totalState() · setTotalCurrency(code) · SPLIT_TOKENS · showSplit(values) */

// The flag shown beside each currency the card can show in (wallet.html .seg)
const FLAGS = { CAD: '🇨🇦', USD: '🇺🇸', MXN: '🇲🇽', NGN: '🇳🇬' };
const SLIDE = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
const GLIDE = { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' };   // the code moving to its new place
// The balance comes in from its right and slides left to the flag; it leaves the same way, backwards
const OUT = [{ transform: 'none', opacity: 1 }, { transform: 'translateX(16px)', opacity: 0 }];
const IN = [...OUT].reverse();
const FADE = { duration: 140, easing: 'ease-in' };   // the flag and the code fading across on a change of currency
// The code, once the balance is in: fades in and slides left into its place after the balance; out is the same backwards
const CODE_IN = [{ transform: 'translateX(18px)', opacity: 0 }, { transform: 'none', opacity: 1 }];
const CODE_OUT = [...CODE_IN].reverse();
const CODE = { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' };

let target = { kind: 'empty', text: '' }; // what the row shows, or is on its way to showing
let turn = 0; // the newest change wins when calls come quickly
let switched = false; // the currency changed while a balance showed: its balance in the new currency slides in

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

function fill({ row, inner, value }, kind, text) {
    row.dataset.state = kind;
    value.textContent = kind === 'value' || kind === 'note' ? text : '';
    fit(row, inner);
}

// The total follows its own length: a balance with more digits gets just small enough to keep the flag, the balance and the
// code on one line inside the card, on any phone (Madden, Dec 27: "as long as the total amount adapts to character length so
// large numbers still fit"). A balance that already fits keeps the card's own size (wallet.css .amount).
// Only the balance shrinks: the flag on its pole and the code keep their size and place, and the row keeps its baseline (a
// hidden full-size 0, wallet.css .amount-in::before), so the flag never moves when the price comes in (Madden, Dec 27: the flag
// rose a fraction after the price loaded, because the whole row, pole included, had been made a little smaller).
const MIN_PX = 16;
function fit(row, inner) {
    const value = inner && inner.querySelector('#totalValue');
    if (!value) return;
    value.style.fontSize = '';
    // A few passes, because the flag and the code keep their own size while the balance shrinks
    for (let pass = 0; pass < 6; pass++) {
        const room = row.clientWidth, need = inner.getBoundingClientRect().width;
        if (!room || need <= room) return;
        const size = parseFloat(getComputedStyle(value).fontSize), over = need - room;
        if (size <= MIN_PX) return;
        const width = value.getBoundingClientRect().width || 1;
        value.style.fontSize = `${Math.max(MIN_PX, Math.floor(size * ((width - over) / width) * 10) / 10 - 0.5)}px`;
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
    if (!slide && motion && kind === target.kind) {   // a new value in place: the code glides if the balance changed length
        target = { kind, text };
        ++turn;   // a slide still under way gives up and clears its slide-out (below)
        glideApart([p.code], () => fill(p, kind, text));
        return;
    }
    const was = target.kind;
    const had = was !== 'empty';   // the empty row has nothing after the flag to slide out
    target = { kind, text };
    const mine = ++turn;
    if (!slide) { fill(p, kind, text); return; }
    const codeStays = was === 'value' && kind === 'value';   // a new currency's balance: the code stays, and glides
    // A newer change can take over while this one slides out. It must not leave its slide-out behind: those slides hold the end
    // frame (fill: forwards), so a left-over one kept the balance or the code see-through until a reload (Madden, Dec 30: "price
    // can show blank ... usually fixes on refresh"). So each one is cancelled when its change gives up.
    if (was === 'value' && !codeStays) {   // the code first: back to the right, fading
        const out = p.code.animate(CODE_OUT, { ...CODE, fill: 'forwards' });
        await out.finished.catch(() => {});
        if (mine !== turn) { out.cancel(); return; }
    }
    if (had) {
        const out = p.value.animate(OUT, { ...SLIDE, fill: 'forwards' });
        await out.finished.catch(() => {});
        if (mine !== turn) { out.cancel(); return; } // a newer change took over while this one slid out
    }
    p.code.getAnimations().forEach((a) => a.cancel());
    p.value.getAnimations().forEach((a) => a.cancel());
    if (codeStays) glideApart([p.code], () => fill(p, kind, text)); else fill(p, kind, text);
    if (kind !== 'empty') p.value.animate(IN, { ...SLIDE, delay: 80, fill: 'backwards' });
    if (kind === 'value' && !codeStays) p.code.animate(CODE_IN, { ...CODE, delay: 80 + SLIDE.duration, fill: 'backwards' });   // then the code
}

/** Show the currency's flag and code: both fade across in place (the flag stays on the left). */
let fading = 0;
export async function setTotalCurrency(code) {
    const p = parts();
    if (!p?.code || !p.flag || p.code.textContent === code) return;
    if (target.kind === 'value') switched = true;   // the balance in the new currency slides in when it comes
    const swap = () => { p.code.textContent = code; p.flag.textContent = FLAGS[code] || ''; };
    if (!p.flag.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { swap(); return; }
    const mine = ++fading;
    const both = [p.flag, p.code];
    const outs = both.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { ...FADE, fill: 'forwards' }));
    await Promise.all(outs.map((a) => a.finished.catch(() => {})));
    // A newer switch took over: clear this one's fade-out (it holds opacity 0), or the flag and the code stayed hidden until a
    // reload (Madden, Dec 30: "Sometimes the flag doesn't load on web"). The newer switch's own fade covers them meanwhile.
    if (mine !== fading) { outs.forEach((a) => a.cancel()); return; }
    glideApart([p.code], swap);
    outs.forEach((a) => a.cancel());
    both.forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out', delay: 60, fill: 'backwards' }));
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
