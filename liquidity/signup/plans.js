/* ================================================================
   liquidity/signup/plans.js
   The testers' plans page (pages/plans.html, Madden, Jan 2, 2027: "The pricing plans will be available only to testers that are
   set in the admin panel for now", then "Hide them on the server"). The Commerce service decides: GET /v1/commerce/setup/options,
   sent signed in, carries Plus and Pro prices only for an account on the admin panel's tester list (account-service
   src/commerce/testers.js asks the points engine). So this page shows the plans when the prices came with them, and a short note
   otherwise. The same list fills store setup's Plan step, so a price is changed in one place (src/commerce/merchants.js PLANS).
   Not in the nav, the footer or the sitemap; the page is noindex.
   ================================================================ */
(function (root) {
  'use strict';
  var A = root.LiquidityAccountSession, doc = root.document, box = doc.getElementById('plans');
  if (!A || !box) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function say(head, text, button) {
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
  function show(plans) {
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
    A.commercePublic('GET', '/v1/commerce/setup/options').then(function (o) {
      var plans = (o && o.plans) || [];
      if (plans.some(function (x) { return x.monthlyCad == null; })) { say('For testers only', 'These prices are open to testers for now. Ask us on the Contact page if you\u2019d like to test.', '<a class="btn" href="/pages/contact">Contact us</a>'); return; }
      show(plans);
    }, function () { say('Can\u2019t load the plans', 'Try again in a moment.'); });
  });
})(window);

/* ================================================================
   End of liquidity/signup/plans.js
   ================================================================ */
