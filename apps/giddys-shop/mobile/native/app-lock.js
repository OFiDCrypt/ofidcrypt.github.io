/**
 * Giddy's Shop app only: fingerprint and face confirm (Madden, Jan 2, 2027: "Go with option 1", "Yes, build as 1.0.54").
 * Plan: the Claude Doc "Giddy's Shop app: fingerprint and face confirm (plan)".
 *
 * One switch in Settings (side panel, "Security"), off until the person turns it on. While it is on, the phone's own prompt
 * (fingerprint, face, or the phone's PIN, pattern or password) shows:
 *   - before a wallet Send, a Swap, and both checkout Pay buttons (tokens and card, the Demo checkout too): the pages call
 *     appLockOk() from liquidity/app-lock/gate.js, which asks this file
 *   - when the wallet opens after the app was away 5 minutes or more (closed, or in the background): the wallet stays hidden
 *     until it passes, and Cancel goes back to the page before
 *   - when the switch is turned on or off, so someone else holding the phone can't just switch it off
 * The app never sees a fingerprint or a face (AppLockPlugin.java only answers passed or not). The on/off choice is kept on this
 * phone in plain storage (not a secret) and nothing goes to any server, so a move to another server changes nothing here.
 *
 * Plug-in: build-www.js loads this in every page's <head> where native/features.js has appLock. Without it, or in a plain
 * browser, window.LiquidityAppLock isn't set and gate.js lets everything through, as before. Swap the lock by replacing this
 * file and the native plugin; the pages don't change.
 *
 *   window.LiquidityAppLock = { confirm(reason), isOn(), setOn(on), status(), settingsRow() }
 *     confirm(reason) -> Promise<boolean>: true when the switch is off or the person passed; false when they cancelled
 *     setOn(on)       -> Promise<boolean>: asks first, then saves; resolves with the switch's state afterwards
 *     status()        -> Promise<{ available, biometric }>: whether the phone has a screen lock, and a fingerprint or face
 *     settingsRow()   -> <section> for Settings: one outlined button "Fingerprint or face: On|Off" and a short note
 * No libraries.
 */
