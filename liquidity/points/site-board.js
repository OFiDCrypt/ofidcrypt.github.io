/* Giddy's Leaderboard page (leaderboard.html): the points engine's panel (liquidity-panel.js, a copy kept unchanged) for the
   website, as the Giddy's Shop app's Points tab mounts it, plus a sign-in card above it.

   Sign-in goes only through liquidity/account/sign-in.js (the account service, team 2's main sign-in): email code, then a
   60-second token that the panel hands the points engine (panel.withAccount), the same steps as Giddy's Blinko. The account
   session ends right after; this browser keeps only the points engine's own key, as the apps do.
   The header and menu picture (liquidity/core.js, section 5) shows the signed-in name. Sign out forgets this browser's key. */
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
  var signedIn = function () { return store.get(FLAG) === '1' || hasAccount(me); };
  function showChip() {
    var p = me && me.profile;
    if (root.LiquidityAccount) root.LiquidityAccount.set(signedIn() && p ? { name: p.guest ? 'Giddy\u2019s player' : p.name, picture: p.picture } : null);
  }

  // While the first answer from the points engine is on its way: the panel's own frame with placeholder lines and the shared holo
  // pass (liquidity/loading.css), so nothing pops in. When the panel knows it is online or offline, the frame gives way to it and
  // the panel eases in (lq-reveal). The panel itself is the engine's copy, untouched; it is mounted out of sight until then.
  function placeholder() {
    var line = function (w) { return el('span', { class: 'lq-ph', style: 'height:12px;width:' + w }); };
    var rows = [0, 1, 2, 3, 4, 5].map(function (i) {
      return el('li', null, [line('22px'), el('span', { class: 'lq-row-name' }, [line((52 - (i % 3) * 8) + '%')]), line('44px')]);
    });
    return el('section', { class: 'lq-panel lb-wait', 'aria-busy': 'true', 'aria-label': 'Loading your points' }, [
      el('header', { class: 'lq-head' }, [el('h2', { text: 'Your points' }), el('span', { class: 'lq-ph', style: 'height:22px;width:70px;border-radius:999px' })]),
      el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [line('80%'), el('span', { class: 'lq-ph', style: 'height:40px;margin-top:12px;border-radius:999px' }), el('span', { class: 'lq-ph', style: 'height:38px;margin-top:10px;border-radius:12px' })]),
      el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [
        el('h3', { text: 'Leaderboards' }),
        el('div', { class: 'lq-tabs' }, [el('span', { class: 'lq-ph', style: 'height:28px;width:96px;border-radius:999px' })]),
        el('ol', { class: 'lq-rows' }, rows),
      ]),
    ]);
  }
  function whenReady(holder, wait) {
    var done = false;
    var show = function () {
      if (done) return; done = true; obs.disconnect(); clearTimeout(t);
      wait.remove();
      holder.hidden = false;
      var box = holder.querySelector('.lq-panel');
      if (box) box.classList.add('lq-reveal');
    };
    var ready = function () { return holder.querySelector('.lq-status:not(.lq-checking)'); };
    var obs = new MutationObserver(function () { if (ready()) show(); });
    obs.observe(holder, { childList: true, subtree: true });
    var t = setTimeout(show, 8000);   // the engine never answered: show the panel as it is (it says Offline itself)
    if (ready()) show();
  }

  function mount() {
    var target = doc.getElementById('points');
    var wait = placeholder(), holder = el('div', { hidden: true });
    target.replaceChildren(wait, holder);
    whenReady(holder, wait);
    panel = root.LiquidityPanel.mount(holder, {
      engine: root.GIDDYS_SERVERS.points,
      app: APP,
      client: 'web',
      device: 'Website',
      title: 'Your points',
      sections: ['account', 'boards', 'apps', 'share'],
      linkApps: [{ app: 'blinko', name: 'Giddy\u2019s Blinko', open: function (token) { root.location.href = 'https://blinko.giddys.ca/#link=' + encodeURIComponent(token); } }],
      onChange: function (m) { me = m; showChip(); draw(); },
      onAccountDeleted: function () { store.remove(FLAG); me = null; showChip(); draw(); },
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
  // The "ask a parent" picture under the sign-in message (Madden, Dec 27): an original drawing with the real Giddy's logo on the
  // child's shirt. Both fade in once loaded, never pop in.
  function whisper() {
    var fade = function (e) { e.target.classList.add('is-in'); };
    return el('figure', { class: 'lb-whisper', 'aria-hidden': 'true' }, [
      el('img', { src: '/liquidity/points/ask-a-parent.svg', alt: '', width: '320', height: '180', decoding: 'async', onload: fade }),
      el('img', { class: 'lb-whisper-logo', src: '/brands/ofidcrypt/media/giddys-logo-512.png', alt: '', width: '64', height: '64', decoding: 'async', onload: fade }),
    ]);
  }
  function draw() {
    if (!box || !signIn) return;
    var kids;
    if (signedIn()) {
      var p = me && me.profile;
      kids = [el('div', { class: 'lq-card lq-row lq-between' }, [
        el('span', null, ['Signed in', p && !p.guest ? ' as ' : '', p && !p.guest ? el('b', { text: p.name }) : null]),
        el('button', { class: 'lq-link', type: 'button', onclick: signOutHere, text: 'Sign out' }),
      ])];
    } else if (step.name === 'email') {
      var email = el('input', { class: 'lq-input', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', 'aria-label': 'Email address', value: step.email });
      kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); sendCode(email.value.trim()); } }, [
        el('h3', { text: 'Sign in' }),
        el('p', { class: 'lq-muted', text: 'Sign in with your email to keep your points and see where you stand. We send you a 6-digit code. Kids: ask a parent to use their email.' }),
        whisper(),
        email,
        el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Send code' }),
      ])];
    } else {
      var code = el('input', { class: 'lq-input', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '123456', 'aria-label': 'Code from the email' });
      kids = [el('form', { class: 'lq-card', onsubmit: function (e) { e.preventDefault(); verify(code.value); } }, [
        el('h3', { text: 'Check your email' }),
        el('p', { class: 'lq-muted', text: 'Type the 6-digit code we sent to ' + step.email + '.' }),
        code,
        el('button', { class: 'lq-btn lq-primary', type: 'submit', disabled: step.busy, text: 'Sign in' }),
        el('button', { class: 'lq-link', type: 'button', onclick: function () { step = { name: 'email', email: step.email, busy: false, message: '' }; draw(); }, text: 'Use another email' }),
      ])];
    }
    if (step.message) kids.push(el('p', { class: 'lq-message', role: 'alert', text: step.message }));
    box.replaceChildren.apply(box, kids);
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
        store.set(FLAG, '1'); step = { name: 'email', email: '', busy: false, message: '' }; showChip(); draw();
      })
      .catch(function (e) {
        busy(false, e.code === 'wrong_code' || e.code === 'bad_code' ? (e.message || 'Code not accepted. Check the email and try again.') : (e.message || 'Not signed in. Try again in a moment.'));
      })
      .then(function () { if (session) signIn.signOut(session).catch(function () {}); });   // only the points engine's session stays
  }

  function signOutHere() {
    ['lq:' + APP + ':account', 'lq:' + APP + ':me', FLAG].forEach(store.remove);
    me = null; showChip();
    if (panel) panel.destroy();
    mount(); draw();
  }

  mount(); draw();
})(window);
