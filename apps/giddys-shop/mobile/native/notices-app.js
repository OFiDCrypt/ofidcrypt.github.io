/**
 * Giddy's Shop app: what the bell lists (liquidity/notify/notices.js; features `bell`). First notice: the Daily Wheel, for an
 * account on this phone. Ready: "Your daily spin is ready", counted on the bell, with Spin now. Done: the time to the next spin
 * (the shared countdown badge, liquidity/wheel/wheel-badge.js; the engine's midnight Pacific reset), not counted.
 * Spin now opens the shop's daily wheel sheet (native/daily-wheel.js), from any tab. Nothing here opens by itself.
 */
(function (root) {
  'use strict';
  const app = root.GiddysShopApp, doc = root.document;
  if (!app || !app.features || !app.features.bell) return;
  const P = () => root.GiddysShopPoints;
  const load = (tag, url) => new Promise((ok, no) => {
    if (doc.querySelector(`${tag}[${tag === 'link' ? 'href' : 'src'}="${url}"]`)) return ok();
    const el = doc.createElement(tag);
    if (tag === 'link') { el.rel = 'stylesheet'; el.href = url; } else el.src = url;
    el.onload = ok; el.onerror = no; doc.head.appendChild(el);
  });
  const badgeParts = () => Promise.all([load('link', '/brands/ofidcrypt/wheel/look.css'), load('link', '/liquidity/wheel/wheel.css'), load('script', '/liquidity/wheel/wheel-badge.js')]);
  const spinNow = () => {
    if (root.GiddysShopDailyWheel && root.GiddysShopDailyWheel.openNow) root.GiddysShopDailyWheel.openNow();
    else root.location.href = '/shop.html#daily-wheel';   // the sheet lives on the shop page
  };
  const wheel = {
    load: () => {
      const p = P();
      if (!p) return [];
      return p.ready.then(() => (p.hasAccount() ? p.wheel() : null)).then((w) => {
        if (!w || !w.enabled || !w.resetsAt) return [];
        const ready = !!w.canSpin;
        return [{
          id: 'wheel:' + w.resetsAt + (ready ? '' : ':done'),
          counts: ready,
          title: ready ? 'Your daily spin is ready' : 'Today\u2019s spin is done',
          text: ready ? 'One free spin for points, until midnight Pacific.' : 'A new free spin opens at midnight Pacific.',
          badge: (el) => { badgeParts().then(() => root.LiquidityWheelBadge.mount(el, { load: () => p.wheel() })).catch(() => {}); },
          action: ready ? { label: 'Spin now', run: spinNow } : null,
        }];
      });
    },
  };
  (root.LiquidityNoticeSources = root.LiquidityNoticeSources || []).push(wheel);
})(window);
