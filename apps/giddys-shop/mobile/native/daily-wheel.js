/**
 * Giddy's Shop app: the once-a-day Daily Wheel (Madden, Dec 28: "launch once per day on app open for existing players";
 * Dec 29: "It should not interrupt a game. Only notify at safe times").
 *
 * Shop page only. When the app opens on the shop, or comes back to it, and nothing else is on screen (no sheet, side panel or
 * other panel holding the page lock), it asks the engine once (GET /v1/wheel). If this phone's account has today's spin waiting
 * and the app hasn't offered it this wheel day (the engine's resetsAt names the day; midnight Pacific), it opens a store bottom
 * sheet (liquidity/store/sheets.js, the shop's own modal style and page lock) with the shared wheel inside
 * (liquidity/wheel/wheel-play.js). "Not now" closes it; the spin waits on giddys.ca/wheel until the reset.
 * Guests and phones with no account see nothing. Its scripts load only when it opens. Turn it off in native/features.js (dailyWheel).
 *
 * "Don't remind me" (Madden, Dec 31): a box under "Not now" (liquidity/wheel/daily-remind.js, look daily-remind.css). Ticked, the
 * account's reminder is off on the points engine, so this sheet no longer slides up by itself, here or on the website; the spin still
 * waits under the bell, whose Spin now opens this sheet as before. Settings > Notifications > Spin reminder turns it back on.
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.dailyWheel) return;
  if (!doc.getElementById('scrim') || !doc.querySelector('.bsheet')) return;   // the shop page's sheets only
  const P = () => root.GiddysShopPoints;
  const SAFE_DELAY = 1200;   // let the shop's first frame and page turn finish first

  const load = (tag, attr, url) => new Promise((ok, no) => {
    if (doc.querySelector(`${tag}[${attr}="${url}"]`)) return ok();
    const el = doc.createElement(tag);
    if (tag === 'link') { el.rel = 'stylesheet'; el.href = url; } else { el.src = url; }
    el.onload = ok; el.onerror = no; doc.head.appendChild(el);
  });
  const PARTS = () => Promise.all([
    load('link', 'href', '/brands/ofidcrypt/wheel/look.css'), load('link', 'href', '/liquidity/wheel/wheel.css'), load('link', 'href', '/liquidity/wheel/daily-remind.css'),
    load('script', 'src', '/liquidity/wheel/wheel.js'), load('script', 'src', '/liquidity/wheel/reel.js'),
  ]).then(() => load('script', 'src', '/liquidity/wheel/wheel-play.js'));

  let sheets = null, play = null;
  const sheetsReady = () => import('/liquidity/store/sheets.js').then((m) => { sheets = m; return m; });
  // Safe: the app is on screen and nothing is open over the shop (a sheet, the side panel, Ask Giddy, a checkout).
  const isSafe = () => doc.visibilityState === 'visible'
    && !(root.LiquidityPageLock && root.LiquidityPageLock.isLocked())
    && !(sheets && sheets.openSheetId())
    && !!(sheets && sheets.initSheets.scrim);

  function build() {
    const s = doc.createElement('section');
    s.className = 'bsheet daily-wheel'; s.id = 'daily-wheel';
    s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-labelledby', 'dwH');
    s.innerHTML = '<span class="grab"></span><h2 id="dwH">Your daily spin</h2>' +
      '<p class="lead">One free spin a day for points. Points only, nothing to buy.</p>' +
      '<div class="daily-wheel-play"></div><button class="cancel" type="button" data-close>Not now</button>';
    // "Don't remind me" under Not now (liquidity/wheel/daily-remind.js); it saves as soon as it changes
    if (root.LiquidityWheelRemind) s.append(root.LiquidityWheelRemind.checkbox({ post: (on) => P().wheelRemind(on), hint: 'Turn it back on in Settings.' }));
    doc.getElementById('scrim').after(s);
    return s;
  }

  function open(w, extra) {
    return PARTS().then(() => {
      if (!isSafe() || !root.LiquidityWheelPlay) return;
      const s = doc.getElementById('daily-wheel') || build();
      const close = s.querySelector('.cancel');
      if (play) play.destroy();
      play = root.LiquidityWheelPlay.mount(s.querySelector('.daily-wheel-play'), {
        load: () => P().wheel(),
        spin: () => P().spinWheel(),
        buttonClass: 'btn btn-primary btn-lg',
        onChange: (w, mode) => { close.textContent = mode === 'spun' ? 'Close' : 'Not now'; },
        onSpun: () => { P().refresh().catch(() => {}); if (root.LiquidityNotices) root.LiquidityNotices.refresh(); },   // the header's points, the Points tab, the bell
        ...extra,
      });
      sheets.openSheet('daily-wheel');
    }).catch(() => { /* offline: nothing opens; the spin waits on the website */ });
  }

  let timer = 0;
  function check() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const p = P();
      if (!p || !root.LiquidityDailyWheel) return;
      p.ready.then(() => {
        if (!p.hasAccount()) return;   // existing account holders only
        return sheetsReady().then(() => root.LiquidityDailyWheel.offer({ load: () => p.wheel(), isSafe, open, key: 'lq:giddys-shop:wheel-offered' }));
      }).catch(() => {});
    }, SAFE_DELAY);
  }

  // The bell's Spin now (native/notices-app.js): the sheet now, whatever the once-a-day memory says, when nothing else is open
  const openNow = () => sheetsReady()
    .then(() => P().ready)
    .then(() => (P().hasAccount() ? P().wheel() : null))
    .then((w) => { if (w && w.enabled) open(w); })
    .catch(() => {});
  // A tap on the bell's Spin now lands here with #daily-wheel: take it off the address, then open the sheet
  const fromBell = () => {
    if (root.location.hash !== '#daily-wheel') return false;
    root.history.replaceState(null, '', root.location.pathname + root.location.search);
    setTimeout(openNow, SAFE_DELAY);
    return true;
  };

  load('script', 'src', '/liquidity/wheel/daily-offer.js').then(() => {
    const start = () => { if (!fromBell()) check(); };
    if (doc.readyState === 'complete') start(); else root.addEventListener('load', start, { once: true });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') check(); });   // back to the app
  }).catch(() => {});

  // For the emulator check (tests/shots) only: the same sheet with a guest's practice wheel, nothing paid, no account used.
  const engine = (path, method) => fetch(root.GIDDYS_SERVERS.points + path, { method: method || 'GET', headers: { 'X-App': 'giddys-shop' } }).then((r) => r.json());
  const preview = () => sheetsReady().then(() => open(null, {
    load: () => engine('/v1/wheel'),
    practice: () => engine('/v1/wheel/practice', 'POST'),
    guest: () => true,
    practiceKey: 'lq:giddys-shop:wheel-preview',
  }));
  root.GiddysShopDailyWheel = Object.freeze({ check, preview, openNow });
})(window);
