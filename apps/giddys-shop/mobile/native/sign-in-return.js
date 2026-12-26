/**
 * Giddy's Shop Android app: Google (and later Apple) sign-in through Privy. Loaded in the <head> of every page the app copies,
 * after native/shop-native.js (build-www.js). The website never loads it.
 *
 * Why: Google refuses to sign in inside an app's own web view (its "disallowed_useragent" rule), and Privy's web sign-in sends
 * people back to the page they started on, which in the app is https://localhost/... . The phone's browser can't open that, so
 * the sign-in never came back to the app.
 *
 * How (Privy's own Capacitor recipe, docs.privy.io/recipes/capacitor-oauth):
 *   1. This script sets window.GIDDYS_APP_SIGN_IN.returnUrl, which the Privy plug-in (plugins/privy/privy-sign-in.js) uses as
 *      Privy's return address in place of the page's own: https://shop.giddys.ca/app-signin.
 *   2. Google's sign-in page opens in a browser tab, not the web view (SignInTabPlugin.java).
 *   3. Privy sends the tab to https://shop.giddys.ca/app-signin?privy_oauth_code=...&privy_oauth_state=...&privy_oauth_provider=...
 *      Android opens the app with that address (an App Link: AndroidManifest.xml and shop.giddys.ca/.well-known/assetlinks.json),
 *      or the page there hands it over with an intent: link (apps/giddys-shop/site/app-signin/, on the website).
 *   4. Here the app takes Privy's values and reopens the page the sign-in started on with them in its address. The Privy plug-in
 *      finishes the sign-in as it does on the website, with the secret it kept in this web view when the sign-in started.
 *
 * Only Privy's own values are taken from the address, each sign-in is finished once, and nothing is kept but the page name.
 * Exports window.GiddysShopSignIn (for the tests).
 */
(function (root) {
  'use strict';

  const app = root.GiddysShopApp;
  const cap = root.Capacitor;
  if (!app || !cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;          // a plain browser: nothing to do
  if (cap.getPlatform() !== 'android' || app.platform !== 'android' || !app.features.wallet) return;   // Android build only

  const RETURN_URL = 'https://shop.giddys.ca/app-signin';   // listed in Privy's dashboard (Allowed OAuth redirect URLs), exactly
  const RETURN_HOST = 'shop.giddys.ca';
  const RETURN_PATH = /^\/app-signin\/?$/;
  const PRIVY_KEYS = ['privy_oauth_code', 'privy_oauth_state', 'privy_oauth_provider', 'privy_oauth_error'];
  const VALUE = /^[\x21-\x7e]{1,2048}$/;   // any printable value Privy sends (re-encoded below), nothing else
  // The app's pages a sign-in can start on (the wallet module runs on these); anything else goes back to the wallet.
  const PAGES = ['/wallet.html', '/shop.html', '/redeem.html', '/points.html'];
  const PAGE_KEY = 'giddys-shop:sign-in-page';   // sessionStorage: the last app page shown
  const USED_KEY = 'giddys-shop:sign-in-used';   // sessionStorage: sign-ins already finished (by their state value)

  root.GIDDYS_APP_SIGN_IN = Object.freeze({ returnUrl: RETURN_URL });

  const plugins = cap.Plugins || {};
  const store = (() => { try { return root.sessionStorage; } catch (e) { return null; } })();
  const get = (k) => { try { return store ? store.getItem(k) : null; } catch (e) { return null; } };
  const set = (k, v) => { try { if (store) store.setItem(k, v); } catch (e) { /* fine */ } };

  // Remember the page being shown, so the sign-in comes back to it. A page opened with Privy's values (the way back) isn't new.
  const here = root.location.pathname;
  if (PAGES.includes(here) && !/[?&]privy_oauth_/.test(root.location.search || '')) set(PAGE_KEY, here);

  /** Privy's values in an address the app was opened with, as a query string, or null when it isn't the sign-in return. */
  function signInResult(href) {
    let url;
    try { url = new URL(String(href)); } catch (e) { return null; }
    if (url.protocol !== 'https:' || url.hostname !== RETURN_HOST || !RETURN_PATH.test(url.pathname)) return null;
    const keep = new URLSearchParams();
    PRIVY_KEYS.forEach((k) => { const v = url.searchParams.get(k); if (v && VALUE.test(v)) keep.set(k, v); });
    if (!keep.has('privy_oauth_code') && !keep.has('privy_oauth_error')) return null;
    return keep;
  }

  function used(tag) { return (get(USED_KEY) || '').split(',').includes(tag); }
  function markUsed(tag) { set(USED_KEY, (get(USED_KEY) || '').split(',').filter(Boolean).slice(-9).concat(tag).join(',')); }

  /** Finishes a sign-in the app was opened with: back to the page it started on, with Privy's values. */
  function take(href) {
    const r = signInResult(href);
    if (!r) return false;
    const tag = r.get('privy_oauth_state') || r.get('privy_oauth_code') || r.get('privy_oauth_error');
    if (used(tag)) return false;   // getLaunchUrl() repeats the address the app was started with on every page
    markUsed(tag);
    if (plugins.Browser) Promise.resolve().then(() => plugins.Browser.close()).catch(() => {});   // a tab left open, if any
    if (!r.has('privy_oauth_code')) return true;   // cancelled or refused at Google: stay where the sign-in started
    const page = PAGES.includes(get(PAGE_KEY)) ? get(PAGE_KEY) : '/wallet.html';
    root.location.replace(page + '?' + r.toString());
    return true;
  }

  if (plugins.App) {
    // The app was open in the background (the usual case): Android hands it the address.
    try { plugins.App.addListener('appUrlOpen', (e) => take(e && e.url)); } catch (e) { /* no App plugin */ }
    // Android had closed the app while the browser tab was open: the address started it.
    try { Promise.resolve(plugins.App.getLaunchUrl()).then((r) => take(r && r.url)).catch(() => {}); } catch (e) { /* fine */ }
  }

  root.GiddysShopSignIn = Object.freeze({ returnUrl: RETURN_URL, signInResult, take });
})(window);
