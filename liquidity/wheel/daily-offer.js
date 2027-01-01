/* Liquidity daily wheel offer: decides WHEN a host app shows its once-a-day wheel; the host decides HOW (its own modal, in its own
   theme). Shared by the Giddy's Shop app and Giddy's Blinko (Madden, Dec 28-29: once a day on app open for account holders, never
   during a game, only at safe times). No libraries.

     LiquidityDailyWheel.offer({
       load:   () => Promise<wheel>,   // the engine's GET /v1/wheel for this player
       isSafe: () => boolean,          // optional: false while a game round or a checkout is on screen (then nothing opens)
       open:   (wheel) => {},          // the host opens its modal with LiquidityWheelPlay inside
       key:    'lq:wheel:offered',     // where this device remembers the day it last offered
     }) -> Promise<boolean>            // true when it opened

   Call it only at safe points: app open on a home or menu screen, coming back to the app, and after a round ends. It opens at most
   once per wheel day (the engine's resetsAt names the day, so every app agrees), only when the engine says canSpin (an account
   holder with today's spin waiting), and never when isSafe() says no.
   It also stays shut when the account ticked "Don't remind me" (liquidity/wheel/daily-remind.js, Dec 31; the host loads that file
   first, and without it nothing is held back). The spin itself still waits under the bell. */
(function (root) {
  'use strict';
  if (root.LiquidityDailyWheel) return;
  var store = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  var busy = false;
  function offer(o) {
    var key = o.key || 'lq:wheel:offered';
    if (busy || (o.isSafe && !o.isSafe())) return Promise.resolve(false);
    busy = true;
    return Promise.resolve().then(o.load).then(function (w) {
      busy = false;
      if (!w || !w.enabled || !w.canSpin || !w.resetsAt) return false;
      if (root.LiquidityWheelRemind && !root.LiquidityWheelRemind.wanted(w)) return false;   // "Don't remind me"
      if (store.get(key) === w.resetsAt) return false;             // already offered for this wheel day
      if (o.isSafe && !o.isSafe()) return false;                    // a round started while the engine answered
      store.set(key, w.resetsAt);
      o.open(w);
      return true;
    }, function () { busy = false; return false; });                // offline or a guest: nothing opens
  }
  root.LiquidityDailyWheel = { offer: offer };
})(window);
