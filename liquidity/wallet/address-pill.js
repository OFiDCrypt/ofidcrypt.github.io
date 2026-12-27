// liquidity/wallet/address-pill.js
// ======================================================================================
// The balance card's Get started button, which turns into the wallet address once a wallet is
// connected, and back into Get started when it disconnects (Madden, Dec 27, 2026).
//
// One place on the card, two faces (wallet.html, #getStartedContainer):
//   start    Get started: the brand button. A tap opens the Connect sheet (assets/js/webapp/wallet.js).
//   address  The short address, centred exactly where "Get started" was, on a nearly clear glass pill,
//            with the live dot on the left and Share on the right. A tap opens the wallet menu (Disconnect).
//
// Connecting:    the button clears to glass while "Get started" is sucked in and fades, then the address
//                types in letter by letter, each letter dropping in a little.
// Disconnecting: the address switches off like an old TV (a thin line, then a dot), then the brand
//                button and "Get started" fade back in.
// The first face a page opens with is shown as it is, with no animation (a returning wallet shouldn't
// replay the sign-in), and so is everything when the phone asks for less motion.
//
// Exports: showWalletAddress(text), showGetStarted(). Both are safe to call again with the same face,
// and a call in the middle of an animation takes over from it. Looks: liquidity/wallet/address-pill.css.
// ======================================================================================

// Timings in milliseconds. address-pill.css uses the same numbers; change them together.
export const TIMING = Object.freeze({
    labelOut: 240,      // "Get started" sucked in (glass fades in over the same time and a little longer)
    overlap: 70,        // each face starts before the other has fully gone, so the two read as one movement
    letterGap: 32,      // between two letters of the address
    letterDrop: 200,    // one letter's drop
    tvOff: 340,         // the address switching off
    labelIn: 260,       // "Get started" and the brand fill coming back
});

const els = () => {
    const box = document.getElementById('getStartedContainer');
    return box && {
        box,
        button: document.getElementById('getStartedBtn'),
        label: box.querySelector('.addr-pill-label'),
        address: document.getElementById('connectedAddress'),
    };
};

const lessMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let shown = null;   // 'start' | 'address' | null before the first call
let shownText = '';
let run = 0;        // each change gets a number; an older animation stops when a newer one starts

// The address as one span per letter, each with its place in the line (the CSS staggers the drop by it)
function letters(text) {
    const frag = document.createDocumentFragment();
    [...String(text)].forEach((ch, i) => {
        const s = document.createElement('span');
        s.className = 'addr-pill-ch';
        s.style.setProperty('--i', i);
        s.textContent = ch;
        frag.appendChild(s);
    });
    return frag;
}

// The face as it ends up, with no animation
function settle(e, face, text) {
    e.box.dataset.state = face;
    e.box.classList.remove('is-clearing', 'is-typing', 'is-switching-off', 'is-returning');   // the face's own rules take over
    e.address.replaceChildren(face === 'address' ? document.createTextNode(text) : '');
    e.address.setAttribute('aria-label', face === 'address' ? `Wallet ${text}` : '');
    e.button.setAttribute('aria-label', face === 'address' ? `Wallet ${text}, open the wallet menu` : 'Get started');
}

/** Shows the wallet address (already shortened, e.g. "AbCdEf...WxYz") in place of Get started. */
export async function showWalletAddress(text) {
    const e = els();
    if (!e || !e.address) return;
    if (shown === 'address' && shownText === text) return;
    const first = shown === null;
    const swap = shown === 'address';           // another wallet while one is showing: just type the new one
    shown = 'address'; shownText = text;
    const me = ++run;
    if (first || lessMotion()) { settle(e, 'address', text); return; }

    // 1. The button clears to glass while "Get started" is sucked in
    e.box.classList.remove('is-switching-off', 'is-returning');
    if (!swap) {
        e.box.classList.add('is-clearing');
        await wait(TIMING.labelOut - TIMING.overlap);
        if (me !== run) return;
    }
    // 2. The address types in, one dropping letter at a time, while the last of "Get started" is still going
    e.box.dataset.state = 'address';
    e.box.classList.add('is-typing');
    e.address.replaceChildren(letters(text));
    await wait(TIMING.letterGap * Math.max(0, text.length - 1) + TIMING.letterDrop + 40);
    if (me !== run) return;
    settle(e, 'address', text);                 // plain text again, so copy and screen readers see one word
}

/** Shows Get started again, after the address switches off. */
export async function showGetStarted() {
    const e = els();
    if (!e) return;
    if (shown === 'start') return;
    const first = shown === null;
    const had = shown === 'address';
    shown = 'start'; shownText = '';
    const me = ++run;
    if (first || !had || lessMotion()) { settle(e, 'start'); return; }

    // 1. The address switches off like an old TV
    e.box.classList.remove('is-clearing', 'is-typing');
    e.box.classList.add('is-switching-off');
    await wait(TIMING.tvOff - TIMING.overlap);
    if (me !== run) return;
    // 2. The brand button and "Get started" fade back in
    e.box.classList.add('is-returning');        // the brand fill starts coming back as the line closes
    e.box.dataset.state = 'start';
    await wait(TIMING.overlap);
    if (me !== run) return;
    e.box.classList.remove('is-switching-off');
    e.address.replaceChildren('');
    await wait(TIMING.labelIn - TIMING.overlap);
    if (me !== run) return;
    settle(e, 'start');
}
