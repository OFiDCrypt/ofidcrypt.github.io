/* Giddy's Daily Wheel on the website: the once-a-day offer for signed-in accounts on any giddys.ca page (Madden, Dec 29: "It's for
   people with an account and it should come up daily if they're logged in on Web or on the app"; "use the existing app style
   modelling and modal ... Make sure it is theme enabled").

   Loaded again since Dec 31 (Madden: "should slide out automatically with a checkbox for do not remind me"), beside the bell
   (liquidity/notify/site-bell.js), which keeps listing the spin. liquidity/core.js loads this file only when this browser is
   signed in with an email and the page is not giddys.ca/wheel itself. (It was off Dec 30 to Dec 31, the bell alone.)
   "Don't remind me" (liquidity/wheel/daily-remind.js, look daily-remind.css) sits under "Not now"; ticked, the account's reminder is
   off on the points engine, so this sheet stops sliding up here and in the Giddy's Shop app. The Leaderboard page's "Spin reminder"
   switch (liquidity/points/site-board.js) turns it back on.
   It waits until the page is idle, asks the shared offer (liquidity/wheel/daily-offer.js: at most once per wheel day, only when the
   engine says today's spin is waiting) and opens the same bottom sheet the Giddy's Shop app uses (look: daily-site.css, which
   reads the page's own colour variables, so it follows the site's and each app's look). Never while a menu, panel or sheet holds
   the page lock. "Not now" closes it; the spin then waits on giddys.ca/wheel until the reset.
   Its own once-a-day memory (lq:giddys-site:wheel-offered) is separate from the shop app's and from the Cash Wheel (cashlinks),
   which this never touches. Remove: delete this file, daily-site.css and the loader block in core.js. */
(function (root) {
  'use strict';
  if (root.LiquidityDailySite) return;
  var doc = root.document;
  var SAFE_DELAY = 2500;   // let the page settle (fonts, the header chip, any page script) before offering

  var load = function (tag, url) {
    return new Promise(function (ok, no) {
      if (doc.querySelector(tag + '[' + (tag === 'link' ? 'href' : 'src') + '="' + url + '"]')) return ok();
      var el = doc.createElement(tag);
      if (tag === 'link') { el.rel = 'stylesheet'; el.href = url; } else { el.src = url; }
      el.onload = ok; el.onerror = no; doc.head.appendChild(el);
    });
  };
  // The session first (it knows the account), then the offer; the wheel's drawing only when the sheet opens.
  var BASE = function () {
    return load('script', '/liquidity/points/site-session.js')
      .then(function () { return load('script', '/liquidity/wheel/daily-remind.js'); })   // before the offer, so it can hold back
      .then(function () { return load('script', '/liquidity/wheel/daily-offer.js'); });
  };
  var PARTS = function () {
    return Promise.all([
      load('link', '/brands/ofidcrypt/wheel/look.css'), load('link', '/liquidity/wheel/wheel.css'), load('link', '/liquidity/wheel/daily-site.css'), load('link', '/liquidity/wheel/daily-remind.css'),
      load('script', '/liquidity/wheel/wheel.js'), load('script', '/liquidity/wheel/reel.js'),
    ]).then(function () { return load('script', '/liquidity/wheel/wheel-play.js'); });
  };

  var S = function () { return root.LiquiditySiteSession; };
  var ask = function (method, path, body) {
    return S().call(method, path, method === 'POST' ? (body || {}) : undefined).then(function (r) {
      if (r.status >= 200 && r.status < 300 && r.body) return r.body;
      throw { status: r.status, code: r.body && r.body.error && r.body.error.code };
    });
  };
  var lock = function (on) { if (root.LiquidityPageLock) root.LiquidityPageLock.set('daily-wheel', on); };
  // Safe: the tab is in view and nothing else holds the page (the menu, Ask Giddy, a shop sheet, the wallet, a side panel).
  var isSafe = function () { return doc.visibilityState === 'visible' && !(root.LiquidityPageLock && root.LiquidityPageLock.isLocked()); };

  var sheet = null, scrim = null, play = null;
  function close() {
    if (!sheet || !sheet.classList.contains('is-open')) return;
    sheet.classList.remove('is-open'); scrim.classList.remove('is-open'); lock(false);
  }
  function build() {
    scrim = doc.createElement('div'); scrim.className = 'lqd-scrim'; scrim.addEventListener('click', close);
    sheet = doc.createElement('section');
    sheet.className = 'lqd-sheet'; sheet.id = 'daily-wheel';
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-labelledby', 'lqdH');
    sheet.innerHTML = '<span class="lqd-grab"></span><h2 id="lqdH">Your daily spin</h2>' +
      '<p class="lqd-lead">One free spin a day for points. Points only, nothing to buy.</p>' +
      '<div class="lqd-play"></div><button class="lqd-cancel" type="button">Not now</button>';
    sheet.querySelector('.lqd-cancel').addEventListener('click', close);
    // "Don't remind me" under Not now; it saves on the account as soon as it changes
    if (root.LiquidityWheelRemind) sheet.append(root.LiquidityWheelRemind.checkbox({ post: function (on) { return ask('POST', '/v1/wheel/remind', { on: on }); }, hint: 'Turn it back on from the Leaderboard page.' }));
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    doc.body.append(scrim, sheet);
  }
  function open() {
    return PARTS().then(function () {
      if (!isSafe() || !root.LiquidityWheelPlay) return;
      if (!sheet) build();
      var cancel = sheet.querySelector('.lqd-cancel');
      if (play) play.destroy();
      play = root.LiquidityWheelPlay.mount(sheet.querySelector('.lqd-play'), {
        load: function () { return ask('GET', '/v1/wheel'); },
        spin: function () { return ask('POST', '/v1/wheel/spin'); },
        buttonClass: 'btn btn-primary btn-lg',
        onChange: function (w, mode) { cancel.textContent = mode === 'spun' ? 'Close' : 'Not now'; },
        onSpun: function () { S().refreshChip(); },   // the header's account chip and points
      });
      lock(true);
      requestAnimationFrame(function () { scrim.classList.add('is-open'); sheet.classList.add('is-open'); });
    }).catch(function () { /* offline: nothing opens; the spin waits on giddys.ca/wheel */ });
  }

  var timer = 0;
  function check() {
    clearTimeout(timer);
    timer = setTimeout(function () {
      BASE().then(function () {
        if (!S() || !S().signedIn() || !root.LiquidityDailyWheel) return;   // signed-in accounts only
        return root.LiquidityDailyWheel.offer({ load: function () { return ask('GET', '/v1/wheel'); }, isSafe: isSafe, open: open, key: 'lq:giddys-site:wheel-offered' });
      }).catch(function () {});
    }, SAFE_DELAY);
  }
  if (doc.readyState === 'complete') check(); else root.addEventListener('load', check, { once: true });
  doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'visible') check(); });   // back to the tab

  // For the preview pictures only: the same sheet with the practice wheel (nothing paid, no account used).
  root.LiquidityDailySite = Object.freeze({ check: check, preview: function () {
    return BASE().then(PARTS).then(function () {
      if (!sheet) build();
      play = root.LiquidityWheelPlay.mount(sheet.querySelector('.lqd-play'), { load: function () { return ask('GET', '/v1/wheel'); }, spin: function () { return Promise.reject({ status: 0 }); }, practice: function () { return ask('POST', '/v1/wheel/practice'); }, guest: function () { return true; }, buttonClass: 'btn btn-primary btn-lg', practiceKey: 'lq:giddys-site:wheel-preview' });
      lock(true); scrim.classList.add('is-open'); sheet.classList.add('is-open');
    });
  } });
})(window);
