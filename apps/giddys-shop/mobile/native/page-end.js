// Giddy's Shop app: the last script on every page (build-www.js puts it, then the #lq-page-end mark, before </body>).
// The page's first frame waits for that mark (<link rel="expect" ... blocking="render"> in <head>), so whatever is done here is in
// the first frame: the lower nav's Points and Blinko buttons and its lit tab (native/shop-native.js), the header tools and the
// wallet chip (liquidity/header-tools.js, liquidity/wallet/wallet-status.js, just before this file) and the Demo mode tab
// (liquidity/demo-tab.js). Nothing pops in after the page shows, and the page turn (liquidity/page-turn.css) has the whole page.
(function (root) {
  'use strict';
  if (root.GiddysShopNative && root.GiddysShopNative.ready) root.GiddysShopNative.ready();
})(window);
