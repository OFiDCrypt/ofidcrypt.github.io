/* ================================================================
   liquidity/signup/signup.js
   The sign-up page (pages/signup.html): one account, a checkout profile, opening a store and selling with Concierge.
   Plan: "Sign-up build: one account, profile and store setup" in the Commerce plan Doc (Tokin, Jan 2, 2027).
   It only arranges the steps: the setup card is liquidity/setup/setup.js, the account is liquidity/account/session.js, and
   the servers check everything again (the account service: /v1/me/profile; Commerce: /v1/commerce/..., /v1/concierge/me/seller).
   1. State and helpers   2. Sign in   3. The three setups, Your wallets and Delete account   4. The account panel   5. Demo mode
   6. Start
   Your wallets (selling step 4): linked Solana wallets and what each is for (revenue, rewards, payment), on the account service's
   /v1/me/wallets; the wallet app itself is reached through liquidity/account/wallet-link.js.
   Nothing here needs the points engine. Demo mode (?demo=1) fills test values and opens a test business that never goes live.
   ================================================================ */
(function (root) {
  'use strict';
  var A = root.LiquidityAccountSession, S = root.LiquiditySetup;
  var page = root.document.getElementById('signup');
  if (!page || !A || !S) return;
  var ui = S.ui, esc = ui.esc;

  // ====================== 1. STATE AND HELPERS ======================
  var demo = /(?:^|[?&])demo=1(?:&|$)/.test(root.location.search);
  var V = {};   // what's typed, kept across the setups (a profile filled in once shows in Concierge's first step)
  var me = null, options = null, merchant = null, seller = null, payouts = null, wallets = null;
  var v = function (k, d) { return V[k] == null || V[k] === '' ? (d == null ? '' : d) : V[k]; };
  var need = function (k, field, message) { if (!String(v(k)).trim()) throw { field: field || k, message: message }; };
  var PROVINCES = ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'];
  var country = function () { return (options && options.countries || []).filter(function (c) { return c.code === v('country', 'CA'); })[0]; };
  /** A server's answer to a field ({ field }) shown on the field of this step that holds it */
  var FIELD = { displayName: 'store', legalName: 'legal', businessType: 'type', address: 'slug', contactEmail: 'semail', registration: 'registration', tax: 'tax', payoutEmail: 'interac' };
  var onField = function (e) { throw { field: FIELD[e.field] || e.field, message: e.message }; };

  // ====================== 2. SIGN IN ======================
  // One step at the start of every setup while signed out: the email, then the six code boxes. Once signed in it stays in the
  // bar as done (Back doesn't return to it), so the step bar and the dots keep counting on. Signed in already, it's left out.
  var sent = false;
  var SIGN_IN = { name: 'Sign in', once: true, keepKeyboard: function () { return !sent; }, ey: 'One account', h: 'Sign in once, use it everywhere', p: 'Giddy\u2019s, Concierge and your store all use it.',
    body: function () {
      return '<div class="setup-sign">' + ui.field('email', 'Email', { type: 'email', ph: 'you@example.com', ac: 'email' }) +
        (sent ? ui.code() + '<button class="setup-again" type="button" data-again>Send a new code</button>' : '') + '</div>';
    },
    next: function () {
      var email = v('email').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw { field: 'email', message: 'That doesn\u2019t look like an email address.' };
      if (!sent) return A.start(email).then(function () { sent = true; S.toast('Code sent to ' + email); return 'redraw'; });
      var code = ui.codeValue();
      if (code.length !== 6) throw { field: 'code', message: 'Type the 6 digits from the email.' };
      return A.verify(email, code).then(function () { sent = false; return load(); }).then(function () { S.toast('Signed in'); return true; },
        function (e) { throw { field: 'code', message: e.message || 'That code didn\u2019t work. Try again.' }; });
    } };
  page.ownerDocument.addEventListener('click', function (e) { if (e.target.matches('[data-again]')) { sent = false; S.redraw(); } });

  // ====================== 3. THE THREE SETUPS AND DELETE ACCOUNT ======================
  function profileSteps() {
    return [
      // Two names (Tokin, Jan 2, 2027): Full name stays private for checkout and delivery; Player name is the public one on
      // leaderboards and in Giddy's games, kept by the points engine (GET/PATCH /v1/me through liquidity/points/site-session.js).
      { name: 'You', ey: 'Your profile', h: 'Who\u2019s shopping?', p: 'Checkout fills these in, so you type them once.',
        body: function () { return ui.field('name', 'Full name', { ph: 'First and last name', ac: 'name', small: 'Private. Only used for checkout and delivery.' }) +
          ui.field('player', 'Player name', { ph: 'The name other players see', max: 20, small: 'Shown on leaderboards and in Giddy\u2019s games. Don\u2019t use your real name.' }) +
          ui.field('phone', 'Phone', { type: 'tel', ph: 'For delivery updates', ac: 'tel' }); },
        next: savePlayer },
      { name: 'Address', ey: 'Delivery', h: 'Where should orders go?', p: 'You can change it at any checkout.',
        body: function () { return ui.field('street', 'Street address', { ac: 'address-line1' }) + '<div class="cq-two">' + ui.field('unit', 'Unit', { ph: 'Optional', ac: 'address-line2' }) + ui.field('city', 'City', { ac: 'address-level2' }) + '</div><div class="cq-two">' + ui.select('region', 'Province', PROVINCES, 'BC') + ui.field('postal', 'Postal code', { ph: 'A1A 1A1', ac: 'postal-code' }) + '</div>'; },
        next: function () {
          return A.accounts('PUT', '/v1/me/profile', { name: v('name'), phone: v('phone'), street: v('street'), unit: v('unit'), city: v('city'), region: v('region', 'BC'), postal: v('postal') })
            .then(function (r) { fromProfile(r.profile); return true; }, onField);
        } },
      { name: 'Ready', ey: 'All set', h: 'Checkout is ready for you', p: 'Your details fill in on Giddy\u2019s Shop, Concierge and every store.', last: 'Finish',
        body: function () { return ui.sum([['Name', v('name')], ['Player name', v('player')], ['Email', me && me.emailHint], ['Phone', v('phone')], ['Deliver to', [v('street'), v('city'), v('region'), v('postal')].filter(Boolean).join(', ')]]); } },
    ];
  }

  // The seller terms (pages/seller-terms.html): the Commerce service names the version a new store agrees to in its setup
  // options (sellerTerms). Until it does, the Plan step shows no tick and sends no version, as before.
  function terms() { return options && options.sellerTerms && options.sellerTerms.version ? options.sellerTerms : null; }
  function termsTick() {
    var t = terms();
    if (!t) return '';
    // The link sits in the tick's own words, so it stays in sight beside the box (and beside its message when it isn't ticked)
    return '<fieldset class="cq-choice" data-f="terms"><legend>Seller terms, version ' + esc(t.version) + '</legend><label class="lean lean-left"><input type="checkbox" name="terms" value="yes" data-k="terms"' + (v('terms', []).length ? ' checked' : '') + '>' +
      '<span>I agree to the <a href="' + esc(t.url || '/pages/seller-terms') + '" target="_blank" rel="noopener">seller terms</a></span></label></fieldset>';
  }

  function businessSteps() {
    var plans = options ? options.plans : [];
    var planName = function (id) { return (plans.filter(function (x) { return x.id === id; })[0] || {}).name; };
    // The Plan row: the store's own plan, or, while the owner has given it one (Commerce grants.js, Jan 2, 2027), the free
    // plan with its last free day and the plan it goes back to. Nothing is charged at the end.
    var planText = function (m) {
      if (!m.grant) return planName(m.plan);
      var when = { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' };
      var last = new Date(m.grant.endsOn + 'T12:00:00Z').toLocaleDateString('en-US', when);
      return planName(m.grant.plan) + ', free through ' + last + ', then ' + planName(m.plan);
    };
    if (!V.semail && V.email) V.semail = V.email;   // the store email starts as the sign-in email typed on this visit
    return [
      { name: 'Business', ey: 'Step by step', h: 'Tell us about your business', p: 'This goes on receipts and your store.',
        body: function () { return ui.field('legal', 'Business name', { ph: 'As registered' }) + ui.field('store', 'Store name', { ph: 'What shoppers see' }) + ui.field('slug', 'Store address', { prefix: 'commerce.ofidcrypt.com/', ph: 'yourstore', small: 'Your own domain comes with Plus.' }) +
            // The store email (Jan 2, 2027): "Your store is set up" and later store news go here. Filled with the email just
            // used to sign in, when this visit signed in; the account service keeps only a hash of that, so it can't fill it later.
            ui.field('semail', 'Store email', { type: 'email', ph: 'you@example.com', ac: 'email', small: 'We send store news here, starting with a note that it\u2019s set up.' }); },
        next: function () { need('store', 'store', 'Add your store\u2019s name.');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('semail').trim())) throw { field: 'semail', message: 'Add an email address for your store.' }; if (!v('slug')) V.slug = v('store').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); return true; } },
      { name: 'Type', ey: 'Business type', h: 'What kind of business?', p: 'Pick what fits today. You can change it later.',
        body: function () { return ui.choice('type', 'Business type', options.businessTypes) + ui.choice('sells', 'What you sell', options.sells, true); },
        next: function () { need('type', 'type', 'Pick what kind of business it is.'); if (!v('sells', []).length) throw { field: 'sells', message: 'Pick at least one thing you sell.' }; return true; } },
      { name: 'Numbers', ey: 'Registration', h: 'Your business numbers', p: 'Leave them blank if you don\u2019t have them yet.',
        body: function () {
          var on = options.countries.filter(function (c) { return c.on && c.sell === 'ofid'; });
          var c = country() || on[0];
          return (on.length > 1 ? ui.select('country', 'Country', on.map(function (x) { return { id: x.code, name: x.name }; }), 'CA') : '') +
            c.numbers.map(function (f) { return ui.field(f.id, f.label.charAt(0).toUpperCase() + f.label.slice(1) + ui.tag(demo), { ph: f.required ? '' : 'Optional', small: f.hint }); }).join('') +
            (c.code === 'CA' ? ui.select('bregion', 'Province', PROVINCES, 'BC') : '');
        } },
      { name: 'Plan', ey: 'Your plan', h: 'Start free, grow when you\u2019re ready', p: 'Every store starts on Starter, free. Plus and Pro are coming soon. No fee on token sales, on any plan.',
        body: function () {
          return '<div class="setup-plans">' + plans.map(function (x) {
            // Commerce sends a coming-soon plan's price only to an account on the admin panel's tester list (Tokin, Jan 2: "Hide
            // them on the server"); everyone else gets its name, what it adds and Coming soon, with no price to show
            var price = x.monthlyCad != null ? '$' + x.monthlyCad + '<span style="display:block">a month</span>' : '';
            // A plan that isn't open yet shows as Coming soon and can't be picked (Tokin, Jan 2: "clarity on coming soon")
            return '<label class="setup-plan lean lean-left' + (x.soon ? ' is-soon' : '') + '"><input type="radio" name="plan" value="' + x.id + '" data-k="plan"' + (x.soon ? ' disabled' : (v('plan', 'starter') === x.id ? ' checked' : '')) + '><div><b>' + esc(x.name) + (x.soon ? '<span class="setup-soon">Coming soon</span>' : '') + '</b><span>' + esc(x.note) + '</span></div><div class="price">' + price + '</div></label>';
          }).join('') + '</div>' +
            '<fieldset class="cq-choice" data-f="adult"><legend>Age</legend><label class="lean lean-left"><input type="checkbox" name="adult" value="yes" data-k="adult"' + (v('adult', []).length ? ' checked' : '') + '>I\u2019m 18 or older</label></fieldset>' +
            termsTick();
        },
        next: function () { if (!v('adult', []).length) throw { field: 'adult', message: 'Tick the box to confirm you\u2019re 18 or older.' };
          if (terms() && !v('terms', []).length) throw { field: 'terms', message: 'Tick the box to agree to the seller terms.' }; return true; } },
      { name: 'Paid', ey: 'Getting paid', h: 'Money goes straight to you', p: 'OFiDCrypt never holds it. Payments switch on when selling opens.', last: 'Set up my store',
        body: function () {
          var sq = payouts && payouts.square && payouts.square.offered;
          return '<div class="list setup-pay lean lean-left">' +
            tokensRow() +
            '<div class="trow"><span class="setup-sq">\u25A0</span><div><h4>Cards' + ui.tag(demo) + '</h4><div class="sub">' + (sq ? 'Square sandbox' : 'Card payments through Square') + '</div></div>' + (sq ? '<button class="lean lean-left lean-btn" type="button" data-square>Connect</button>' : '<span class="setup-soon">Coming soon</span>') + '</div></div>';
        },
        next: function () {
          var c = country() || { code: 'CA' };
          return A.commerce('POST', '/v1/commerce/merchants', {
            displayName: v('store'), legalName: v('legal'), businessType: v('type'), sells: v('sells', []), country: c.code, region: v('bregion', 'BC'),
            numbers: { registration: v('registration'), tax: v('tax') }, plan: v('plan', 'starter'), adult: true, address: v('slug'), isTest: demo, contactEmail: v('semail').trim(),
            termsVersion: terms() ? terms().version : undefined,
          }).then(function (r) { merchant = r.merchant; paint(); return true; }, function (e) {
            if (e.field && !FIELD[e.field] && ['adult', 'terms', 'plan', 'sells', 'country', 'region'].indexOf(e.field) < 0) throw e;
            // A field from an earlier step: go back to it isn't possible from here, so say which one
            throw { message: e.message + (e.field === 'address' || e.field === 'displayName' || e.field === 'contactEmail' ? ' (Business step)' : e.field === 'registration' || e.field === 'tax' ? ' (Numbers step)' : '') };
          });
        } },
      { name: 'Done', done: true, ey: 'All set', h: demo ? 'Your test store is set up' : 'Your store is set up', p: 'You can add your products now. Selling opens soon, and we\u2019ll email you when your store can take orders.', last: 'Finish',
        body: function () {
          var m = merchant || {}, s = (m.stores || [])[0] || {};
          return ui.sum([['Store', m.displayName], ['Address', 'commerce.ofidcrypt.com/' + (s.address || '')], ['Store email', m.contactEmail || v('semail')], ['Type', (options.businessTypes.filter(function (t) { return t.id === m.businessType; })[0] || {}).name], ['Business number', m.numbers && m.numbers.registration], ['Plan', planText(m)]]);
        } },
    ];
  }

  /**
   * The Tokens row of the Paid step: the revenue wallet token sales go to (Commerce /v1/commerce/me/payouts), or a button to
   * link one. Either opens Your wallets; what's typed in the store setup is kept for when it opens again.
   */
  function tokensRow() {
    var t = payouts && payouts.tokens, W = root.LiquidityWalletLink;
    var ready = t && t.ready && W;
    var sub = ready ? 'To your revenue wallet ' + esc(W.short(t.wallet)) + ', 0% fee' : 'Straight to your own Solana wallet, 0% fee';
    return '<div class="trow"><img src="/stores/giddys/media/sol.webp" alt=""><div><h4>Tokens' + ui.tag(demo) + '</h4><div class="sub">' + sub + '</div></div>' +
      '<button class="lean lean-left lean-btn" type="button" data-go="wallets">' + (ready ? 'Change' : 'Link') + '</button></div>';
  }

  // Your wallets (selling step 4): link a wallet by signing a message in its own app, then say which wallet is for what. Each
  // wallet row has three fixed slots, Revenue, Rewards and Payment (Tokin, Jan 2): a role's badge sits in its slot on the wallet
  // that holds it, and the same slot on every other wallet is a dotted +. Tap a + or drag the badge onto it to move that role;
  // it saves at once. The first wallet linked holds every role (the account service keeps one wallet per role).
  var ROLES = [
    { id: 'revenue', name: 'Revenue', small: 'your store\u2019s token sales are paid here, straight from the buyer' },
    { id: 'rewards', name: 'Rewards', small: 'Giddy\u2019s rewards and cards you earn go here' },
    { id: 'payment', name: 'Payment', small: 'the wallet you usually pay with at checkout' },
  ];
  var linking = false;
  function fromWallets(r) { wallets = r; }
  /**
   * A role's slot on one wallet: its badge when this wallet holds it, else a dotted + that moves it here. Every slot leans on
   * both sides like the list's left edge; the row's last slot keeps its right edge upright, as the list does (Tokin, Jan 2).
   */
  function slot(w, role, last) {
    var end = last ? ' wslot-end' : '';
    if (w.roles.indexOf(role.id) >= 0)
      return '<span class="badge badge-live wslot' + end + '" data-role="' + role.id + '" data-from="' + esc(w.address) + '">' + role.name + '</span>';
    return '<button class="badge wslot wslot-empty lean' + (last ? ' lean-left' : '') + end + '" type="button" data-role="' + role.id + '" data-to="' + esc(w.address) + '"' +
      ' aria-label="Make this the ' + role.name + ' wallet">+</button>';
  }
  /** The wallet app's own logo (a data: picture, as Wallet Standard gives it), or Solana's for one that gives none */
  function logoOf(icon) { return /^data:image\//.test(icon || '') ? icon : '/stores/giddys/media/sol.webp'; }
  function walletRows() {
    var W = root.LiquidityWalletLink, list = (wallets && wallets.wallets) || [];
    if (!list.length) return '<p class="note">No wallets linked yet.</p>';
    var when = { month: 'short', day: 'numeric', year: 'numeric' };
    return '<div class="list setup-pay lean lean-left">' + list.map(function (w) {
      return '<div class="trow"><img class="fit" src="/stores/giddys/media/sol.webp" alt=""><div><h4>' + esc(W ? W.short(w.address) : w.address) + '</h4>' +
        '<div class="sub">Linked ' + esc(new Date(w.linkedAt).toLocaleDateString('en-CA', when)) + '</div></div>' +
        '<button class="linkbtn" type="button" data-unlink="' + esc(w.address) + '">Remove</button>' +
        '<div class="wslots">' + ROLES.map(function (role, i) { return slot(w, role, i === ROLES.length - 1); }).join('') + '</div></div>';
    }).join('') + '</div>' +
      (list.length > 1 ? '<p class="note">Tap + or drag a badge to move it.</p>' : '') +
      '<p class="note">' + ROLES.map(function (x) { return '<b>' + x.name + ':</b> ' + x.small + '.'; }).join(' ') + '</p>';
  }
  /** The wallet apps in this browser to link from, or, with none, the wallet apps this page can open in (phones) */
  function walletApps() {
    var W = root.LiquidityWalletLink;
    if (!W) return '<p class="note">Wallets are loading\u2026</p>';
    var found = W.found();
    // One full-width row per wallet app, its own logo with its name beside it (Tokin, Jan 2), the same rows as the list above
    if (found.length) return '<div class="list setup-pay lean lean-left">' + found.map(function (w) {
      return '<button class="trow" type="button" data-link-wallet="' + esc(w.name) + '"' + (linking ? ' disabled' : '') + '>' +
        '<img class="fit" src="' + esc(logoOf(w.icon)) + '" alt=""><div><h4>' + esc(w.name) + '</h4><div class="sub">Link this wallet</div></div></button>';
    }).join('') + '</div>';
    return '<p class="note">No wallet app found in this browser. Open this page in your wallet app to link it.</p><div class="btn-row">' +
      W.openInApp().map(function (w) { return '<a class="btn" href="' + esc(w.url) + '">Open in ' + esc(w.name) + '</a>'; }).join('') + '</div>';
  }
  function walletSteps() {
    var koho = root.LiquidityWalletLink && root.LiquidityWalletLink.cashOut;
    return [
      { name: 'Wallets', ey: 'Your wallets', h: 'Link the wallets you use', p: 'Signing only proves a wallet is yours. It costs nothing and moves nothing.',
        body: function () { return walletRows() + walletApps(); } },
      { name: 'Cash out', ey: 'Cash out in Canada', h: 'Turn SOL or USDC into dollars', p: 'Optional. Your wallet stays yours either way.', last: 'Done',
        body: function () {
          if (!koho) return '<p class="note">Cash-out help is loading.</p>';
          return '<div class="list setup-pay lean lean-left"><div class="trow"><img class="fit" src="' + esc(koho.logo) + '" alt=""><div><h4>' + esc(koho.name) + '</h4>' +
            '<div class="sub">Cash out SOL and USDC</div></div><a class="btn" href="' + esc(koho.url) + '" target="_blank" rel="noopener">Sign up</a></div></div>' +
            '<p class="note">' + esc(koho.points[0]) + '</p>' +
            '<p class="note">' + esc(koho.offer) + ' This is a referral link: OFiDCrypt may earn a reward when you sign up through it. ' +
            '<a href="/pages/get-sol">More ways to get and cash out SOL and USDC</a>.</p>';
        } },
    ];
  }

  /** One wallet change on the account service, then the card and the panel drawn again; busy while it runs */
  function walletCall(run, done) {
    if (linking) return;
    linking = true; S.redraw();
    run().then(function (r) { fromWallets(r); if (done) S.toast(done); }, function (err) { S.toast((err && err.message) || 'That didn\u2019t work. Try again.'); })
      .then(function () { linking = false; S.redraw(); paint(); });
  }
  /** Moves a role to a wallet: that wallet keeps its roles and gains this one; the account service takes it off the other */
  function moveRole(role, address) {
    var w = ((wallets && wallets.wallets) || []).filter(function (x) { return x.address === address; })[0];
    if (!w || w.roles.indexOf(role) >= 0) return;
    var name = ROLES.filter(function (x) { return x.id === role; })[0].name;
    walletCall(function () {
      return A.accounts('PUT', '/v1/me/wallets/' + encodeURIComponent(address) + '/roles', { roles: w.roles.concat([role]) });
    }, name + ' wallet changed');
  }
  page.ownerDocument.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-link-wallet], [data-unlink], .wslot-empty');
    if (!t) return;
    if (t.classList.contains('wslot-empty')) return moveRole(t.dataset.role, t.dataset.to);
    if (t.hasAttribute('data-unlink'))
      return walletCall(function () { return A.accounts('DELETE', '/v1/me/wallets/' + encodeURIComponent(t.dataset.unlink)); }, 'Wallet removed');
    walletCall(function () { return root.LiquidityWalletLink.link(t.dataset.linkWallet, A.accounts); }, 'Wallet linked');
  });
  // Dragging a badge (mouse, finger or pen): a copy follows the pointer; let go over the same role's + on another wallet to move it
  var drag = null;
  page.ownerDocument.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.wslot[data-from]');
    if (!b || linking) return;
    drag = { badge: b, role: b.dataset.role, x: e.clientX, y: e.clientY, copy: null, over: null };
  });
  page.ownerDocument.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.copy && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 6) return;
    if (!drag.copy) {
      var box = drag.badge.getBoundingClientRect();
      drag.copy = drag.badge.cloneNode(true);
      drag.copy.classList.add('wslot-drag');
      drag.copy.style.width = box.width + 'px';
      drag.dx = e.clientX - box.left; drag.dy = e.clientY - box.top;
      page.ownerDocument.body.appendChild(drag.copy);
    }
    drag.copy.style.transform = 'translate(' + (e.clientX - drag.dx) + 'px,' + (e.clientY - drag.dy) + 'px)';
    var under = page.ownerDocument.elementFromPoint(e.clientX, e.clientY);
    var target = under && under.closest('.wslot-empty[data-role="' + drag.role + '"]');
    if (drag.over && drag.over !== target) drag.over.classList.remove('wslot-over');
    if (target) target.classList.add('wslot-over');
    drag.over = target;
  });
  function endDrag() {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.copy) d.copy.remove();
    if (d.over) { d.over.classList.remove('wslot-over'); moveRole(d.role, d.over.dataset.to); }
  }
  page.ownerDocument.addEventListener('pointerup', endDrag);
  page.ownerDocument.addEventListener('pointercancel', function () { if (drag && drag.over) drag.over = null; endDrag(); });
  // The wallet module loads after this file: draw the card and the panel again once it's in (short addresses, wallet apps)
  root.addEventListener('liquidity-wallets:found', function () { S.redraw(); paint(); });

  function conciergeSteps() {
    return [
      { name: 'You', ey: 'From your profile', h: 'Is this still you?', p: 'We use it to reach you about your items.',
        body: function () { return ui.sum([['Name', v('name')], ['Email', me && me.emailHint], ['Phone', v('phone')]]) + '<button class="btn" type="button" data-go="profile">Edit profile</button>'; } },
      { name: 'Handover', ey: 'Handover', h: 'Drop off, or we pick up', p: 'Pick what\u2019s easiest. You can change it per item.',
        body: function () { return ui.choice('hand', 'How we get your items', [{ id: 'dropoff', name: 'Drop off' }, { id: 'pickup', name: 'Pick up' }]) + ui.field('town', 'Town', { ph: 'Where you are', ac: 'address-level2' }); },
        next: function () { need('hand', 'hand', 'Pick drop-off or pick-up.'); need('town', 'town', 'Add your town or city.'); return true; } },
      { name: 'Payouts', ey: 'Getting paid', h: 'Paid by Interac e-Transfer', p: 'After the return window ends.',
        body: function () { return ui.field('interac', 'Interac email' + ui.tag(demo), { type: 'email', ph: 'Where your money goes', ac: 'email', small: demo ? 'Demo mode sends nothing.' : '' }); },
        next: function () {
          return A.commerce('PUT', '/v1/concierge/me/seller', { handover: v('hand'), town: v('town'), payoutEmail: v('interac') })
            .then(function (r) { seller = r.seller; paint(); return true; }, function (e) { throw { field: e.field === 'handover' ? 'hand' : e.field === 'payoutEmail' ? 'interac' : e.field, message: e.message }; });
        } },
      { name: 'Ready', ey: 'All set', h: 'Send your first item', p: 'Photos and a few words. We reply with an offer.', last: 'Start a request',
        body: function () { return ui.sum([['Handover', v('hand') === 'pickup' ? 'Pick up' : 'Drop off'], ['Town', v('town')], ['Payouts to', v('interac')]]); } },
    ];
  }

  // Deleting the account (the privacy policy's "Deleting your account"): one step in the same setup card, with what goes, and a
  // tick before the button works. The account service does the rest (DELETE /v1/me, its src/deleteAccount.js; Tokin, Jan 2:
  // "fix both risks"): it keeps the account while a Concierge request is under way and says so, deletes the Giddy's points
  // player itself, and deletes nothing if the points can't be reached; its database closes a store at once and Commerce removes
  // it 30 days later (migrations/005_signup.sql). Its message is shown as it comes.
  function deleteSteps() {
    return [
      { name: 'Delete', ey: 'Delete account', h: 'Delete your OFiD account?', p: 'This can\u2019t be undone.', last: 'Delete my account',
        body: function () {
          return ui.sum([['Devices', 'Signed out on every one'], ['Profile', v('name') ? 'Deleted now' : 'None saved'], ['Concierge', seller ? 'Deleted now' : 'Not set up'],
            ['Store', merchant ? merchant.displayName + ': closes now, removed in 30 days' : 'None'],
            ['Trip Sheet', 'Days saved to this account are deleted'], ['Giddy\u2019s points', 'Points, cards and unlocks deleted on every app']]) +
            '<p class="note">Signing in again with this email starts a new, empty account. We keep only what the law asks, such as tax records of store sales.</p>' +
            '<fieldset class="cq-choice" data-f="sure"><legend>Confirm</legend><label class="lean lean-left"><input type="checkbox" name="sure" value="yes" data-k="sure">I understand this deletes my account</label></fieldset>';
        },
        next: function () {
          if (!v('sure', []).length) throw { field: 'sure', message: 'Tick the box to delete your account.' };
          return A.accounts('DELETE', '/v1/me').then(function () { delete V.sure; if (engine() && engine().signOut) engine().signOut(); return A.signOut(); }, function (e) {
            throw { message: (e && e.message) || 'Your account wasn\u2019t deleted. Try again in a moment.' };
          }).then(function () { return true; });
        } },
    ];
  }

  var FLOWS = {
    profile: { title: 'Your account', steps: profileSteps, done: function () { S.toast('Profile saved'); } },
    business: { title: 'Set up a store', steps: businessSteps, done: function () { S.toast(demo ? 'Test store set up' : 'Store set up'); } },
    concierge: { title: 'Sell with Concierge', steps: conciergeSteps, done: function () { root.location.assign('/pages/concierge-request'); } },
    wallets: { title: 'Your wallets', steps: walletSteps, done: function () { load(); } },
    remove: { title: 'Delete account', steps: deleteSteps, done: function () { S.toast('Account deleted'); } },
  };
  var PRODUCTS = '/pages/products';   // the seller product editor (liquidity/seller/products.js, selling step 2)
  function open(id) {
    if (!options) { S.toast('One moment…'); load().then(function () { if (options) open(id); else S.toast('Setup isn’t reachable right now. Try again in a moment.'); }); return; }
    var f = FLOWS[id];
    if (id === 'business' && merchant) { root.location.assign(PRODUCTS); return; }   // set up already: on to its products
    var steps = f.steps();
    if (!A.signedIn()) { if (id === 'remove') return; steps.unshift(SIGN_IN); }
    S.open({ title: f.title, steps: steps, values: V, demo: demo, onDone: f.done });
  }
  page.ownerDocument.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-go]'); if (g) { S.close(); root.setTimeout(function () { open(g.dataset.go); }, 320); } });
  [].forEach.call(page.querySelectorAll('.peel'), function (wrap) { S.peel(wrap, function () { open(wrap.querySelector('[data-open]').dataset.open); }); });

  // ====================== 4. THE ACCOUNT PANEL ======================
  // The player name lives on the points engine. With the engine plugged in and answering, it's read with the account and saved
  // from the You step; without it the row says so and the You step carries on without it.
  var player = { read: false, name: '' };
  function engine() { return root.LiquiditySiteSession || null; }
  function readPlayer() {
    var E = engine();
    if (!E) return Promise.resolve();
    return E.call('GET', '/v1/me').then(function (r) {
      var p = r && r.status === 200 && r.body && r.body.profile;
      if (!p) return;
      player.read = true;
      player.name = p.guest || p.nameChosen === false ? '' : (p.name || '');
      if (V.player == null) V.player = player.name;
    }, function () {});
  }
  function savePlayer() {
    var name = String(v('player') || '').trim().replace(/\s+/g, ' '), E = engine();
    if (!name || name === player.name) return true;
    if (name.length < 3) throw { field: 'player', message: 'Use at least 3 letters for your player name.' };
    if (!E || !player.read) { S.toast('Player names can\u2019t be saved right now. Try again later.'); return true; }
    return E.call('PATCH', '/v1/me', { name: name }).then(function (r) {
      if (r && r.status === 200) { player.name = name; S.toast('Player name saved'); return true; }
      if (r && r.status === 400) throw { field: 'player', message: 'That player name can\u2019t be used. Try another.' };
      S.toast('Player name not saved. Try again later.'); return true;
    });
  }
  function fromProfile(p) { if (!p) return; ['name', 'phone', 'street', 'unit', 'city', 'region', 'postal'].forEach(function (k) { if (p[k] != null) V[k] = p[k]; }); }
  var loading = null, loaded = false;
  function load() {
    if (loading) return loading;
    var calls = [A.commercePublic('GET', '/v1/commerce/setup/options').then(function (o) { options = o; }, function () { options = null; })];
    if (A.signedIn()) calls.push(
      A.me().then(function (m) { me = m; }, function () { me = null; }),
      A.accounts('GET', '/v1/me/profile').then(function (r) { fromProfile(r.profile); }, function () {}),
      A.commerce('GET', '/v1/commerce/me/merchant').then(function (r) { merchant = r.merchant; }, function () {}),
      A.commerce('GET', '/v1/concierge/me/seller').then(function (r) { seller = r.seller; if (seller) { V.hand = seller.handover; V.town = seller.town; V.interac = seller.payoutEmail; } }, function () {}),
      A.commerce('GET', '/v1/commerce/me/payouts').then(function (r) { payouts = r; }, function () {}),
      A.accounts('GET', '/v1/me/wallets').then(fromWallets, function () {}),
      readPlayer());
    loading = Promise.all(calls).then(function () { loaded = true; paint(); }).then(function () { loading = null; }, function () { loading = null; });
    return loading;
  }
  function paint() {
    var box = root.document.getElementById('signupAccount');
    var on = A.signedIn();
    if (!on) { box.innerHTML = '<p class="signup-lead">Sign in with your email. We send a 6-digit code, no password.</p><button class="btn btn-primary" type="button" data-go="profile">Sign in</button>'; return; }
    // Before the account has loaded, the same four rows hold their place with a quiet dash, so nothing below moves when it arrives
    var s = merchant && (merchant.stores || [])[0], wait = !loaded ? '\u2013' : null;
    box.innerHTML = ui.sum([['Signed in as', wait || (me && me.emailHint)], ['Profile', wait || (v('name') ? 'Saved' : 'Not set')],
      ['Player name', wait || player.name || (player.read || !engine() ? 'Not set' : 'Not reachable')],
      ['Store', wait || (merchant ? merchant.displayName + (merchant.isTest ? ' (test)' : ' (opens soon)') : 'None yet')],
      ['Concierge', wait || (seller ? 'Ready to send items' : 'Not set up')], ['Wallets', wait || walletSummary()]]) +
      (merchant ? '<div class="btn-row"><a class="btn btn-primary" href="' + PRODUCTS + '">Your products</a></div>' : '') +
      '<div class="btn-row"><button class="btn" type="button" data-go="profile">Change player name</button><button class="btn" type="button" data-go="wallets">Your wallets</button></div>' +
      '<div class="btn-row"><button class="btn" type="button" id="signupOut">Sign out</button><button class="btn" type="button" id="signupOutAll">Sign out everywhere</button></div>' +
      '<div class="btn-row"><button class="btn" type="button" id="signupDelete" data-go="remove">Delete account</button></div>';
    root.document.getElementById('signupOut').onclick = function () { A.signOut(); };   // onChange below clears the page
    root.document.getElementById('signupOutAll').onclick = function () {
      A.signOutAll().then(function (r) { S.toast('Signed out on ' + (r.sessions || 1) + (r.sessions === 1 ? ' device' : ' devices')); }, function () { S.toast('Signed out here. Try Sign out everywhere again when you\u2019re online.'); });
    };
  }
  /** "2 linked, revenue 8czQ…vfGF", for the account panel */
  function walletSummary() {
    var n = wallets ? wallets.wallets.length : 0, W = root.LiquidityWalletLink;
    if (!n) return 'None linked';
    var rev = wallets.roles.revenue;
    return n + ' linked' + (rev && W ? ', revenue ' + W.short(rev) : '');
  }
  function reset() { loaded = false; me = merchant = seller = payouts = wallets = null; player = { read: false, name: '' }; Object.keys(V).forEach(function (k) { delete V[k]; }); if (demo) fillTest(); paint(); }
  A.onChange(function (on) { if (on) load(); else reset(); });   // here, or another tab

  // ====================== 5. DEMO MODE ======================
  var TEST = { name: 'Demo Tester', phone: '250 555 0100', street: '100 Test Street', city: 'Kelowna', region: 'BC', postal: 'V1Y 0A1',
    legal: 'Demo Toys', store: 'Demo Toy Shop', semail: 'demo@example.com', type: 'sole_proprietor', sells: ['physical'], bregion: 'BC', hand: 'dropoff', town: 'Kelowna' };
  function fillTest() { Object.keys(TEST).forEach(function (k) { if (!V[k] || !V[k].length) V[k] = TEST[k]; }); V.slug = V.slug || 'demo-' + Math.random().toString(36).slice(2, 7); }
  if (demo) {
    fillTest();
    var tab = root.document.getElementById('signupDemoTab');
    if (tab) { tab.classList.add('on'); root.document.documentElement.setAttribute('data-demo-tab', ''); }
  }

  // ====================== 6. START ======================
  // Arriving from a header's "Open a store" (liquidity/core.js): #store opens the store setup, as #concierge, #profile and #player
  // open theirs. The hash is taken off first, so a reload doesn't open it again. session.js has already taken any #acct=
  // hand-off code out of the address by now, so "#store&acct=..." reads as #store.
  var ARRIVE = { store: 'business', concierge: 'concierge', profile: 'profile', player: 'profile', wallets: 'wallets' };   // #player: Blinko's CHANGE MY NAME
  var arriving = ARRIVE[(root.location.hash || '').replace(/^#/, '').split('&')[0]];
  if (arriving) {
    try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) { /* old browser */ }
    A.ready.then(function () { open(arriving); });
  }
  // The panel is drawn at once, signed in or out as this browser already knows, so the page has its final layout from the start
  // and the cards below never move under a finger (Tokin, Jan 2: the sign-in card opened from a tap that the page's shift moved)
  paint();
  root.requestAnimationFrame(function () {
    var html = root.document.documentElement;
    if (!html.classList.contains('signup-wait')) return;
    html.classList.remove('signup-wait');
    var main = root.document.querySelector('main'); if (main) main.classList.add('lq-reveal');
  });
  A.ready.then(load);
})(window);

/* ================================================================
   End of liquidity/signup/signup.js
   ================================================================ */
