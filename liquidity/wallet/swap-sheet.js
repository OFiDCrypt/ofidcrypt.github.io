// liquidity/wallet/swap-sheet.js
// The wallet's one swap sheet. Pick what to swap, type an amount or drag the slider, and confirm.
// The slider snaps to 0, 25, 50, 75 and 100% of the balance when it comes close to them.
// eXPB to GIDDY or CADG is "Lock value" (dynamic eXPB into a stable token); GIDDY or CADG to eXPB is "Unlock value".
// Amounts are kept in the token's smallest unit as BigInt, so big balances and every decimal are exact.
// Each token shows its coin on its tile (tokens[SYM].coin if it has one, else .logo, from swap-engine.js: the leaning tiles take
// round coins only, Madden, Dec 29) and its logo beside "You get about" (SOL's and USDC's case pictures stay there).
// When the pair changes the title, note and token names fade out and back in, and each coin that changes
// spins half a turn to the new one (round coin to round coin) or fades (when either picture isn't a round coin).
// Lock value shows a closed padlock beside the title and Unlock value opens it; every other pair shows swap arrows
// and its own note, so the title row and the note keep their size for every pair.
// Show all (Madden, Dec 27, 2026): a switch at the top right, in Trip Sheet's Auto save style. Off, the lists hold only the
// pair's own groups (Lock and Unlock value: Giddy Money only, so eXPB and GIDDY swap with each other). On, every token, in
// headed lists: Giddy Money, Worldwide, ONE KIN, Kinnected. Opened from the main Swap button, it is on and greyed out.
// Which tokens each list offers (Madden, Dec 27, 2026, "the perfect loop"; pairLists below):
//   - a token picked on one side is never in the other side's list, Show all or not
//   - Show all off: Lock and Unlock value never pair GIDDY with CADG (one picked on a side hides the other from the other list),
//     and a sheet opened from a Sell button (SOL's Sell, USDC's Sell for Solana) offers only that token on the left
//   - Show all on lifts every rule but the first
// A token name the tile cuts off scrolls like a ticker (liquidity/ticker.js).
// No libraries. wallet.js wires it to the page (createSwapSheet) and swap-engine.js does the swap.
import { tick } from '../ticker.js';
import { appLockOk } from '../app-lock/gate.js';   // the app's fingerprint or face confirm, when it's on; passes at once elsewhere

export const SNAPS = [0, 25, 50, 75, 100];
const SNAP_RANGE = 3;                  // within 3 points of a snap, the slider lands on it
const SOL_FEE_RESERVE = 8_500_000n;    // 0.0085 SOL stays behind for network fees

// ---------- exact amounts ----------
// "1,234.5" -> 1234500000n for 6 decimals; digits past the token's decimals are dropped. null if not a number.
export function decimalToRaw(text, decimals) {
    const clean = String(text ?? '').replace(/[,\s]/g, '');
    if (!/^\d*\.?\d*$/.test(clean) || clean === '' || clean === '.') return null;
    const [whole = '', frac = ''] = clean.split('.');
    return BigInt((whole || '0') + frac.slice(0, decimals).padEnd(decimals, '0'));
}

// 1234500000n -> "1234.5" for 6 decimals
export function rawToDecimal(raw, decimals) {
    const s = raw.toString().padStart(decimals + 1, '0');
    const whole = s.slice(0, s.length - decimals);
    const frac = s.slice(s.length - decimals).replace(/0+$/, '');
    return frac ? `${whole}.${frac}` : whole;
}

export function snapPercent(p) {
    const near = SNAPS.find((s) => Math.abs(s - p) <= SNAP_RANGE);
    return near ?? p;
}

// p% of a balance (p may have one decimal place)
export function rawAtPercent(balanceRaw, p) {
    return (balanceRaw * BigInt(Math.round(p * 10))) / 1000n;
}

export function percentOf(raw, balanceRaw) {
    if (balanceRaw <= 0n) return 0;
    if (raw >= balanceRaw) return 100;
    return Number((raw * 1000n) / balanceRaw) / 10;
}

