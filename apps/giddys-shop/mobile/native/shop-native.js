/**
 * Giddy's Shop inside the iOS and Android apps only (never the website). build-www.js loads it in the <head> of every page it copies,
 * after Capacitor's runtime and native/platform.js, and before the page's own scripts. The pages themselves are not changed.
 *
 * What it does:
 *   - Links: a link to a page the app carries (shop, wallet, redeem, Cash Wheel -> Points, giddys.ca/blinko -> the Blinko tab) opens
 *     that page inside the app.
 *     A link to a page the app shows as a drawer instead (DRAWERS: a token's Details -> the token drawer) opens that drawer.
 *     Every other web link, and every page this platform leaves out, opens in the phone's browser (@capacitor/browser).
 *     A link to the game itself (https://blinko.giddys.ca/) goes to native/blinko-handoff.js: the Blinko app when it is on the phone
 *     (asked once), signed in to the shop's account (Madden, Dec 29). The Blinko tab's Play Blinko is such a link.
 *   - The lower nav: the site's own .tabs bar, with the Cash Wheel button turned into Points (a trophy), the game button opening
 *     the Blinko tab (blinko.html, whose Play Blinko button starts the game), and buttons for pages this platform leaves out taken off.
 *   - Swap and buy/sell (Banxa): where the platform's row turns them off (Apple), openSwap and openOnOffRampModal open the wallet
 *     site in the browser. Where it turns them on (Android), the page's own sheets open in the app.
 *   - Apple build: token checkout is off, so Checkout opens the shop on giddys.ca in the browser.
 *   - Android back button: closes an open side panel first, then back a page, or close the app on the first page.
 *   - A light haptic tap on the lower nav and on Add to cart, and a Share button on each product.
 *
 * window.GiddysShopApp comes from native/platform.js (written by build-www.js from native/features.js). If the phone says it is a
 * different platform than the one the copy was built for, everything optional stays off.
 */
