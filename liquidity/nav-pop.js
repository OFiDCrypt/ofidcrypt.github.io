/* Liquidity nav pop: a short message on a tab that rises from behind the lower nav, stays a moment, then sinks back the same way
   (Madden, Dec 29: the shop's "added" pop-up in the Demo mode tab's style, which is Trip Sheet's cabin calculator tab). Looks:
   liquidity/nav-pop.css. Used by the shop (liquidity/store/store.js say()); any page with a lower nav can use it.

     const say = createNavPop(el);   el: the page's message box (shop.html #toast, class "nav-pop", role="status")
     say('Golden Giddy added');      shows it; a new message while one shows takes its place and starts the wait again

   It rises from behind whatever sits on top of the lower nav when it shows: the shop's cart bar while that is up, else the Demo
   mode tab, else the lower nav itself; with none of them, from the screen's bottom. It waits a frame first, and for any of them
   still sliding (the cart bar rises on the first item), so it never comes out behind something that is about to move. */

// What can sit on top of the lower nav, top-most first (store.css .cart-bar, demo-tab.css .lq-demo-tab, tabs.css .tabs)
const STACK = ['.cart-bar.is-on', '.lq-demo-tab.on', 'body > .tabs'];
const HOLD = 2200;   // ms the message stays up, as the old toast did

const shown = (el) => el && el.getClientRects().length > 0;   // display: none (the cart bar on wide screens) doesn't count

/** The distance from the screen's bottom to the top edge of what sits on the lower nav, once it has stopped moving */
async function stackTop() {
    const els = STACK.map((s) => document.querySelector(s)).filter(shown);
    await Promise.all(els.flatMap((el) => el.getAnimations()).map((a) => a.finished.catch(() => {})));
    const top = els.find(shown);   // look again: one may have gone while the others settled
    return top ? Math.max(0, document.documentElement.clientHeight - top.getBoundingClientRect().top) : 0;
}

export function createNavPop(el) {
    el.classList.add('nav-pop');
    el.innerHTML = '<i class="nav-pop-tick" aria-hidden="true"></i><span class="nav-pop-text"></span>';
    const text = el.querySelector('.nav-pop-text');
    let timer = 0, turn = 0;
    const hide = () => el.classList.remove('on');
    return async function say(msg) {
        const mine = ++turn;
        clearTimeout(timer);
        // A frame first: the click that brought the message may also close a sheet, which brings the cart bar back up
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        const bottom = await stackTop();
        if (mine !== turn) return;   // a newer message took over
        const up = el.classList.contains('on');
        const moved = up && el.style.getPropertyValue('--nav-pop-bottom') !== `${bottom}px`;
        if (moved) {   // already up, but on a different spot: sink back first, then rise from the new one
            hide();
            await new Promise((r) => setTimeout(r, 380));
            if (mine !== turn) return;
        }
        text.textContent = msg;
        el.style.setProperty('--nav-pop-bottom', `${bottom}px`);
        requestAnimationFrame(() => el.classList.add('on'));
        timer = setTimeout(hide, HOLD);
    };
}
