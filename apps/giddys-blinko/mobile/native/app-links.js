/**
 * Giddy's Blinko inside the Android app (and the iOS app once it has Associated Domains): a link to https://blinko.giddys.ca/ that
 * the phone opens in this app (an Android App Link, AndroidManifest.xml) brings its #signin=<code> or #link=<token> to the game,
 * as the website reads them from its own address (src/core/linkHash.js, loaded before this file).
 *   - Trip Sheet's "Open in browser": #signin=<6-character sign-in code> signs a guest or an empty Blinko in to Trip Sheet's account.
 *   - Trip Sheet's "Link Giddy's Blinko": #link=<token> joins after the player sees both accounts and confirms.
 * Only https://blinko.giddys.ca/ addresses are read, and only the two hand-offs, each checked against the game's own patterns.
 * Nothing is saved. The address that started the app (getLaunchUrl) and later ones while it runs (appUrlOpen) are both read.
 */
(function (root) {
  'use strict';
  const cap = root.Capacitor;
  const isNative = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const register = root.capacitorExports && root.capacitorExports.registerPlugin;
  if (!isNative || typeof register !== 'function') return;
  const App = register('App');
  const HOST = 'blinko.giddys.ca';

  /** The hand-off in an address, or null: { signin } or { link }. Exported for the tests. */
  function handOff(url) {
    let u; try { u = new URL(String(url || '')); } catch (e) { return null; }
    if (u.protocol !== 'https:' || u.hostname !== HOST) return null;
    const parts = u.hash.replace(/^#/, '').split('&');
    const get = k => { const p = parts.find(x => x.indexOf(k + '=') === 0); if (p === undefined) return null; try { return decodeURIComponent(p.slice(k.length + 1)); } catch (e) { return null; } };
    const LH = root.GBlinko && root.GBlinko.LinkHash;
    const code = get('signin'), token = get('link');
    if (code && LH && LH.SIGN_IN.test(code)) return { signin: code };
    if (token && LH && LH.TOKEN.test(token)) return { link: token };
    return null;
  }
  const seen = new Set();
  function take(url) {
    const h = handOff(url), LH = root.GBlinko && root.GBlinko.LinkHash;
    if (!h || !LH) return;
    const key = h.signin || h.link;
    if (seen.has(key)) return;   // the launch address and its appUrlOpen can both arrive
    seen.add(key);
    if (h.signin) LH.offerSignIn(h.signin); else LH.offer(h.link);
  }
  try { App.getLaunchUrl().then(r => take(r && r.url)).catch(() => {}); } catch (e) { /* no App plugin in this build */ }
  try { App.addListener('appUrlOpen', e => take(e && e.url)); } catch (e) { /* no App plugin in this build */ }
  root.BlinkoAppLinks = { handOff };
})(window);
