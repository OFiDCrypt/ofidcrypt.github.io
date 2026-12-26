/**
 * Giddy's Shop app: what each store's build turns on. This is the one place the per-platform choices live.
 *
 * build-www.js reads this table (node), picks the row for --platform, and writes it into www/native/platform.js for the app.
 * The app itself never loads this file. Pages that a row turns off are left out of that platform's copy entirely.
 *
 * Why the rows differ (store rules check, Dec 26, 2026):
 *   - Apple takes wallet apps only from organisations. OFiDCrypt is a sole proprietorship, so the Apple build hides the wallet,
 *     gift-code Redeem and token checkout (its checkout opens giddys.ca in the browser). Once OFiDCrypt incorporates,
 *     turn these on in the ios row and rebuild.
 *   - Google allows a non-custodial wallet with its Financial features declaration, so the Android build shows all of it.
 *   - Swap and Banxa open in the browser on both, never inside the app.
 */
'use strict';

const FEATURES = Object.freeze({
  android: Object.freeze({ wallet: true, redeem: true, tokenCheckout: true, swapInApp: false, banxaInApp: false }),
  ios: Object.freeze({ wallet: false, redeem: false, tokenCheckout: false, swapInApp: false, banxaInApp: false }),
});

module.exports = FEATURES;
