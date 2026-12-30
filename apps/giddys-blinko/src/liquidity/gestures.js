/**
 * LIQUIDITY GESTURES: tell a tap from a swipe or a scroll the same way in every Liquidity UI app (Tokin, Dec 30: on the card collection's
 * pages, "the rejections or input on touch for a card or locked card doesn't first trigger before the scroll input"). Knows nothing about any
 * one app or engine: give it the points, it says whether the touch was a tap.
 *
 *   const t = LiquidityGestures.tap({ slop: 10 })   slop: how far a finger may wander (in the units you pass) and still tap
 *   t.down(x, y, id, target)   a finger went down on `target` (anything: the thing that would react to the tap)
 *   t.move(x, y, id)           the finger moved (pass every move, not only the ones over the target)
 *   t.cancel()                 the touch became something else (a page turned, a hold fired): no tap this time
 *   t.up(x, y, id, target)     -> true only for a tap: the same finger, lifted on the same target it went down on, never further than slop
 *                              from where it started at any point on the way
 *
 * Why: a swipe across a row of cards lifts over a card it never started on, and a finger that slides out and back ends where it began.
 * Checking only the lift point fired those as taps (a locked card shook, a card opened) before the page turned.
 */
(function (root) {
  'use strict';

  function tap({ slop = 10 } = {}) {
    let s = null;   // the touch in progress: { x, y, id, target, far, off }
    const same = (a, b) => a == null || b == null || a === b;
    return {
      down(x, y, id, target) { s = { x, y, id, target, far: 0, off: false }; },
      move(x, y, id) { if (s && same(id, s.id)) s.far = Math.max(s.far, Math.hypot(x - s.x, y - s.y)); },
      cancel() { if (s) s.off = true; },
      up(x, y, id, target) {
        const g = s; s = null;
        if (!g || g.off || !same(id, g.id) || (target !== undefined && target !== g.target)) return false;
        return Math.max(g.far, Math.hypot(x - g.x, y - g.y)) <= slop;
      },
      active: () => !!s,
    };
  }

  root.LiquidityGestures = { tap };
})(typeof globalThis !== 'undefined' ? globalThis : this);