// ---------- wording ----------
export function describePair(from, to, label) {
    if (from === 'EXPB' && to === 'GIDDY') return { title: 'Lock value', verb: 'Lock', note: 'Move dynamic eXPB into stable GIDDY, so its value holds still.', lock: 'closed' };
    if (from === 'GIDDY' && to === 'EXPB') return { title: 'Unlock value', verb: 'Unlock', note: 'Move stable GIDDY back into dynamic eXPB, so its value can move again.', lock: 'open' };
    if (from === 'EXPB' && to === 'CADG') return { title: 'Lock value', verb: 'Lock', note: 'Move dynamic eXPB into stable CADG, so its value holds still.', lock: 'closed' };
    if (from === 'CADG' && to === 'EXPB') return { title: 'Unlock value', verb: 'Unlock', note: 'Move stable CADG back into dynamic eXPB, so its value can move again.', lock: 'open' };
    return { title: `Swap ${label(from)} for ${label(to)}`, verb: 'Swap', note: `Trade ${label(from)} for ${label(to)} through the best route we can find.`, lock: null };
}

// ---------- the lists ----------
const NEVER_PAIRED = { GIDDY: 'CADG', CADG: 'GIDDY' };   // two stable tokens: Lock and Unlock value only ever pair one with eXPB

/**
 * The groups each side's list shows, each group's symbols already cut down by the rules above.
 * groups: [{ id, title, symbols }] in Show all's order. open: Show all is on (or locked on). sell: the symbol a Sell button
 * fixed on the left, or null. Returns { from: [...groups], to: [...groups], headed }; a group left with no symbols is dropped.
 */
export function pairLists({ from, to, groups, open = false, sell = null, label = (s) => s }) {
    const lock = Boolean(describePair(from, to, label).lock);
    let shown = groups;
    if (!open && lock) shown = groups.filter((g) => g.id === 'giddy');   // Lock and Unlock value: Giddy Money only
    else if (!open) shown = groups.filter((g) => g.symbols.includes(from) || g.symbols.includes(to));   // the pair's own groups
    const side = (other, left) => shown
        .map((g) => ({ ...g, symbols: g.symbols.filter((s) => {
            if (s === other) return false;                     // already on the other side
            if (open) return true;
            if (left && sell) return s === sell;               // a Sell button: that token only on the left
            if (lock && NEVER_PAIRED[other] === s) return false;   // never GIDDY with CADG
            return true;
        }) }))
        .filter((g) => g.symbols.length);
    return { from: side(to, true), to: side(from, false), headed: open };
}

