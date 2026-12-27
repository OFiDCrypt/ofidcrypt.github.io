/**
 * Giddy's Shop app only: tells the shared side panel (liquidity/side-panel/giddys-panel.js) about the app. build-www.js loads it in
 * every page's <head> after native/shop-native.js, where native/features.js turns sidePanel on. Everything the panel shows and does is
 * the website's shared code; this file only holds what differs in the app (Madden: web and app share one code path, with the app's
 * differences in small, labelled modules):
 *   - leavesApp: a link that opens in the phone's browser gets a small arrow (the app's link rules, GiddysShopNative.route)
 *   - help: privacy policy, contact and account deletion under Help in Settings (Google Play: account deletion reachable in the app)
 *   - version and name: "Giddy's Shop 1.0.8" in the panel's footer (version.json, written into native/platform.js)
 *   - blogBrand: the Read section opens on Giddy's posts
 * The Android Back button closing an open panel first is in native/shop-native.js (its one Back handler).
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, native = root.GiddysShopNative;
  if (!app || !native) return;   // not the app, or the link rules didn't load: the panel keeps its website behaviour
  root.LiquiditySidePanelHost = Object.freeze({
    leavesApp(href) { const r = native.route(href); return !!(r && r.browser && !r.inApp); },
    help: (native.appLinks || []).filter(([text]) => text !== 'Privacy policy' && text !== 'Contact us')   // those two are in the shared list
      .map(([text, href]) => ({ text, href })),
    version: app.version || '',
    name: 'Giddy\u2019s Shop',
    blogBrand: 'giddys',
  });
})(window);
