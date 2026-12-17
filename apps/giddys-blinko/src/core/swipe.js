/**
 * SWIPE: tells a sideways drag from a tap. Screens that browse pages (the character select, the help guide) share it:
 * call start(x) when a touch begins and end(x) when it ends; end() answers 1 (swiped left: next), -1 (swiped right: previous) or 0 (not a swipe).
 */
(function (GB) {
  'use strict';

  class Swipe {
    constructor(minPx = 40) { this.minPx = minPx; this.from = null; }

    start(x) { this.from = x; }

    end(x) {
      if (this.from === null) return 0;
      const dx = x - this.from;
      this.from = null;
      if (Math.abs(dx) < this.minPx) return 0;
      return dx < 0 ? 1 : -1;
    }
  }

  GB.Swipe = Swipe;
})(globalThis.GBlinko = globalThis.GBlinko || {});