(function (root) {
  'use strict';

  const app = root.GiddysShopApp;
  const cap = root.Capacitor;
  if (!app || !cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;   // a plain browser: nothing to do

  // The website's footer links that an app still needs (Google Play: privacy policy and account deletion reachable in the app)
  const APP_LINKS = Object.freeze([
    ['Privacy policy', 'https://www.ofidcrypt.com/docs/privacy-policy'],
    ['Contact us', 'mailto:hello@giddys.ca'],
    ['Delete my account', 'mailto:hello@giddys.ca?subject=' + encodeURIComponent('Delete my Giddy\u2019s Shop account')],
  ]);
  const OFF = Object.freeze({ wallet: false, redeem: false, tokenCheckout: false, swapInApp: false, banxaInApp: false, testShop: false });
  const features = cap.getPlatform() === app.platform ? app.features : OFF;
  const plugins = cap.Plugins || {};
  const WALLET_SITE = 'https://wallet.giddys.ca/';
  const SHOP_SITE = 'https://shop.giddys.ca/';

  // Pages the app carries, by the addresses the site links to them with. Each maps to its file in www/ and the feature it needs.
  const PAGES = [
    { hosts: ['shop.giddys.ca'], paths: ['/', '/index.html', '/shop', '/shop.html'], file: '/shop.html' },
    { hosts: ['giddys.ca', 'www.giddys.ca'], paths: ['/shop', '/shop.html'], file: '/shop.html' },
    { hosts: ['wallet.giddys.ca'], paths: ['/', '/index.html'], file: '/wallet.html', needs: 'wallet' },
    { hosts: ['giddys.ca', 'www.giddys.ca', 'www.ofidcrypt.com'], paths: ['/wallet', '/wallet.html'], file: '/wallet.html', needs: 'wallet' },
    { hosts: ['giddys.ca', 'www.giddys.ca'], paths: ['/redeem', '/redeem.html'], file: '/redeem.html', needs: 'redeem' },
    { hosts: ['giddys.ca', 'www.giddys.ca'], paths: ['/cashlinks', '/cashlinks.html'], file: '/points.html' },
    { hosts: ['giddys.ca', 'www.giddys.ca'], paths: ['/blinko', '/blinko.html'], file: '/blinko.html' },   // the game itself (blinko.giddys.ca) is not
  ];
  // Pages the app shows as a drawer in place of the website's page, so the app never shows a wrapped web page (Madden, Dec 27).
  // Each opens a drawer that the page itself provides (website code, shared with the site), from the link's own card:
  //   token: a token's Details (/tokens#expb on a wallet card) -> window.LiquidityTokenDrawer (liquidity/wallet/token-drawer.js)
  // If the page has no such drawer (an older page), the website's page opens in the browser as before.
  // This table and its handler below are the only place the app decides this; the drawers themselves live with the site.
  const DRAWERS = [
    { hosts: ['giddys.ca', 'www.giddys.ca', 'www.ofidcrypt.com'], paths: ['/tokens', '/tokens.html'], drawer: 'token',
      from: '.tcard', site: 'https://giddys.ca/tokens',
      open: (card) => { if (!root.LiquidityTokenDrawer) return false; root.LiquidityTokenDrawer.open(card); return true; } },
  ];

  // The app's own address: https://localhost (Android) or capacitor://localhost (iOS). Compared by scheme and host, because
  // a custom scheme like capacitor: has no origin in the URL standard.
  const HERE = root.location.protocol + '//' + root.location.host;
  const where = url => url.protocol + '//' + url.host;

  /** The drawer the app shows for a link, or null. A site-relative link (/tokens#expb) counts as the site's. */
  function drawerOf(url) {
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const sitePath = where(url) === HERE;   // /tokens#expb inside the app's copy of a page
    return DRAWERS.find(d => (sitePath || d.hosts.includes(url.hostname)) && d.paths.includes(path)) || null;
  }

  /** The page the app carries for a link, or null. */
  function pageOf(url) {
    if (where(url) === HERE) return PAGES.find(p => p.file === url.pathname) || null;
    const path = url.pathname.replace(/\/+$/, '') || '/';
    return PAGES.find(p => p.hosts.includes(url.hostname) && p.paths.includes(path)) || null;
  }

  /**
   * Where a link goes in the app: { inApp: '/file.html...' }, { browser: url }, { hidden: true } for a page this platform
   * leaves out (its links come off; a tap that still reaches one opens the shop site), or null to leave it to the page.
   */
  function route(href) {
    let url;
    try { url = new URL(href, root.location.href); } catch (e) { return null; }
    const page = pageOf(url);
    if (page && page.needs && !features[page.needs]) return { hidden: true, browser: SHOP_SITE };
    const drawer = (url.protocol === 'https:' || url.protocol === 'http:' || where(url) === HERE) ? drawerOf(url) : null;   // iOS: capacitor:
    if (drawer) return { drawer: drawer.drawer, browser: drawer.site + url.hash };
    if (where(url) === HERE) return null;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;   // mailto:, tel: and the like: the phone handles them
    if (page) return { inApp: page.file + url.search + url.hash };
    if (handoff() && handoff().isGame(url.href)) return { blinko: url.href, browser: url.href };   // the game: native/blinko-handoff.js
    return { browser: url.href };
  }
  const isHere = r => !!(r && r.inApp && r.inApp.split(/[?#]/)[0] === root.location.pathname);

  // The game's way in (native/blinko-handoff.js, loaded after this file): read when a link is tapped, so the order doesn't matter
  const handoff = () => root.GiddysBlinkoHandoff || null;
  function openGame(url) { if (handoff()) handoff().open(url); else openInBrowser(url); }

  function openInBrowser(url) {
    if (plugins.Browser) plugins.Browser.open({ url }).catch(() => {});
  }
  function tap() {
    if (plugins.Haptics) plugins.Haptics.impact({ style: 'LIGHT' }).catch(() => {});
  }

  // Links, including the ones the page adds later: one listener for the whole page, before the page's own.
  root.document.addEventListener('click', (ev) => {
    const a = ev.target.closest && ev.target.closest('a[href]');
    if (!a) return;
    const r = route(a.getAttribute('href'));
    if (!r) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (a.closest('.tabs')) tap();
    if (r.drawer) {   // the drawer the page provides, from the link's own card; the website's page if there is none
      const d = DRAWERS.find(x => x.drawer === r.drawer);
      const card = d && a.closest(d.from);
      if (card && d.open(card)) return;
      openInBrowser(r.browser);
      return;
    }
    if (r.inApp) root.location.assign(r.inApp); else if (r.blinko) openGame(r.blinko); else openInBrowser(r.browser);
  }, true);

  // window.open from a page goes through the same rules.
  const pageOpen = root.open && root.open.bind(root);
  root.open = function (href, target, opts) {
    const r = href ? route(String(href)) : null;
    if (r && r.inApp) { root.location.assign(r.inApp); return null; }
    if (r && r.blinko) { openGame(r.blinko); return null; }
    if (r && r.browser) { openInBrowser(r.browser); return null; }
    return pageOpen ? pageOpen(href, target, opts) : null;
  };

  // Swap and buy/sell, where this platform turns them off, open the wallet site in the browser. The page sets these functions
  // later; whatever it sets is kept aside. Where they are on, nothing is changed and the page's own sheets open.
  function sendToBrowser(name, on) {
    if (on) return;
    Object.defineProperty(root, name, {
      configurable: true,
      get: () => function () { openInBrowser(WALLET_SITE); },
      set: () => {},   // the page's own assignment is ignored, so it doesn't fail
    });
  }
  sendToBrowser('openSwap', features.swapInApp);
  sendToBrowser('openOnOffRampModal', features.banxaInApp);

  let ready = false;
  function onReady() {
    if (ready) return;   // once: at the page's end (native/page-end.js, before its first frame) or at DOMContentLoaded
    ready = true;
    const doc = root.document;
    // Lower nav: Cash Wheel becomes Points, the game button opens the Blinko tab (the game starts from its Play Blinko button,
    // Madden, Dec 27); buttons for pages this platform leaves out come off.
    doc.querySelectorAll('.tabs a[href]').forEach((a) => {
      if (/^https:\/\/blinko\.giddys\.ca\/?$/.test(a.getAttribute('href'))) a.setAttribute('href', '/blinko.html');
      if (/\/cashlinks(\.html)?$/.test(a.getAttribute('href'))) {
        a.setAttribute('href', '/points.html');
        a.setAttribute('aria-label', 'Points and leaderboards');
        a.setAttribute('title', 'Points and leaderboards');   // a trophy (Madden, Dec 26)
        a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/></svg>';
      }
      const r = route(a.getAttribute('href'));
      if (isHere(r) || (!r && a.getAttribute('href') === root.location.pathname)) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    // Links to pages this platform leaves out (the wallet button, "Redeem a gift" on the Apple build) come off.
    doc.querySelectorAll('a[href]').forEach((a) => { const r = route(a.getAttribute('href')); if (r && r.hidden) a.remove(); });

    // Apple build: no token checkout in the app. Checkout opens the shop on giddys.ca.
    const toCheckout = doc.getElementById('toCheckout');
    if (toCheckout && !features.tokenCheckout) {
      toCheckout.textContent = 'Check out on giddys.ca';
      toCheckout.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopImmediatePropagation(); openInBrowser(SHOP_SITE); }, true);
    }

    // The links a website keeps in its footer (the app has no footer, and no menu: its header has the account button, core.js):
    // privacy policy, contact and account deletion, under the panel on the Points tab, where the account lives (Google Play
    // needs account deletion reachable in the app).
    const board = doc.getElementById('points');
    if (board && root.location.pathname === '/points.html' && !doc.querySelector('[data-app-legal]')) {
      const row = doc.createElement('p');
      row.className = 'note app-legal';
      row.dataset.appLegal = '';
      APP_LINKS.forEach(([text, href], i) => {
        if (i) row.append(' \u00b7 ');
        const a = doc.createElement('a');
        a.href = href; a.textContent = text;
        row.appendChild(a);
      });
      (board.parentElement.querySelector(':scope > .note') || board).after(row);
    }

    // Product sheet: a tap on Add to cart, and a Share button beside it.
    const add = doc.getElementById('pAdd');
    if (add) {
      add.addEventListener('click', tap);
      if (plugins.Share && !doc.getElementById('pShare')) {
        const share = doc.createElement('button');
        share.type = 'button';
        share.id = 'pShare';
        share.className = 'btn';
        share.textContent = 'Share';
        share.addEventListener('click', () => {
          const name = (doc.getElementById('pH') || {}).textContent || 'Giddy\u2019s Shop';
          plugins.Share.share({ title: name, text: name + ' at Giddy\u2019s Shop', url: SHOP_SITE }).catch(() => {});
        });
        add.insertAdjacentElement('afterend', share);
      }
    }
  }
  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', onReady); else onReady();

  // Android back button: one page back, or close the app from the first page.
  if (plugins.App && cap.getPlatform() === 'android') {
    plugins.App.addListener('backButton', ({ canGoBack }) => {
      if (handoff() && handoff().isAsking()) { root.dispatchEvent(new root.Event('blinko-handoff-close')); return; }   // the Blinko app question closes first
      if (root.LiquiditySidePanel && root.LiquiditySidePanel.closeAny()) return;   // an open side panel closes first (liquidity/side-panel/)
      if (canGoBack) root.history.back(); else plugins.App.exitApp();
    });
  }

  root.GiddysShopNative = Object.freeze({ route, openGame, features, appLinks: APP_LINKS, ready: onReady });   // appLinks: also under Help in the side panel (native/app-panel.js); ready: native/page-end.js
})(window);
