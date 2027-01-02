/* Giddy's Leaderboard page (leaderboard.html): the points engine's panel (liquidity-panel.js, a copy kept unchanged) for the
   website, as the Giddy's Shop app's Points tab mounts it, plus a sign-in card above it.

   Sign-in goes only through liquidity/account/sign-in.js (the account service, team 2's main sign-in): email code, then a
   60-second token that the panel hands the points engine (panel.withAccount), the same steps as Giddy's Blinko. The account
   session ends right after; this browser keeps only the points engine's own key, as the apps do.
   The header and menu picture (liquidity/core.js, section 5) shows the signed-in name. Sign out forgets this browser's key.
   Signed in or not is the one website answer (liquidity/points/site-session.js, Dec 30), so the bell, the wheel offer and any
   later page feature agree with this page; a sign-in or sign-out here is told to them (tell()). Signed in, a clock button
   beside the name opens the points history (liquidity/points/points-history.js; Madden, Dec 30).
   Signed in, a Notifications card under it holds the daily spin reminder switch (liquidity/wheel/daily-remind.js; Madden, Dec 31:
   "a way to reset that in the shop account/leaderboards panel section"), the same switch as Settings in the Giddy's Shop app. */
(function (root) {
  'use strict';
  var doc = root.document;
  var APP = 'giddys-shop';
  var FLAG = 'lq:' + APP + ':signed-in';   // this browser signed in with an email (the panel's key alone could be a guest's)
  var store = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    remove: function (k) { try { root.localStorage.removeItem(k); } catch (e) { /* private mode */ } },
  };
  var signIn = root.LiquiditySignIn;
  var box = doc.getElementById('signin');
  var panel = null, me = null;
  var step = { name: 'email', email: '', busy: false, message: '' };

  var hasAccount = function (m) { return !!(m && Array.isArray(m.apps) && m.apps.some(function (a) { return a && a.provider === 'account'; })); };
  // The one signed-in check (liquidity/points/site-session.js, Dec 30), plus the panel's own live answer, which can be newer
  var S = function () { return root.LiquiditySiteSession; };
  var signedIn = function () { return (S() ? S().signedIn() : store.get(FLAG) === '1') || hasAccount(me); };
  var tell = function () { if (S()) S().notify(); };   // the rest of the page (bell, wheel offer, header picture) hears the change

  // Points history (Madden, Dec 30: "move the points history to leaderboard/account"): the clock button beside "Signed in as"
  // opens liquidity/points/points-history.js, read through the shared session's calls. Loaded on the first tap only.
  var history = null;
  function openHistory() {
    if (!S()) return;
    (history ? Promise.resolve(history) : import('/liquidity/points/points-history.js?v=2026-12-30c').then(function (m) { history = m.createPointsHistory({ call: S().call }); return history; }))
      .then(function (h) { h.open(); });
  }
  function clock() {
    var b = el('button', { class: 'hist-btn', type: 'button', title: 'Points history', 'aria-label': 'Points history', onclick: openHistory });
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
    return b;
  }
  // The account picture (liquidity/core.js): the points engine sends the player's picture as profile.avatarUrl (GET /v1/me).
  // profile.picture was read here before, which the engine never sends (the same fix as the Giddy's Shop app's native/points.js).
  function showChip() {
    var p = me && me.profile;
    if (root.LiquidityAccount) root.LiquidityAccount.set(signedIn() && p ? { name: p.guest ? 'Giddy\u2019s player' : p.name, picture: p.avatarUrl || p.picture || '' } : null);
  }

  function mount() {
    // Behind the shared loading frame (liquidity/points/panel-wait.js), so the page neither pops in nor jumps when it lands
    var mountPanel = root.LiquidityPanelWait ? root.LiquidityPanelWait.mount : root.LiquidityPanel.mount;
    panel = mountPanel(doc.getElementById('points'), {
      engine: root.GIDDYS_SERVERS.points,
      app: APP,
      client: 'web',
      device: 'Website',
      title: 'Your points',
      sections: ['account', 'boards', 'apps', 'share'],
      // short: once Blinko is on this account the panel greys this button out as "Blinko linked" (Madden, Dec 27)
      // codeText: the code from another app reads "Link an app" (Madden, Jan 2: the longer default wrapped), as in the Giddy's Shop app
      linkApps: [{ app: 'blinko', name: 'Giddy\u2019s Blinko', short: 'Blinko', codeText: 'Link an app', open: function (token) { root.location.href = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token); } }],
      onChange: function (m) { me = m; showChip(); draw(); tell(); },
      onAccountDeleted: function () { store.remove(FLAG); me = null; if (history) history.reset(); showChip(); draw(); tell(); },
    });
  }

  // ---- the sign-in card (the panel's own classes, so no new look) ----
  function el(tag, attrs, kids) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return n;
  }
  // The picture under the sign-in message (Madden, Dec 27: his own art of Giddy on the moon). It fades in once loaded, never pops in.
  function signInArt() {
    return el('figure', { class: 'lb-signin-art' }, [
      el('img', { src: '/brands/ofidcrypt/media/giddy-on-the-moon.webp', alt: 'Giddy on the moon', width: '1080', height: '720', decoding: 'async', onload: function (e) { e.target.classList.add('is-in'); } }),
    ]);
  }
  function draw() {
    if (!box || !signIn) return;
    var kids;
    if (signedIn()) {
      var p = me && me.profile;
      // Green dot, then "Signed in as <name>"; Sign out, then the points history clock at the right (Madden, Dec 30)
      kids = [el('div', { class: 'lq-card lq-row lq-between lb-signed' }, [
        el('span', null, [el('span', { class: 'lq-status lq-online lb-signed-dot', 'aria-hidden': 'true' }, [el('span', { class: 'lq-dot' })]),
          'Signed in', p && !p.guest ? ' as ' : '', p && !p.guest ? el('b', { text: p.name }) : null]),
        el('span', { class: 'lb-signed-end' }, [
          el('button', { class: 'lq-link', type: 'button', onclick: signOutHere, text: 'Sign out' }),
          S() ? clock() : null,
        ]),
      ])];
      var remind = reminderCard();
      if (remind) kids.push(remind);
    } else if (step.name === 'email') {
      var email = el('input', { class: 'lq-input', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', 'aria-label': 'Email address', value: step.email });
      kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); sendCode(email.value.trim()); } }, [
        el('h3', { text: 'Sign in' }),
        el('p', { class: 'lq-muted', text: 'Sign in with your email to keep your points and see where you stand. We send you a 6-digit code. Kids: ask a parent to use their email.' }),
        signInArt(),
        email,
        el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Send code' }),
      ])];
    } else {
      var code = root.LiquidityCodeBoxes.field(function (c) { verify(c); });   // the shared six boxes (liquidity/account/code-boxes.js)
      kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); verify(code.value()); } }, [
        el('h3', { text: 'Check your email' }),
        el('p', { class: 'lq-muted', text: 'Type the 6-digit code we sent to ' + step.email + '.' }),
        code.el,
        el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Sign in' }),
        el('button', { class: 'lq-link', type: 'button', onclick: function () { step = { name: 'email', email: step.email, busy: false, message: '' }; draw(); }, text: 'Use another email' }),
      ])];
    }
    if (step.message) kids.push(el('p', { class: 'lq-message', role: 'alert', text: step.message }));
    box.replaceChildren.apply(box, kids);
  }
  // The daily spin reminder (Dec 31): "Spin reminder: On/Off" for the account, kept on the points engine so the app agrees.
  // Built once and kept, so the sign-in card's redraws (chip, name) don't rebuild it or ask the engine again.
  var remindCard = null;
  function reminderCard() {
    var R = root.LiquidityWheelRemind;
    if (!R || !S()) return null;
    if (!remindCard) {
      var engine = function (method, path, body) {
        return S().call(method, path, body).then(function (r) { if (r.status >= 200 && r.status < 300) return r.body; throw { status: r.status }; });
      };
      remindCard = el('div', { class: 'lq-card lb-remind' }, [
        el('h3', { text: 'Notifications' }),
        R.settingsRow({
          className: 'lb-remind-row', btn: 'lq-btn lb-remind-btn', on: 'lq-primary', noteClass: 'lq-muted',
          load: function () { return engine('GET', '/v1/wheel'); },
          post: function (on) { return engine('POST', '/v1/wheel/remind', { on: on }); },
        }),
      ]);
    }
    return remindCard;
  }
  function busy(on, message) { step.busy = on; step.message = message || ''; draw(); }

  function sendCode(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return busy(false, 'That does not look like an email address.');
    step.email = email; busy(true);
    signIn.emailStart(email)
      .then(function () { step.name = 'code'; busy(false); })
      .catch(function (e) { busy(false, e.message || 'Could not send the code. Try again in a moment.'); });
  }

  function verify(code) {
    busy(true);
    var session = null;
    signIn.emailVerify(step.email, code)
      .then(function (acct) { session = acct.accessToken; return signIn.engineToken(session); })
      .then(function (token) { return panel.withAccount(token, false); })
      .then(function (r) {
        if (r.ok || !r.preview) return r;
        // This browser already has points of its own: bring them into the account only on a yes
        if (!root.confirm('This browser has Giddy\u2019s points of its own. Bring them into your account?')) return { ok: false, code: 'kept_apart' };
        return signIn.engineToken(session).then(function (t) { return panel.withAccount(t, true); });
      })
      .then(function (r) {
        if (!r.ok) return busy(false, r.code === 'account_has_player'
          ? 'Your email account has its own points. Sign in on a new browser, or use Link another app to join the two.'
          : r.code === 'kept_apart' ? 'Not signed in. This browser kept its own points.' : 'The points server did not answer. Try again in a moment.');
        store.set(FLAG, '1'); step = { name: 'email', email: '', busy: false, message: '' }; showChip(); draw(); tell();
      })
      .catch(function (e) {
        busy(false, e.code === 'wrong_code' || e.code === 'bad_code' ? (e.message || 'Code not accepted. Check the email and try again.') : (e.message || 'Not signed in. Try again in a moment.'));
      })
      .then(function () { if (session) signIn.signOut(session).catch(function () {}); });   // only the points engine's session stays
  }

  function signOutHere() {
    ['lq:' + APP + ':account', 'lq:' + APP + ':me', FLAG].forEach(store.remove);
    if (S()) S().signOut();   // the shared session forgets its key too, and tells the rest of the page
    if (history) history.reset();
    remindCard = null;   // the next account asks the engine for its own choice
    me = null; showChip();
    if (panel) panel.destroy();
    mount(); draw();
  }

  mount(); draw();
})(window);
