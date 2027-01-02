/* Liquidity app lock: the one call a page makes before it sends, swaps or pays.

     await appLockOk('Send 5 GIDDY')  -> true to go on, false when the person cancelled the phone's prompt

   The lock itself is a host plug-in, window.LiquidityAppLock (the Giddy's Shop app: native/app-lock.js, fingerprint, face or the
   phone's PIN, when Settings turns it on). Where no host provides one (the website, or an app built without it) this answers
   true at once, so every page works as before. Swapping the lock for another means changing the host plug-in, never the pages.
   No libraries. */

export function appLockOk(reason) {
  const lock = globalThis.LiquidityAppLock;
  if (!lock || typeof lock.confirm !== 'function') return Promise.resolve(true);
  return Promise.resolve(lock.confirm(reason)).then((ok) => ok !== false, () => false);
}
