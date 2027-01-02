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
 *   - Swap and buy/sell: on Android they open right where the person is, in the app (Madden, Dec 27: "I want to click the swap
 *     and have it come up where I am"). A partner's own checkout (an outside site) still opens in a browser tab, by the link rules
 *     in shop-native.js. On Apple they stay off with the wallet.
 *   - Test shop (Madden, Dec 27: "enable sandbox checkouts in the android app plus Solana devnet checkouts", then "replace the
 *     regular checkout button with the demo flow"): while live checkout is off and the owner has the test shop on at
 *     admin.giddys.ca/test-shop, the shop's own Checkout says Demo checkout and no real money moves (Square sandbox cards, Solana
 *     devnet tokens). Android only, with token checkout.
 *   - Side panel (Madden, Dec 27: "let's build it"): the account picture in the header opens Liquidity's side panel (account,
 *     blog posts, the Giddy's pages, Settings) in place of the old menu (native/app-panel.js, liquidity/side-panel/). Android only for now
 *     (Madden, Dec 27: "Android app only for now"); the website keeps its menu. Turn it off here to go back to the account pill that
 *     opens the Points tab.
 *     Its account parts (Madden, Dec 27: points "more similar to blinko than trip sheet"): Blinko's leaderboard switch, Change my name
 *     and Link another app at the top of the left panel (the Giddy's page links are gone from it), the wallet options, Share my rank
 *     and Delete account in Settings with the Pulse box under them, email sign-in, and the account picture and name in the header.
 *   - Daily Wheel (Madden, Dec 28-29: once a day on app open for account holders, only at safe times): native/daily-wheel.js opens
 *     the shared wheel (liquidity/wheel/) in a shop sheet. Points only and free, so both stores. Off here to drop it.
 *   - Intro video (Madden, Dec 29: his splash video, "the long one in for now"): native/intro-video.js plays
 *     native/media/giddys-shop-intro.mp4 once per app launch after the system's icon screen; a tap skips it. Android only for
 *     now: it hasn't been tried in the Apple web view, which needs its own settings to play video with sound by itself.
 *   - Bell (Madden, Dec 30: "Start the bell build"): a bell in every tab's header with a count, and the list it opens
 *     (liquidity/notify/, native/notices-app.js). First notice: the daily spin. It never opens by itself. Off here to drop it.
 */
'use strict';

const FEATURES = Object.freeze({
  android: Object.freeze({
    wallet: true, redeem: true, tokenCheckout: true, swapInApp: true, banxaInApp: true, testShop: true,
    sidePanel: true, dailyWheel: true, introVideo: true, bell: true, appLock: true,
  }),
  ios: Object.freeze({
    wallet: false, redeem: false, tokenCheckout: false, swapInApp: false, banxaInApp: false, testShop: false,
    sidePanel: false, dailyWheel: true, introVideo: false, bell: true, appLock: false,
  }),
});

module.exports = FEATURES;
