/**
 * Giddy's Shop app only: how the shop opens Giddy's Blinko (Madden, Dec 29: "Start on all four", after a tester with both apps
 * asked "I tried playing giddy blinko from the shop directly wasn't it supposed to take me to the app? Or if it wasn't at least my
 * account should be connected automatically").
 *
 * Every way into the game goes through open(url) here: the Blinko tab's Play Blinko, any link to https://blinko.giddys.ca/ on a page
 * (native/shop-native.js routes them here), Link Giddy's Blinko on the Points tab (native/points.js) and in the side panel
 * (native/app-panel.js, host.open).
 *
 *   1. Which Blinko. Android with the Blinko app installed (BlinkoAppPlugin.java): the first time, a sheet asks "Open in the Blinko
 *      app?" with Always, Just this once, and Play on the web. Always is kept on this phone and skips the question; Settings (the
 *      side panel's right panel, "Blinko app: Always / Ask first") turns it back to asking. Without the app, on iOS, or when the app can't be
 *      opened, the web game opens in a browser tab, as before.
 *   2. Which account. Play Blinko carries the shop's account when this phone has one (a link the page already made, such as Link
 *      Giddy's Blinko's #link=, goes as it is):
 *      - Blinko already on the shop's account (session.isLinked('blinko')): a one-time 6-character sign-in code (session.linkCode():
 *        10 minutes, works once, never joins two accounts), as https://blinko.giddys.ca/#signin=CODE&from=giddys-shop&acct=<player id>.
 *        A Blinko already on that account says nothing; a guest or an empty Blinko (a new phone) signs in (src/core/linkHash.js,
 *        src/engineHost.js, branch blinko-shop-handoff; older Blinko builds show a note naming Trip Sheet, so Blinko goes live first).
 *      - Blinko not on it yet: a link token (session.linkToken('blinko'), the same as Link Giddy's Blinko), as #link=TOKEN. Blinko
 *        shows both accounts and links them once the player confirms, so its points join the shop's (src/linkFlow.js accept).
 *      No code or token (offline, too many just now): the game opens as it is.
 *
 *   window.GiddysBlinkoHandoff = { open(url), isGame(url), alwaysApp(), setAlwaysApp(on), installed(), settingsRow() }
 *
 * Styles: native/blinko-handoff.css (the shop's bottom sheet look, liquidity/store/store.css .bsheet, for pages that have no store sheet).
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, cap = root.Capacitor, doc = root.document;
  if (!app || !cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;   // a plain browser: links work as on the website

  const plugins = cap.Plugins || {};
  const GAME = 'blinko.giddys.ca';
  const PREF = 'giddys-shop:blinko-open';   // 'app': always open the Blinko app; missing: ask (not a secret, so plain storage)
  const FROM = 'giddys-shop';               // the app id Blinko names in its words (src/engineHost.js SENDER_NAMES)

  // ---- the game's address ----
  /** True for an https://blinko.giddys.ca/ address (the web game). */
  function isGame(href) {
    try { const u = new URL(String(href), root.location.href); return u.protocol === 'https:' && u.hostname === GAME; } catch (e) { return false; }
  }
  /** A link token is already a hand-off (Link Giddy's Blinko): it gets no sign-in code added. */
  const hasHandOff = (url) => /[#&](link|signin)=/.test(url.hash);

  // ---- the choice kept on this phone ----
  const store = () => { try { return root.localStorage; } catch (e) { return null; } };
  function alwaysApp() { const s = store(); return !!(s && s.getItem(PREF) === 'app'); }
  function setAlwaysApp(on) { const s = store(); if (!s) return; if (on) s.setItem(PREF, 'app'); else s.removeItem(PREF); }

  // ---- is the Blinko app on this phone (Android only; asked once per page, it can't change while the page shows) ----
  let installedNow = null;
  function installed() {
    if (!plugins.BlinkoApp || app.platform !== 'android') return Promise.resolve(false);
    if (installedNow) return installedNow;
    installedNow = plugins.BlinkoApp.isInstalled().then((r) => !!(r && r.installed), () => false);
    return installedNow;
  }
  let installedKnown = false;   // the last answer, for Settings, which paints at once
  installed().then((yes) => { installedKnown = yes; });

  // ---- carry the shop's account (states in the header note, 2) ----
  const session = () => root.GiddysShopPoints || null;
  const TOKEN = /^lt_[A-Za-z0-9_-]{43}$/;   // the engine's link tokens (as Blinko checks them, src/core/linkHash.js)
  async function withAccount(url) {
    const s = session();
    if (!s || hasHandOff(url)) return url;
    try {
      await s.ready;
      const me = s.me(), id = me && me.profile && me.profile.id;
      if (!s.hasAccount() || !id) return url;   // no account on this phone: nothing to carry
      const out = new URL(url.href);
      if (s.isLinked && s.isLinked('blinko')) {   // Blinko is on this account: sign in (quiet when it already is)
        const r = await s.linkCode();
        const code = String((r && r.code) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length !== 6) return url;
        out.hash = 'signin=' + code + '&from=' + FROM + '&acct=' + encodeURIComponent(id);
      } else {                                    // not yet: link, after Blinko shows both accounts
        const r = await s.linkToken('blinko');
        if (!TOKEN.test(String((r && r.token) || ''))) return url;
        out.hash = 'link=' + r.token;
      }
      return out;
    } catch (e) {
      return url;   // offline or too many codes or links just now: the game opens as it is
    }
  }

  // ---- open it ----
  function openWeb(href) {
    if (plugins.Browser) return plugins.Browser.open({ url: href }).catch(() => {});
    root.location.href = href;
    return Promise.resolve();
  }
  let busy = false;
  async function open(href) {
    if (!isGame(href) || busy) return;
    busy = true;
    try {
      const url = new URL(String(href), root.location.href);
      const inApp = await installed();
      let where = 'web';
      if (inApp) {
        const choice = alwaysApp() ? 'always' : await ask();
        if (!choice) return;                            // closed: nothing opens
        if (choice === 'always') setAlwaysApp(true);
        where = choice === 'web' ? 'web' : 'app';
      }
      const target = (await withAccount(url)).href;
      if (where === 'app') {
        try { await plugins.BlinkoApp.open({ url: target }); return; } catch (e) { /* the app wouldn't open: the web game instead */ }
      }
      await openWeb(target);
    } finally {
      busy = false;
    }
  }

  // ---- the question (a bottom sheet in the shop's look; works on any app page) ----
  function ask() {
    return new Promise((done) => {
      const scrim = doc.createElement('div');
      scrim.className = 'bh-scrim';
      const sheet = doc.createElement('section');
      sheet.className = 'bh-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-labelledby', 'bhTitle');
      const s = session(), me = s && s.me && s.me(), p = me && me.profile;
      const name = p && !p.guest && p.name ? p.name : '';
      sheet.innerHTML = '<span class="bh-grab" aria-hidden="true"></span>' +
        '<h2 id="bhTitle">Open in the Blinko app?</h2>' +
        '<p class="bh-lead"></p>' +
        '<div class="bh-buttons">' +
        '<button type="button" class="btn btn-primary btn-lg" data-choice="always">Always</button>' +
        '<button type="button" class="btn btn-lg bh-second" data-choice="once">Just this once</button>' +
        '</div>' +
        '<button type="button" class="bh-quiet" data-choice="web">Play on the web instead</button>' +
        '<p class="bh-note">You can change this in Settings.</p>';
      // What happens to the account there (the header note, 2): signed in when Blinko is already on it, otherwise a link to confirm
      const has = !!(s && s.hasAccount && s.hasAccount()), linked = has && !!(s.isLinked && s.isLinked('blinko'));
      sheet.querySelector('.bh-lead').textContent = 'Giddy\u2019s Blinko is on this phone.' +
        (!has ? '' : linked ? (name ? ' You\u2019ll be signed in there as ' + name + '.' : ' You\u2019ll be signed in there.')
          : ' It will ask to link to your points account, so your points add up in one place.');
      doc.body.append(scrim, sheet);
      if (root.LiquidityPageLock) root.LiquidityPageLock.set('blinko-handoff', true);
      requestAnimationFrame(() => { scrim.classList.add('is-open'); sheet.classList.add('is-open'); });
      sheet.querySelector('[data-choice="always"]').focus({ preventScroll: true });

      let answered = false;
      function finish(choice) {
        if (answered) return;
        answered = true;
        root.removeEventListener('keydown', onKey);
        root.removeEventListener('blinko-handoff-close', onBack);
        scrim.classList.remove('is-open');
        sheet.classList.remove('is-open');
        if (root.LiquidityPageLock) root.LiquidityPageLock.set('blinko-handoff', false);
        setTimeout(() => { scrim.remove(); sheet.remove(); }, 320);
        done(choice);
      }
      const onKey = (e) => { if (e.key === 'Escape') finish(null); };
      const onBack = () => finish(null);   // the Android Back button (native/shop-native.js)
      root.addEventListener('keydown', onKey);
      root.addEventListener('blinko-handoff-close', onBack);
      scrim.addEventListener('click', () => finish(null));
      sheet.addEventListener('click', (e) => {
        const b = e.target.closest && e.target.closest('[data-choice]');
        if (b) finish(b.getAttribute('data-choice'));
      });
    });
  }
  /** True while the question shows (the Back button closes it first). */
  const isAsking = () => !!doc.querySelector('.bh-sheet.is-open');

  // ---- Settings: one switch in the side panel's right panel (giddys-panel.js host.settings) ----
  /** The Settings line, or null when the Blinko app isn't on this phone (nothing to choose). Built as account-panel.js's switches. */
  function settingsRow() {
    if (!installedKnown) return null;
    const box = doc.createElement('section');
    box.className = 'gp-account';
    box.setAttribute('aria-label', 'Giddy\u2019s Blinko');
    const on = alwaysApp();
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'btn gp-btn' + (on ? ' btn-primary' : '');
    const words = (v) => 'Blinko app: ' + (v ? 'Always' : 'Ask first');   // short, so it fits one line on a 320 px phone
    b.textContent = words(on);
    b.addEventListener('click', () => {
      setAlwaysApp(!alwaysApp());
      const now = alwaysApp();
      b.textContent = words(now);
      b.classList.toggle('btn-primary', now);
    });
    const note = doc.createElement('p');
    note.className = 'gp-note';
    note.textContent = 'Always: Play Blinko opens the Blinko app on this phone without asking. Ask first: you pick each time.';
    box.append(b, note);
    return box;
  }

  root.GiddysBlinkoHandoff = Object.freeze({ open, isGame, alwaysApp, setAlwaysApp, installed, settingsRow, isAsking });
})(window);
