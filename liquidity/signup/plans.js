/* ================================================================
   liquidity/signup/plans.js
   The testers' plans page (pages/plans.html, Madden, Jan 2, 2027: "We're gonna keep that page open to testers only for the
   prices"). Shows Starter, Plus and Pro to a signed-in tester: the same tester list as Giddy's game tests (the points engine's
   GET /v1/me/features -> { tester }, set at admin.giddys.ca Testing). Anyone else sees a short note and no prices.
   The plans and prices come from the Commerce service (GET /v1/commerce/setup/options), the same list store setup's Plan step
   shows, so a price is changed in one place (account-service src/commerce/merchants.js PLANS).
   Not in the nav, the footer or the sitemap; the page is noindex. This only keeps the page quiet: store setup's Plan step shows
   the same prices to anyone who opens a store.
   ================================================================ */
(function (root) {
  'use strict';
  var A = root.LiquidityAccountSession, doc = root.document, box = doc.getElementById('plans');
  if (!A || !box) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var shown = false;
  function say(head, text, button) {
    if (shown) return;
    box.innerHTML = '<div class="dev"><b>' + esc(head) + '</b>' + esc(text) + '</div>' + (button ? '<div class="actions">' + button + '</div>' : '');
  }

  // What every plan has and the Concierge line: facts from the plan and the seller terms, not prices
  var EVERY = [
    ['Token payments', 'Straight to your own Solana wallet, with no platform fee'],
    ['Card payments', 'Through your own Square account. Square charges its own fees; we add none'],
    ['Your store', 'An address on commerce.ofidcrypt.com'],
    ['Orders', 'You ship them and mark them shipped'],
    ['Closing', 'Any time. The store is removed 30 days later'],
  ];
  function show(o) {
    shown = true;
    var plans = (o && o.plans) || [];
    box.innerHTML = '<div class="setup-plans plans-list">' + plans.map(function (x) {
      return '<div class="setup-plan lean lean-left"><div><b>' + esc(x.name) + (x.soon ? '<span class="setup-soon">Coming soon</span>' : '') + '</b><span>' + esc(x.note) + '</span></div>' +
        '<div class="price">$' + esc(x.monthlyCad) + '<span style="display:block">a month</span></div></div>';
    }).join('') + '</div>' +
      '<article class="card policy-card"><p><strong>Every plan has</strong></p><ul>' +
      EVERY.map(function (r) { return '<li><strong>' + esc(r[0]) + '.</strong> ' + esc(r[1]) + '.</li>'; }).join('') + '</ul>' +
      '<h2>Concierge</h2><p>Concierge isn\u2019t a plan. We take a commission on each item we sell for you, shown in the offer before you accept. The rate isn\u2019t set yet.</p></article>' +
      '<div class="policy-end"><p class="note">Prices in Canadian dollars, for testing only. Read the <a href="/pages/seller-terms">seller terms</a>.</p></div>';
  }

  A.ready.then(function (on) {
    if (!on) { say('For testers only', 'Sign in with your OFiD account, then come back to this page.', '<a class="btn btn-primary" href="/pages/signup">Sign in</a>'); return; }
    // Signed in: the points engine says whether this player is a tester. It joins a moment after the account; give it 8 seconds.
    var late = root.setTimeout(function () { say('Can\u2019t check right now', 'We couldn\u2019t reach the tester list. Try again in a moment.'); }, 8000);
    if (!root.LiquidityWhenSignedIn) return;
    root.LiquidityWhenSignedIn(function () {
      root.LiquiditySiteSession.call('GET', '/v1/me/features').then(function (r) {
        root.clearTimeout(late);
        if (!(r && r.status === 200 && r.body && r.body.tester)) { say('For testers only', 'These prices are open to testers for now. Ask us on the Contact page if you\u2019d like to test.', '<a class="btn" href="/pages/contact">Contact us</a>'); return; }
        return A.commercePublic('GET', '/v1/commerce/setup/options').then(show, function () { say('Can\u2019t load the plans', 'Try again in a moment.'); });
      }, function () { root.clearTimeout(late); say('Can\u2019t check right now', 'We couldn\u2019t reach the tester list. Try again in a moment.'); });
    });
  });
})(window);

/* ================================================================
   End of liquidity/signup/plans.js
   ================================================================ */
