/* Liquidity ticker: a label that is cut off by its box scrolls sideways, so the whole of it can be read.
   Same speed as Trip Sheet's fare ticker (95 px a second, keypad.js TKV). It rests at the start, glides to show the end,
   rests, and glides back the same way (out and back mirror each other), over and over while it is cut off.
   A label that fits stays still, and so does every label when the phone asks for less motion (then it ends in …).

   tick(box)   box: the element that cuts the label off; its first child is the label (ticker.css .lq-tick).
               Call it again whenever the label's text or the box's width changes. */

export const SPEED = 95;     // px per second, as Trip Sheet's fare ticker
const REST = 900;            // ms resting at each end

const running = new WeakMap();   // label -> its animation

export function tick(box) {
  const label = box?.firstElementChild;
  if (!label) return;
  box.classList.add('lq-tick');
  running.get(label)?.cancel();
  running.delete(label);
  box.classList.remove('is-ticking');
  const over = Math.ceil(box.scrollWidth - box.clientWidth);   // the box overflows by this much
  if (over <= 2 || !label.animate || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const glide = (over / SPEED) * 1000;
  const total = REST + glide;   // one way: rest at the start, then glide; alternate brings it back the same way
  box.classList.add('is-ticking');
  running.set(label, label.animate([
    { transform: 'none', offset: 0 },
    { transform: 'none', offset: REST / total, easing: 'ease-in-out' },
    { transform: `translateX(${-over}px)`, offset: 1 },
  ], { duration: total, iterations: Infinity, direction: 'alternate' }));
}