(function (root) {
  'use strict';
  const cap = root.Capacitor, doc = root.document;
  if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;   // a plain browser: nothing to lock
  const plugins = cap.Plugins || {};
  const native = plugins.AppLock;
  if (!native) return;   // a copy without the native plugin: pages work as before

  const ON = 'giddys-shop:app-lock';              // '1' on; missing: off
  const AWAY_AT = 'giddys-shop:app-lock:away';    // when the app last went to the background (ms)
  const STALE = 'giddys-shop:app-lock:stale';     // '1' once the app was away AWAY_MS or more, until the next pass
  const AWAY_MS = Number(root.__shopLockAwayMs) || 5 * 60 * 1000;   // Madden's pick: 5 minutes (the override is for tests only)
  const store = {
    get: (k) => { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  const isOn = () => store.get(ON) === '1';

  // ---- the phone's prompt, one at a time ----
  let open = null;   // the prompt on screen now: a second ask waits for the same answer
  function ask(reason) {
    if (open) return open;
    open = Promise.resolve()
      .then(() => native.verify({ title: 'Confirm it\u2019s you', subtitle: String(reason || '') }))
      .then((r) => !!(r && r.ok), () => false)
      .then((ok) => { open = null; if (ok) store.set(STALE, '0'); return ok; });
    return open;
  }
  /** Before a send, a swap or a payment: passes at once while the switch is off. */
  const confirm = (reason) => (isOn() ? ask(reason) : Promise.resolve(true));

  function status() {
    return Promise.resolve().then(() => native.status()).then(
      (s) => ({ available: !!(s && s.available), biometric: !!(s && s.biometric) }),
      () => ({ available: false, biometric: false }));
  }

  let listeners = [];
  function setOn(on) {
    if (on === isOn()) return Promise.resolve(on);
    return ask(on ? 'Turn on fingerprint or face confirm' : 'Turn off fingerprint or face confirm').then((ok) => {
      if (ok) {
        store.set(ON, on ? '1' : '0');
        listeners = listeners.filter((l) => l.el.isConnected);
        listeners.forEach((l) => l.fn());
      }
      return isOn();
    });
  }

  // ---- away for 5 minutes: the wallet asks again ----
  const stale = () => store.get(STALE) === '1';
  const wentAway = () => store.set(AWAY_AT, String(Date.now()));
  function cameBack() {   // the app opened or came back: away 5 minutes or more (or never seen before) means the wallet asks again
    const at = Number(store.get(AWAY_AT));
    if (!at || Date.now() - at >= AWAY_MS) store.set(STALE, '1');
    if (!at) wentAway();   // a first open starts the clock, so the next page in this visit doesn't count as away
  }
  const isWallet = /^\/wallet(\.html)?$/.test(root.location.pathname);
  const LOCKED = 'lq-app-locked';

  function leave() {   // Cancel on the wallet: back to the page before, or the shop
    if (root.history.length > 1) root.history.back(); else root.location.replace('/shop.html');
  }
  let guarding = false;   // one guard at a time: the PIN screen itself can hide and show the page on older phones
  function guardWallet() {
    if (guarding || !isWallet || !isOn() || !stale()) return;
    guarding = true;
    doc.documentElement.classList.add(LOCKED);   // nothing of the wallet shows behind the prompt
    ask('Open your wallet').then((ok) => {
      guarding = false;
      if (ok) doc.documentElement.classList.remove(LOCKED); else leave();
    });
  }

  if (isWallet) {
    const style = doc.createElement('style');
    style.textContent = 'html.' + LOCKED + ' body{visibility:hidden}';
    doc.head.appendChild(style);
  }
  // Opening the app after it was closed counts from the last time it went away (moving between the app's pages is never away)
  cameBack();
  guardWallet();
  // The app going to the background and back: Capacitor's App plugin where it is, the page's own visibility as well (both are safe twice)
  const onState = (active) => { if (active) { cameBack(); guardWallet(); } else wentAway(); };
  if (plugins.App && plugins.App.addListener) {
    try { plugins.App.addListener('appStateChange', (s) => onState(!!(s && s.isActive))); } catch (e) { /* the page's visibility still works */ }
  }
  doc.addEventListener('visibilitychange', () => onState(doc.visibilityState === 'visible'));
  root.addEventListener('pagehide', wentAway);

  // ---- Settings: one row under "Security" (native/app-panel.js) ----
  function settingsRow() {
    const box = doc.createElement('section');
    box.className = 'gp-account';
    box.setAttribute('aria-label', 'Fingerprint or face confirm');
    const b = doc.createElement('button');
    b.type = 'button';
    const note = doc.createElement('p');
    note.className = 'gp-note';
    let can = false;
    const paint = () => {
      const v = isOn();
      b.textContent = 'Fingerprint or face: ' + (v ? 'On' : 'Off');   // short, so it fits one line on a 320 px phone
      b.className = 'btn gp-btn' + (v ? ' btn-primary' : '');
      b.setAttribute('aria-pressed', v ? 'true' : 'false');
      b.disabled = !can && !v;   // a phone with no screen lock can't turn it on (but can always turn it off)
      note.textContent = can || v
        ? 'On: your phone asks for your fingerprint, face or PIN before you send, swap or pay, and when you open the wallet after 5 minutes away. Nothing leaves your phone.'
        : 'Set a screen lock in your phone\u2019s settings to use fingerprint or face confirm.';
    };
    paint();
    status().then((s) => { can = s.available; paint(); });
    b.addEventListener('click', () => {
      b.disabled = true;
      setOn(!isOn()).then(paint);
    });
    box.append(b, note);
    listeners.push({ el: b, fn: paint });
    return box;
  }

  root.LiquidityAppLock = Object.freeze({ confirm, isOn, setOn, status, settingsRow });
})(window);