// ---------- the sheet ----------
// root: the sheet element. tokens: { SYM: { mint, decimals } }. symbols: the order shown in the lists.
// groups: [{ id, title, symbols }] in Show all's order (wallet/state.js TOKEN_GROUPS); without it, one group of symbols.
// balanceText(sym): exact balance as decimal text, or null before one has loaded.
// only(): the symbols a swap can use on the wallet's network, or null for all of them. In Demo mode (liquidity/wallet/network.js)
// that is the devnet test tokens, and the swap runs on devnet (giddy-key-swaps testSwap/): the sheet then names every token
// "t…" (tSOL, tUSDC), says the swap is a practice one with no money value, and stops a swap the test swap wallet can't pay out.
// pool(): in Demo mode, what the test swap wallet holds, { SYM: decimal text } (null when unknown).
// priceUsd(sym), money(usd) -> "$1.23 CAD", connected() -> bool, connect(), swap(inputMint, outputMint, raw),
// onSwapped(result, receipt) after a swap went through; receipt: { demo, from, to, sent, got, sentValue, gotValue } as text.
export function createSwapSheet({ root, tokens, symbols, groups, label, balanceText, only = () => null, pool = () => null, priceUsd, money, connected, connect, swap, onSwapped }) {
    const $ = (id) => root.querySelector(`#${id}`);
    const el = {
        title: $('swapH'), note: $('swapNote'), from: $('swapFrom'), to: $('swapTo'), flip: $('swapFlip'),
        have: $('swapHave'), amount: $('swapAmount'), max: $('swapMax'), range: $('swapRange'),
        worth: $('swapWorth'), get: $('swapGet'), msg: $('swapMsg'), go: $('swapGo'),
        fromLogo: $('swapFromLogo'), toLogo: $('swapToLogo'), getLogo: $('swapGetLogo'), lock: $('swapLock'), arrows: $('swapArrows'), mark: $('swapMark'),
        showAll: $('swapShowAll'), fromName: $('swapFromName'), toName: $('swapToName'),
    };
    const moving = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const FADE_MS = 140;
    const COIN_WAIT_MS = 180;   // the longest the sheet waits for its coins before it slides up anyway
    // sell: the token a Sell button fixed on the left; opened: the pair the sheet opened on, which Show all going off returns to
    // when the pair picked under Show all isn't one the rules allow
    const state = { from: 'SOL', to: 'EXPB', raw: 0n, busy: false, animate: false, all: false, allLocked: false, sell: null, opened: ['SOL', 'EXPB'] };
    const GROUPS = (groups && groups.length ? groups : [{ id: 'all', title: '', symbols }])
        .map((g) => ({ ...g, symbols: g.symbols.filter((s) => symbols.includes(s) && tokens[s]) }));

    // ---------- the lists (pairLists): each side its own, headed while Show all is on ----------
    const isOpenAll = () => state.all || state.allLocked;
    const groupsNow = () => { const o = only(); return o ? GROUPS.map((g) => ({ ...g, symbols: g.symbols.filter((s) => o.includes(s)) })).filter((g) => g.symbols.length) : GROUPS; };
    const lists = (from = state.from, to = state.to) => pairLists({ from, to, groups: groupsNow(), open: isOpenAll(), sell: state.sell, label });
    const allowed = (from, to) => {
        const l = lists(from, to);
        return l.from.some((g) => g.symbols.includes(from)) && l.to.some((g) => g.symbols.includes(to));
    };
    const option = (s) => `<option value="${s}">${label(s)}</option>`;
    const listHtml = (shown, headed) => (headed
        ? shown.map((g) => `<optgroup label="${g.title}">${g.symbols.map(option).join('')}</optgroup>`).join('')
        : shown.flatMap((g) => g.symbols).map(option).join(''));
    function fillLists() {
        const l = lists();
        for (const [select, shown, value] of [[el.from, l.from, state.from], [el.to, l.to, state.to]]) {
            const html = listHtml(shown, l.headed);
            if (select.dataset.list !== html) { select.innerHTML = html; select.dataset.list = html; }
            select.value = value;
        }
        // A Sell button fixes the left side, so the pair can't be flipped round while Show all is off
        el.flip.disabled = Boolean(state.sell) && !isOpenAll();
    }

    // ---------- Show all: Trip Sheet's Auto save switch (role switch, Enter or Space) ----------
    function paintShowAll() {
        if (!el.showAll) return;
        el.showAll.setAttribute('aria-checked', String(state.all || state.allLocked));
        el.showAll.setAttribute('aria-disabled', String(state.allLocked));
        el.showAll.tabIndex = state.allLocked ? -1 : 0;
    }
    function flipShowAll() {
        if (state.allLocked || state.busy) return;
        state.all = !state.all;
        paintShowAll();
        // Off again with a pair the rules don't allow (picked under Show all): back to the pair the sheet opened on
        if (!state.all && !allowed(state.from, state.to)) changePair(...state.opened);
        else fillLists();
    }
    el.showAll?.addEventListener('click', flipShowAll);
    el.showAll?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipShowAll(); } });

    // The token names on the tiles: the select's own text is hidden under them, so a long one can scroll (ticker.js)
    // remeasure: true after the sheet opens or resizes; otherwise a name only restarts its ticker when it changes
    function showNames(remeasure = false) {
        for (const [box, sym] of [[el.fromName, state.from], [el.toName, state.to]]) {
            if (!box) continue;
            const text = label(sym);
            const changed = box.firstElementChild?.textContent !== text;
            if (changed) box.replaceChildren(Object.assign(document.createElement('span'), { textContent: text }));
            if (changed || remeasure === true) tick(box);
        }
        if (remeasure === true) tick(el.title);
    }
    addEventListener('resize', () => { if (root.style.display === 'flex') showNames(true); });

    const decimals = () => tokens[state.from].decimals;

    // What can be swapped: the whole balance, less a little SOL for fees
    function spendable() {
        const raw = decimalToRaw(balanceText(state.from), decimals()) ?? 0n;
        if (state.from !== 'SOL') return raw;
        return raw > SOL_FEE_RESERVE ? raw - SOL_FEE_RESERVE : 0n;
    }

    function setMessage(text, tone = '') {
        el.msg.textContent = text;
        el.msg.dataset.tone = tone;
    }

    function render() {
        const demo = Boolean(only());
        // Demo mode: every token is a test one, shown tSOL, tUSDC (Madden, Dec 28: "put a t in front of the ticker on the labels";
        // the drop-downs keep the plain tickers)
        const name = (sym) => (demo ? `t${label(sym)}` : label(sym));
        const words = demo
            ? { title: `Swap ${name(state.from)} for ${name(state.to)}`, verb: 'Swap', note: 'A practice swap on Solana\'s test network. Values show what the real tokens trade at; test tokens have no money value.', lock: null }
            : describePair(state.from, state.to, label);
        // The title scrolls like a ticker when Show all's switch leaves it too little room (ticker.js)
        if (el.title.textContent !== words.title) {
            el.title.replaceChildren(Object.assign(document.createElement('span'), { textContent: words.title }));
            tick(el.title);
        }
        el.note.textContent = words.note;
        fillLists();
        showNames();
        el.lock.toggleAttribute('hidden', !words.lock); // an svg has no .hidden property, so the attribute itself
        el.arrows.toggleAttribute('hidden', Boolean(words.lock));
        if (words.lock) el.lock.dataset.state = words.lock; // CSS swings the shackle between the two
        showCoins();

        const max = spendable();
        const held = balanceText(state.from);
        el.have.textContent = held === null ? '' : `You have ${rawToDecimal(decimalToRaw(held, decimals()) ?? 0n, decimals())} ${name(state.from)}`;
        el.range.disabled = max === 0n;

        const ui = Number(rawToDecimal(state.raw, decimals()));
        const usd = ui * (priceUsd(state.from) || 0);
        const toPrice = priceUsd(state.to);
        // Demo mode prices test tokens at the real tokens' prices, marked as a test value (Madden, Dec 28: "assign the real values to the test tokens")
        // One line each (Madden, Dec 29: "test value" wrapped under the amount and the coin pushed the amount onto two lines):
        // Demo mode puts a small TEST tag before "Worth about" (wallet.css .swap-sum.is-test), and what you get is a short number
        // (18.2M) beside a text-size coin
        const worth = state.raw > 0n && priceUsd(state.from) ? money(usd) : '';
        el.worth.textContent = worth || '—';
        el.worth.closest('.swap-sum')?.classList.toggle('is-test', Boolean(worth && demo));
        const out = state.raw > 0n && toPrice && usd ? usd / toPrice : 0;
        el.get.textContent = out ? `${shortAmount(out)} ${name(state.to)}` : '—';

        if (!connected()) {
            el.go.textContent = 'Connect a wallet';
            el.go.disabled = false;
            return;
        }
        const tooMuch = state.raw > max;
        // Demo mode: the test swap wallet pays out, so a swap it can't cover waits, and says why
        const left = demo && pool() ? Number(pool()[state.to] ?? 0) : null;
        const poolShort = left !== null && (left <= 0 || out > left);
        el.go.disabled = state.busy || state.raw === 0n || tooMuch || poolShort;
        el.go.textContent = state.busy ? 'Check your wallet…' : `${words.verb} ${state.raw > 0n ? `${rawToDecimal(state.raw, decimals())} ` : ''}${name(state.from)}`;
        if (!state.busy) {
            if (tooMuch) setMessage(`That's more than you can swap${state.from === 'SOL' ? ' (a little SOL stays for fees)' : ''}.`);
            else if (left !== null && left <= 0) setMessage(`The test swap wallet has no ${name(state.to)} yet, so test swaps to ${name(state.to)} are paused.`, 'bad');
            else if (poolShort) setMessage(`The test swap wallet holds ${formatAmount(left)} ${name(state.to)}, so try a smaller test swap.`, 'bad');
            else setMessage('');
        }
    }

    // The picture a leaning tile shows: the round coin where the token has one, else its logo
    const tileSrc = (sym) => tokens[sym] && (tokens[sym].coin || tokens[sym].logo);

    // The coin pictures follow the pair; a token without a logo hides its picture.
    // While the sheet is open a changed coin spins (both round) or fades; otherwise it just changes.
    function showCoins() {
        // tile: the leaning From and To tiles, which take a token's round coin where it has one (tileSrc)
        for (const [img, sym, tile] of [[el.fromLogo, state.from, true], [el.toLogo, state.to, true], [el.getLogo, state.to, false]]) {
            const src = (tile ? tileSrc(sym) : tokens[sym].logo) || '';
            const was = img.getAttribute('src');
            img.hidden = !src;
            if (!src || was === src) continue;
            const round = (s) => !s || (tile && tokens[s].coin) || tokens[s].logoShape !== 'case';
            const shape = round(sym) ? 'coin' : 'case'; // CSS gives a case picture square corners in place of the round frame
            if (state.animate && was && moving()) turnCoin(img, src, shape, round(img.dataset.sym) && round(sym));
            else { fadeInWhenReady(img, src); img.dataset.shape = shape; }
            img.dataset.sym = sym;
        }
    }

    // Every coin picture is fetched and decoded once the page is idle, so a sheet that slides up shows its coins whole from the
    // first frame (Madden's video, Dec 27: the coins faded in, half see-through, while the sheet slid up). A coin that still isn't
    // ready when the sheet opens fades in as below.
    const warm = () => symbols.forEach((sym) => {
        for (const src of new Set([tokens[sym] && tokens[sym].logo, tileSrc(sym)])) {   // both pictures where they differ
            if (!src) continue;
            const img = new Image();
            img.decoding = 'async';
            img.src = src;
            img.decode().catch(() => {});
        }
    });
    if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 1200);

    // A coin set without a turn: one already loaded shows at once; one still loading (another host) fades in once it has
    function fadeInWhenReady(img, src) {
        img.getAnimations().forEach((a) => a.cancel());
        img.src = src;
        if (img.complete && img.naturalWidth) return;
        img.style.opacity = '0';
        img.addEventListener('load', () => {
            img.style.opacity = '';
            if (moving()) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
        }, { once: true });
    }

    // Half a coin turn on the vertical axis (or a fade), with the new picture put in at the edge-on moment
    function turnCoin(img, src, shape, spin) {
        const out = spin ? [{ transform: 'perspective(240px) rotateY(0)' }, { transform: 'perspective(240px) rotateY(90deg)' }] : [{ opacity: 1 }, { opacity: 0 }];
        const back = spin ? [{ transform: 'perspective(240px) rotateY(-90deg)' }, { transform: 'perspective(240px) rotateY(0)' }] : [{ opacity: 0 }, { opacity: 1 }];
        img.animate(out, { duration: FADE_MS, easing: 'ease-in', fill: 'forwards' }).finished.then(async () => {
            img.src = src;
            img.dataset.shape = shape;
            await img.decode().catch(() => {});   // a coin from another host turns back in once it has loaded, never pops in
            img.animate(back, { duration: FADE_MS + 60, easing: 'ease-out', fill: 'forwards' });
        });
    }

    // Fade the title, note and token names out, change the pair, then fade them back in.
    // The mark fades too when it changes between padlock and arrows (the padlock's own swing covers Lock to Unlock).
    function fadePair(change, markChanges) {
        const words = [el.title, el.note, el.from, el.to, ...[el.fromName, el.toName].filter(Boolean), ...(markChanges ? [el.mark] : [])];
        if (!moving()) { change(); return; }
        const outs = words.map((w) => w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in', fill: 'forwards' }));
        Promise.all(outs.map((a) => a.finished)).then(() => {
            change();
            words.forEach((w) => w.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS + 60, easing: 'ease-out', fill: 'forwards' }));
        });
    }

    function setRaw(raw, fromSlider = false) {
        state.raw = raw < 0n ? 0n : raw;
        if (!fromSlider) el.range.value = String(percentOf(state.raw, spendable()));
        paintRange();
        render();
    }

    function paintRange() {
        el.range.style.setProperty('--fill', `${el.range.value}%`);
    }

    // Slider: snaps near 0/25/50/75/100%, and fills the amount box with that share of the balance
    el.range.addEventListener('input', () => {
        const p = snapPercent(Number(el.range.value));
        el.range.value = String(p);
        const raw = p >= 100 ? spendable() : rawAtPercent(spendable(), p);
        el.amount.value = raw > 0n ? rawToDecimal(raw, decimals()) : '';
        setRaw(raw, true);
    });

    // Amount box: any amount, up to the token's decimals; the slider follows
    el.amount.addEventListener('input', () => {
        const raw = decimalToRaw(el.amount.value, decimals());
        if (el.amount.value.trim() !== '' && raw === null) { setMessage('Please type a number, like 12.5.', 'bad'); return; }
        setRaw(raw ?? 0n);
    });

    el.max.addEventListener('click', () => {
        const raw = spendable();
        el.amount.value = raw > 0n ? rawToDecimal(raw, decimals()) : '';
        setRaw(raw);
    });

    function choose(from, to) {
        if (from === to) to = from === 'SOL' ? 'EXPB' : 'SOL';
        state.from = from;
        state.to = to;
        el.amount.value = '';
        setRaw(0n);
    }
    // A change the visitor makes in the open sheet: the words fade and the coins turn (open() changes the pair without motion)
    function changePair(from, to) {
        const isLock = (f, t) => Boolean(describePair(f, t, label).lock);
        fadePair(() => {
            state.animate = true;
            choose(from, to);
            state.animate = false;
        }, isLock(state.from, state.to) !== isLock(from, to));
    }
    el.from.addEventListener('change', () => changePair(el.from.value, el.from.value === state.to ? state.from : state.to));
    el.to.addEventListener('change', () => changePair(el.to.value === state.from ? state.to : state.from, el.to.value));
    el.flip.addEventListener('click', () => {
        changePair(state.to, state.from);
        // A pulse on the arrows, unless the visitor asked for less motion
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
            el.flip.animate([
                { transform: 'scale(1)', filter: 'none' },
                { transform: 'scale(1.25)', filter: 'drop-shadow(0 0 10px var(--accent))' },
                { transform: 'scale(1)', filter: 'none' },
            ], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
        }
    });

    /** The done sheet's facts, as text: what was sent and what came back (the order's own amount when the router gave one) */
    function receiptFor(result) {
        const demo = Boolean(only());
        const name = (sym) => (demo ? `t${label(sym)}` : label(sym));   // the receipt names them as the sheet does: tSOL, tUSDC
        const sent = Number(rawToDecimal(state.raw, decimals()));
        const toDecimals = tokens[state.to].decimals;
        const estimate = sent * (priceUsd(state.from) || 0) / (priceUsd(state.to) || Infinity);
        const got = result && result.outAmount && /^\d+$/.test(String(result.outAmount)) ? Number(rawToDecimal(BigInt(result.outAmount), toDecimals)) : estimate;
        const value = (n, sym) => (priceUsd(sym) ? `${money(n * priceUsd(sym))}${demo ? ' test value' : ''}` : '');
        return {
            demo, from: name(state.from), to: name(state.to),
            sent: `${rawToDecimal(state.raw, decimals())} ${name(state.from)}`,
            got: got ? `${formatAmount(got)} ${name(state.to)}` : '',
            rate: got && sent ? `1 ${name(state.from)} = ${formatAmount(got / sent)} ${name(state.to)}` : '',
            sentValue: value(sent, state.from), gotValue: got ? value(got, state.to) : '',
        };
    }

    el.go.addEventListener('click', async () => {
        if (!connected()) { close(); connect(); return; }
        if (state.busy || state.raw === 0n) return;
        state.busy = true;
        render();
        if (!(await appLockOk(`Swap ${receiptFor(null).sent}`))) {
            state.busy = false;
            render();
            setMessage('Not confirmed on your phone. Nothing was sent.', 'bad');
            return;
        }
        setMessage('Your wallet will ask you to approve this swap.');
        render();
        try {
            const result = await swap(tokens[state.from].mint, tokens[state.to].mint, state.raw.toString());
            state.busy = false;
            close();
            onSwapped(result, receiptFor(result));
        } catch (err) {
            state.busy = false;
            render();
            if (err.message === 'USER_REJECTED') setMessage('Swap cancelled. Nothing was sent.');
            else if (/no route|market not found/i.test(err.message)) setMessage(`No good route for ${label(state.from)} to ${label(state.to)} right now. Try another amount.`, 'bad');
            else setMessage(err.message, 'bad');
        }
    });

    // all: opened from the main Swap button, where Show all is on and can't be turned off
    // sell: opened from a Sell button, so the left side offers only `from` while Show all is off
    function open(from = 'SOL', to = 'EXPB', { all = false, sell = false } = {}) {
        // Demo mode: a token with no test version opens the test pair instead (the lists then hold the test tokens only)
        const o = only();
        if (o && !(o.includes(from) && o.includes(to))) {
            if (!o.includes(from)) from = 'SOL';
            to = o.includes(to) && to !== from ? to : (o.find((s) => s !== from && s === 'GIDDY') || o.find((s) => s !== from));
        }
        state.allLocked = Boolean(all);
        state.all = false;   // a token's own Swap opens on its own lists
        state.sell = sell ? from : null;
        state.opened = [from, to];
        paintShowAll();
        choose(from, to);
        setMessage('');
        // The sheet slides up only once its coins are decoded (at most a short wait), so they are whole on every frame of the
        // slide, never fading in while it moves (Madden's video, Dec 27); the warm-up above makes the wait nothing in practice
        const coins = [el.fromLogo, el.toLogo].filter((img) => img && !img.hidden && img.getAttribute('src'));
        const ready = Promise.all(coins.map((img) => img.decode().catch(() => {})));
        const token = (state.openToken = (state.openToken || 0) + 1);
        Promise.race([ready, new Promise((r) => setTimeout(r, COIN_WAIT_MS))]).then(() => {
            if (token !== state.openToken) return;   // closed or opened again meanwhile
            coins.forEach((img) => { img.getAnimations().forEach((a) => a.cancel()); img.style.opacity = ''; });
            root.classList.remove('hidden');
            root.style.display = 'flex';
            // Prices or balances can land while the sheet is open
            render();
            requestAnimationFrame(() => showNames(true));   // measured once the sheet has its width
        });
    }

    function close() {
        if (state.busy) return; // stays open while the wallet is asking
        state.openToken = (state.openToken || 0) + 1;
        root.style.display = 'none';
        root.classList.add('hidden');
    }

    return { open, close, refresh: () => { if (root.style.display === 'flex') render(); } };
}

// Amount for "You get about": a few significant digits, written out in full
// The summary's short amount: 18.1M, 950.4K; under 100,000 the full amount as formatAmount writes it
function shortAmount(n) {
    if (!Number.isFinite(n) || n < 100000) return formatAmount(n);
    return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function formatAmount(n) {
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (n >= 1000) return Math.round(n).toLocaleString('en-US');
    if (n >= 1) return n.toFixed(2);
    return n.toFixed(Math.min(12, 2 - Math.floor(Math.log10(n))));
}
