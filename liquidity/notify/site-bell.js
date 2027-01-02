/* The bell on the website (Madden, Dec 30: "Bell on the website"), for visitors signed in with an email; the same bell and list
   as the Giddy's Shop app (liquidity/notify/notices.js). First notice: the Daily Wheel. Ready: counted on the bell, with Spin now
   (giddys.ca/wheel). Done: the time to the next spin (the shared countdown badge, liquidity/wheel/wheel-badge.js; the engine's
   midnight Pacific reset). It never opens anything by itself. liquidity/core.js loads this file only for a signed-in browser.
   Remove: delete liquidity/notify/ and the loader block in core.js. */
(function (root) {
  'use strict';
  var doc = root.document;
  var tools = doc.querySelector('.header .tools');
  if (!tools || tools.querySelector('[data-tool="bell"]')) return;
  var load = function (tag, url) {
    return new Promise(function (ok, no) {
      if (doc.querySelector(tag + '[' + (tag === 'link' ? 'href' : 'src') + '="' + url + '"]')) return ok();
      var el = doc.createElement(tag);
      if (tag === 'link') { el.rel = 'stylesheet'; el.href = url; } else if (tag === 'module') { el = doc.createElement('script'); el.type = 'module'; el.src = url; } else { el.src = url; }
      el.onload = ok; el.onerror = no; doc.head.appendChild(el);
    });
  };
  // The button, before the menu button, in the menu button's look (notices.css .bell-icon). It goes in only once notices.css has
  // loaded, so a refresh never shows a bare grey button with the word "Alerts" first (Madden, Jan 2, 2027: the bell flashed).
  var addButton = function () {
    if (tools.querySelector('[data-tool="bell"]')) return;
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'tool-btn bell-icon'; b.dataset.tool = 'bell';
    b.setAttribute('aria-label', 'Notifications');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>Alerts<span class="count"></span>';
    var menu = tools.querySelector('.menu-btn');
    if (menu) tools.insertBefore(b, menu); else tools.appendChild(b);
  };

  var S = function () { return root.LiquiditySiteSession; };
  var badgeParts = function () { return Promise.all([load('link', '/brands/ofidcrypt/wheel/look.css'), load('link', '/liquidity/wheel/wheel.css'), load('script', '/liquidity/wheel/wheel-badge.js')]); };
  var wheel = function () { return S().call('GET', '/v1/wheel').then(function (r) { return r.status === 200 ? r.body : null; }); };
  var source = {
    load: function () {
      if (!S() || !S().signedIn()) return [];
      return wheel().then(function (w) {
        if (!w || !w.enabled || !w.resetsAt) return [];
        var ready = !!w.canSpin;
        return [{
          id: 'wheel:' + w.resetsAt + (ready ? '' : ':done'),
          counts: ready,
          title: ready ? 'Your daily spin is ready' : 'Today\u2019s spin is done',
          text: ready ? 'One free spin for points, until midnight Pacific.' : 'A new free spin opens at midnight Pacific.',
          badge: function (el) { badgeParts().then(function () { root.LiquidityWheelBadge.mount(el, { load: wheel }); }).catch(function () {}); },
          action: ready ? { label: 'Spin now', run: function () { root.location.href = 'https://giddys.ca/wheel'; } } : null,
        }];
      });
    },
  };
  (root.LiquidityNoticeSources = root.LiquidityNoticeSources || []).push(source);
  // The look first, then the button, then the list (notices.js finds the button when it runs). With no look there is no bell.
  Promise.all([load('link', '/liquidity/tabs.css'), load('link', '/liquidity/notify/notices.css?v=20270102t1'), load('script', '/liquidity/points/site-session.js')])
    .then(function () { addButton(); return load('module', '/liquidity/notify/notices.js'); }).catch(function () {});
})(window);
