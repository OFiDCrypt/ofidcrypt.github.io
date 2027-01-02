/* Liquidity nav pop: a short message on a tab that rises from behind the lower nav, stays a moment, then sinks back the same way
   (Madden, Dec 29: the shop's "added" pop-up in the Demo mode tab's style, which is Trip Sheet's cabin calculator tab). Looks:
   liquidity/nav-pop.css. Used by the shop (liquidity/store/store.js say()); any page with a lower nav can use it.

     const say = createNavPop(el);   el: the page's message box (shop.html #toast, class "nav-pop", role="status")
     say('Golden Giddy added');      shows it; a new message while one shows takes its place and starts the wait again
     createNavPop(el, { from: footEl })  rises from behind footEl instead (the setup card's Back and Next row, liquidity/setup/setup.js,
                                     Madden Jan 2: "slide up ... same style as if from lower nav"). el then sits inside footEl's
                                     positioned card, under footEl (setup.css), and --nav-pop-bottom is footEl's height.

   Where it rises (Madden, Dec 29):
     - From behind whatever sits on top of the lower nav: the shop's cart bar while it is up ([data-nav-stack].is-on), else the
       lower nav itself; with neither, from the screen's bottom.
     - Demo mode (the Demo mode tab is up, liquidity/demo-tab.js): the tab sits in that same spot, so the two share it. The tab
       slides down, the message slides up in its place, and once the message has gone the tab comes back.
   The spot is worked out from each part's own CSS (its bottom plus its height), not from where the screen says it is: on a phone
   the browser's address bar hides as the page scrolls and the screen grows, and a spot measured against the screen's height then
   put the message behind the lower nav instead of on top of the cart bar (Madden, Dec 29). It still waits for the cart bar to
   finish rising (the first item brings it up), so the message never comes out behind something that is still moving. */

const HOLD = 2200;     // ms the message stays up, as the old toast did
const SLIDE = 380;     // ms of the rise and the sink (nav-pop.css, demo-tab.css)

const shown = (el) => el && el.getClientRects().length > 0;   // display: none (the cart bar on wide screens) doesn't count
/** How far from the screen's bottom an element's top edge sits once it is in place: its CSS bottom plus its own height */
const topOf = (el) => (parseFloat(getComputedStyle(el).bottom) || 0) + el.offsetHeight;
const settled = (el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {})));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Where the message goes now: { bottom, demo, demoMode }. demoMode: the page is in Demo mode, so the tab is held down for the
    whole message (makeRoom), even one that is away for a scroll right now and would otherwise come back up under the message. The spot is the same with or without Demo mode: on top of the cart bar, else on
    top of the lower nav, which is where demo-tab.js puts the Demo mode tab too. demo: the tab is up now, so it steps aside first.
    A tab that is away because the page is scrolling down stays away, and the message rises on its own. */
async function spot(from) {
    if (from) return { bottom: shown(from) ? from.offsetHeight : 0, demo: false, demoMode: false };   // a card's own footer: no Demo tab or cart bar there
    const demoMode = Boolean(document.documentElement.hasAttribute('data-demo-tab') && window.LiquidityDemoTab?.makeRoom);
    const demo = demoMode && Boolean(document.querySelector('.lq-demo-tab.on'));   // up now: it slides down before the message rises
    const bar = document.querySelector('[data-nav-stack].is-on');   // the shop's cart bar (shop.html)
    if (shown(bar)) { await settled(bar); if (shown(bar) && bar.classList.contains('is-on')) return { bottom: topOf(bar), demo, demoMode }; }
    const tabs = document.querySelector('body > .tabs');
    return { bottom: shown(tabs) ? topOf(tabs) : 0, demo, demoMode };
}

export function createNavPop(el, { from = null } = {}) {
    el.classList.add('nav-pop');
    el.innerHTML = '<i class="nav-pop-tick" aria-hidden="true"></i><span class="nav-pop-text"></span>';
    const text = el.querySelector('.nav-pop-text');
    let timer = 0, turn = 0, inDemoSpot = false, tabAway = false, giveBack = 0;
    // tabAway: the Demo mode tab is down for us (makeRoom); giveBack: the timer that brings it back once the message is down

    // Sink the message; in the Demo mode tab's spot, the tab comes back up once the message is down
    function hide() {
        el.classList.remove('on');
        if (inDemoSpot) { inDemoSpot = false; giveBack = setTimeout(() => { giveBack = 0; tabAway = false; window.LiquidityDemoTab?.makeRoom(false); }, SLIDE); }
    }

    return async function say(msg) {
        const mine = ++turn;
        clearTimeout(timer);
        // A frame first: the click that brought the message may also close a sheet, which brings the cart bar back up
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        if (mine !== turn) return;
        if (el.classList.contains('on')) {   // already up: same spot, new words; a different spot, sink first and rise there
            const next = inDemoSpot ? null : await spot(from);
            if (mine !== turn) return;
            if (inDemoSpot || el.style.getPropertyValue('--nav-pop-bottom') === `${next.bottom}px`) {
                text.textContent = msg;
                timer = setTimeout(hide, HOLD);
                return;
            }
            el.classList.remove('on');
            await pause(SLIDE);
            if (mine !== turn) return;
        }
        const where = await spot(from);
        if (mine !== turn) return;
        clearTimeout(giveBack); giveBack = 0;   // a new message before the Demo mode tab came back: it stays down for this one
        if (tabAway) inDemoSpot = true;
        else if (where.demoMode) {   // the Demo mode tab steps down behind the cart bar first (if it is up) and stays down
            inDemoSpot = tabAway = true;
            window.LiquidityDemoTab.makeRoom(true);
            if (where.demo) await pause(SLIDE);
            if (mine !== turn) return;
        }
        text.textContent = msg;
        el.style.setProperty('--nav-pop-bottom', `${where.bottom}px`);
        requestAnimationFrame(() => el.classList.add('on'));
        timer = setTimeout(hide, HOLD);
    };
}
