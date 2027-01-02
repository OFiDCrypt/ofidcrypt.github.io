/**
 * CRASH REPORTS AND USAGE COUNTS (Madden, Dec 30: "Add both"): the store apps tell our own points engine when something breaks, and how
 * often a few things happen, with no outside service, no ad id and no tracking across apps. The website sends nothing.
 *
 *   Crash reports  an error the game didn't catch (window error, an unhandled promise) goes to POST /v1/app/crash with what broke
 *                  (message, the first lines of the stack, which file), the app's version, and the phone's model and Android or iOS
 *                  version read from the web view. The engine adds the player id only when the player is signed in, and takes out
 *                  anything that looks like an email or a long number. At most MAX_CRASHES a session, each message once.
 *   Usage counts   how many times each EVENT happened on this phone, sent as plain totals to POST /v1/app/usage every SEND_MS and when
 *                  the app goes to the background. The engine keeps only each day's totals per app, client and version: no player,
 *                  phone or address. Kept on the phone (KEY) until sent, so counts made offline aren't lost.
 *
 *   EVENT: round-played, round-won (the game's own events), card-found, app-opened, giddy-drop (the family version's bonus round),
 *          ask-giddy (a question sent), screen-<name> (a drawer opened: account, help, settings, leaderboard, theme-store, chat ...).
 *
 *   GB.AppReports.use(api, { client, element })   main.js: api is the engine host's ({ request }); client 'android' or 'ios' turns it on
 *   GB.AppReports.count(event)                    adds one to an event (other files may call it)
 *   GB.AppReports.flush()                         sends what is counted now (tests, and the app going to the background)
 *   GB.AppReports.crash(error, where)             sends one crash report (the listeners below call it)
 *
 * Google Play's Data safety form: Crash logs and Diagnostics (collected, not shared, for analytics and app functionality), and App
 * interactions (collected, not shared, for analytics). The engine's side: points-engine src/appReports.js.
 */
(function (GB) {
  'use strict';

  const KEY = 'giddys-blinko-usage';
  const SEND_MS = 5 * 60 * 1000, MAX_CRASHES = 5;
  const EVENT = /^[a-z0-9][a-z0-9-]{0,39}$/;
  let api = null, on = false, counts = {}, sentCrashes = new Set(), timer = null;

  const load = () => { try { counts = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}') || {}; } catch (e) { counts = {}; } };
  const keep = () => { try { globalThis.localStorage.setItem(KEY, JSON.stringify(counts)); } catch (e) { /* private mode: counts stay in memory */ } };
  const version = () => `1.0.${GB.BUILD || 0}`;   // the store apps' version name (mobile/android/app/build.gradle: 1.0.<build>)

  /** The phone's model and system from the web view's own description ("Android 14; Pixel 7"), nothing else from it. */
  function phone() {
    const ua = String((globalThis.navigator && globalThis.navigator.userAgent) || '');
    const a = /Android (\d+(?:\.\d+)?);\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/.exec(ua);
    if (a) return { os: `Android ${a[1]}`, device: a[2].trim().slice(0, 60) };
    const i = /(iPhone|iPad)[^)]*OS (\d+)_(\d+)/.exec(ua);
    if (i) return { os: `iOS ${i[2]}.${i[3]}`, device: i[1] };
    return { os: null, device: null };
  }

  function count(event, n = 1) {
    if (!on || !EVENT.test(event)) return;
    counts[event] = (counts[event] || 0) + n;
    keep();
  }

  async function flush() {
    if (!on || !api) return false;
    const now = counts;
    if (!Object.keys(now).length) return true;
    counts = {}; keep();
    try { await api.request('POST', '/v1/app/usage', { version: version(), counts: now }, { auth: false }); return true; }
    catch (e) { Object.keys(now).forEach(k => { counts[k] = (counts[k] || 0) + now[k]; }); keep(); return false; }   // no signal: send them next time
  }

  function crash(error, where, kind = 'unhandled') {
    if (!on || !api) return;
    const message = String((error && (error.message || error.reason)) || error || 'Unknown error').slice(0, 300);
    if (sentCrashes.has(message) || sentCrashes.size >= MAX_CRASHES) return;
    sentCrashes.add(message);
    const stack = String((error && error.stack) || '').split('\n').slice(0, 15).join('\n');
    const p = phone();
    api.request('POST', '/v1/app/crash', { kind, message, stack, where: where || null, version: version(), device: p.device, os: p.os }).catch(() => { /* a crash report never causes another */ });
  }

  /** The drawer's own name, from its class: AccountScreen -> account, ThemeStoreScreen -> theme-store. */
  const screenName = o => String((o && o.constructor && o.constructor.name) || '').replace(/Screen$/, '').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

  function use(engineApi, { client, element } = {}) {
    if (on || client === 'web' || !client || !engineApi) return;   // the store apps only
    on = true; api = engineApi; load();
    count('app-opened');
    // the game's own events (src/host.js 'giddys-blinko'): a round played, a round won, a card found
    const el = element || (globalThis.document && globalThis.document.getElementById && globalThis.document.getElementById('game'));
    if (el && el.addEventListener) el.addEventListener('giddys-blinko', e => {
      const t = e && e.detail && e.detail.type, d = (e && e.detail && e.detail.data) || {};
      if (t === 'round_ended') { count('round-played'); if (d.status === 'won') count('round-won'); }
      else if (t === 'card_claim') count('card-found');
    });
    // each drawer opened (view/overlayScreen.js): counted by its name only, never what is in it
    const O = GB.OverlayScreen && GB.OverlayScreen.prototype;
    if (O && typeof O.open === 'function' && !O.open.counted) {
      const open = O.open;
      O.open = function (...args) { const n = screenName(this); if (n) count(`screen-${n}`); return open.apply(this, args); };
      O.open.counted = true;
    }
    // errors the game didn't catch
    if (typeof globalThis.addEventListener === 'function') {
      globalThis.addEventListener('error', e => crash(e && (e.error || e.message), e && e.filename ? `${String(e.filename).split('/').pop()}:${e.lineno || 0}` : null));
      globalThis.addEventListener('unhandledrejection', e => crash(e && e.reason, 'promise'));
    }
    // send every few minutes, and when the app goes to the background
    timer = setInterval(flush, SEND_MS);
    if (globalThis.document && globalThis.document.addEventListener) globalThis.document.addEventListener('visibilitychange', () => { if (globalThis.document.visibilityState === 'hidden') flush(); });
  }

  GB.AppReports = { use, count, flush, crash, phone, screenName, on: () => on,
    _reset: () => { if (timer) clearInterval(timer); api = null; on = false; counts = {}; sentCrashes = new Set(); timer = null; } };
})(globalThis.GBlinko = globalThis.GBlinko || {});
