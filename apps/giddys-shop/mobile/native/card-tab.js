/**
 * Giddy's Shop Android app: the checkout's card step, in a browser tab. Loaded in the <head> of every page the app copies,
 * after native/sign-in-return.js (build-www.js). The website never loads it.
 *
 * Why: Google Pay on the web refuses to run inside an app's own web view. In the app it jumped out to a browser tab half way
 * and stopped with Google's OR_BIBED_21, "it opened outside the app that you started in" (Madden, Dec 27).
 *
 * How:
 *   1. This script sets window.GIDDYS_APP_CARD_TAB. The store's card step (liquidity/store/pay-card.js) then hands the cart to
 *      the server and calls open() with the page that pays: https://shop.giddys.ca/app-pay?h=<key> (apps/giddys-shop/site/).
 *   2. That page opens in a browser tab (Capacitor's Browser), where Square's card form and Google Pay run as on the website.
 *   3. Paid: the page opens https://shop.giddys.ca/app-paid?order=<id> with an intent: link; Android brings the app back
 *      (AndroidManifest.xml claims /app-paid) and this script closes the tab.
 *   4. The checkout, still open under the tab, asks the server for the order's status and shows it once it's paid. Nothing the
 *      tab or the return address says is taken as payment.
 *
 * Only the one page is ever opened, and only an order id is read from the way back.
 * Exports window.GiddysShopCardTab (for the tests).
 */
(function (root) {
  'use strict';

  const app = root.GiddysShopApp;
  const cap = root.Capacitor;
  if (!app || !cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;   // a plain browser: the card form as on the website
  if (cap.getPlatform() !== 'android' || app.platform !== 'android') return;      // Android build only

  const PAY_PAGE = /^https:\/\/shop\.giddys\.ca\/app-pay\?h=[0-9a-f-]{36}$/;
  const RETURN_HOST = 'shop.giddys.ca';
  const RETURN_PATH = /^\/app-paid\/?$/;
  const plugins = cap.Plugins || {};

  /** The order id in the address the app was opened with, or null when it isn't the card step's way back. */
  function paidOrder(href) {
    let url;
    try { url = new URL(String(href)); } catch (e) { return null; }
    if (url.protocol !== 'https:' || url.hostname !== RETURN_HOST || !RETURN_PATH.test(url.pathname)) return null;
    const id = url.searchParams.get('order') || '';
    return /^[0-9a-f-]{36}$/.test(id) ? id : null;
  }

  function open(url) {
    if (!PAY_PAGE.test(String(url)) || !plugins.Browser) throw new Error('The secure payment page could not open. Please try again.');
    plugins.Browser.open({ url: String(url) }).catch(() => {});
  }

  function take(href) {
    if (!paidOrder(href)) return false;
    if (plugins.Browser) Promise.resolve().then(() => plugins.Browser.close()).catch(() => {});   // the tab, if still open
    return true;
  }

  root.GIDDYS_APP_CARD_TAB = Object.freeze({ open });
  if (plugins.App) {
    try { plugins.App.addListener('appUrlOpen', (e) => take(e && e.url)); } catch (e) { /* no App plugin */ }
  }

  root.GiddysShopCardTab = Object.freeze({ paidOrder, take });
})(window);
