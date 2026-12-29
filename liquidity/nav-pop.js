/* Liquidity nav pop: a short message on a tab that rises from behind the lower nav, stays a moment, then sinks back the same way
   (Madden, Dec 29: the shop's "added" pop-up in the Demo mode tab's style, which is Trip Sheet's cabin calculator tab). Looks:
   liquidity/nav-pop.css. Used by the shop (liquidity/store/store.js say()); any page with a lower nav can use it.

     const say = createNavPop(el);   el: the page's message box (shop.html #toast, class "nav-pop", role="status")
     say('Golden Giddy added');      shows it; a new message while one shows takes its place and starts the wait again

   Where it rises (Madden, Dec 29):
     - Demo mode (the Demo mode tab is up, liquidity/demo-tab.js): the message and the Demo mode tab share one spot. The tab
       slides down behind the lower nav, the message slides up in its place, and once the message has gone the tab comes back.
     - Otherwise: from behind whatever sits on top of the lower nav: the shop's cart bar while it is up, else the lower nav itself;
       with neither, from the screen's bottom.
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

/** Where the message goes now: { bottom, demo } (demo: it takes the Demo mode tab's spot) */
async function spot() {
    // Demo mode: html[data-demo-tab] (demo-tab.js), also while the tab has stepped aside for an earlier message
    const demoTab = document.documentElement.hasAttribute('data-demo-tab') && document.querySelector('.lq-demo-tab');
    if (shown(demoTab) && window.LiquidityDemoTab?.makeRoom) return { bottom: parseFloat(getComputedStyle(demoTab).bottom) || 0, demo: true };
    const bar = document.querySelector('[data-nav-stack].is-on');   // the shop's cart bar (shop.html)
    if (shown(bar)) { await settled(bar); if (shown(bar) && bar.classList.contains('is-on')) return { bottom: topOf(bar), demo: false }; }
    const tabs = document.querySelector('body > .tabs');
    return { bottom: shown(tabs) ? topOf(tabs) : 0, demo: false };
}

export function createNavPop(el) {
    el.classList.add('nav-pop');
    el.innerHTML = '<i class="nav-pop-tick" aria-hidden="true"></i><span class="nav-pop-text"></span>';
    const text = el.querySelector('.nav-pop-text');
    let timer = 0, turn = 0, inDemoSpot = false;

    // Sink the message; in the Demo mode tab's spot, the tab comes back up once the message is down
    function hide() {
        el.classList.remove('on');
        if (inDemoSpot) { inDemoSpot = false; setTimeout(() => { if (!inDemoSpot) window.LiquidityDemoTab?.makeRoom(false); }, SLIDE); }
    }

    return async function say(msg) {
        const mine = ++turn;
        clearTimeout(timer);
        // A frame first: the click that brought the message may also close a sheet, which brings the cart bar back up
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        if (mine !== turn) return;
        if (el.classList.contains('on')) {   // already up: same spot, new words; a different spot, sink first and rise there
            const next = inDemoSpot ? null : await spot();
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
        const where = await spot();
        if (mine !== turn) return;
        if (where.demo) {   // the Demo mode tab steps down behind the lower nav first
            inDemoSpot = true;
            window.LiquidityDemoTab.makeRoom(true);
            await pause(SLIDE);
            if (mine !== turn) return;
        }
        text.textContent = msg;
        el.classList.toggle('in-demo-spot', where.demo);
        el.style.setProperty('--nav-pop-bottom', `${where.bottom}px`);
        requestAnimationFrame(() => el.classList.add('on'));
        timer = setTimeout(hide, HOLD);
    };
}
