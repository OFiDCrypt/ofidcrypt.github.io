/**
 * Giddy's Blinko inside the Android app (and the iOS app once it has Associated Domains): a link to https://blinko.giddys.ca/ that
 * the phone opens in this app (an Android App Link, AndroidManifest.xml) brings its #signin=<code> or #link=<token> to the game,
 * as the website reads them from its own address (src/core/linkHash.js, loaded before this file).
 *   - Trip Sheet's "Open in browser": #signin=<6-character sign-in code> signs a guest or an empty Blinko in to Trip Sheet's account.
 *   - Trip Sheet's "Link Giddy's Blinko": #link=<token> joins after the player sees both accounts and confirms.
 *   - Giddy's Shop's Play Blinko (Dec 29): #signin=<code>&from=giddys-shop&acct=<player id>, opened in this app by name when it is installed.
 *     from and acct are passed on with the code (src/core/linkHash.js: the words name the shop; a Blinko already on that account stays quiet).
 * Only https://blinko.giddys.ca/ addresses are read, and only the two hand-offs, each checked against the game's own patterns.
 * Nothing is saved. The address that started the app (getLaunchUrl) and later ones while it runs (appUrlOpen) are both read.
 * Dec 25: a wallet app (Phantom, Solflare) coming back after linking or Return to vault (testers) also arrives here, as
 * https://blinko.giddys.ca/?<the wallet's answer>; it is kept for the game (takeWalletAnswer) and announced ('blinko-wallet-answer'). The answer
 * is sealed for the game's one-time key, so only the step the player started can open it (src/walletDeeplink.js).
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
    const get = k => {
      const p = parts.find(x => x.indexOf(k + '=') === 0);
      if (p === undefined) return null;
      try { return decodeURIComponent(p.slice(k.length + 1)); } catch (e) { return null; }
    };
    const LH = root.GBlinko && root.GBlinko.LinkHash;
    const code = get('signin'), token = get('link');
    if (code && LH && LH.SIGN_IN.test(code)) {
      const from = get('from'), acct = get('acct');
      return { signin: code, from: LH.FROM && LH.FROM.test(from || '') ? from : null, acct: LH.ACCT && LH.ACCT.test(acct || '') ? acct : null };
    }
    if (token && LH && LH.TOKEN.test(token)) return { link: token };
    return null;
  }
  /** True for a wallet app's answer: our own address with the wallet's sealed reply (or its error) in the query. Exported for the tests. */
  function walletAnswer(url) {
    let u; try { u = new URL(String(url || '')); } catch (e) { return false; }
    if (u.protocol !== 'https:' || u.hostname !== HOST) return false;
    const q = u.searchParams;
    return q.has('phantom_encryption_public_key') || q.has('solflare_encryption_public_key') || (q.has('nonce') && q.has('data')) || q.has('errorCode');
  }
  let pendingWallet = null;
  const seen = new Set();
  function take(url) {
    if (walletAnswer(url)) {
      if (seen.has(url)) return;
      seen.add(url);
      pendingWallet = String(url);
      try { root.dispatchEvent(new root.CustomEvent('blinko-wallet-answer', { detail: pendingWallet })); } catch (e) { /* the game asks for it when it starts */ }
      return;
    }
    const h = handOff(url), LH = root.GBlinko && root.GBlinko.LinkHash;
    if (!h || !LH) return;
    const key = h.signin || h.link;
    if (seen.has(key)) return;   // the launch address and its appUrlOpen can both arrive
    seen.add(key);
    if (h.signin) LH.offerSignIn(h.signin, { from: h.from, acct: h.acct }); else LH.offer(h.link);
  }
  try { App.getLaunchUrl().then(r => take(r && r.url)).catch(() => {}); } catch (e) { /* no App plugin in this build */ }
  try { App.addListener('appUrlOpen', e => take(e && e.url)); } catch (e) { /* no App plugin in this build */ }
  root.BlinkoAppLinks = { handOff, walletAnswer, takeWalletAnswer() { const u = pendingWallet; pendingWallet = null; return u; } };
})(window);
