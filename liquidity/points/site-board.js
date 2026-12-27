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

  // While the first answer from the points engine is on its way: the panel's own frame, built from the panel's own classes with the
  // same words as the signed-out view but drawn as placeholder shapes (.lb-wait .lq-fill), so every block is the size it will be,
  // with the shared holo pass over it (liquidity/loading.css). When the panel knows it is online or offline it crossfades in, in
  // place, and the box eases from the frame's height to the panel's (a board with rows is taller than its empty line), so nothing
  // below jumps (Madden, Dec 27). The panel itself is the engine's copy, untouched; it is mounted out of sight until then.
  function placeholder() {
    var fill = function (tag, cls, text) { return el(tag, { class: (cls ? cls + ' ' : '') + 'lq-fill', 'aria-hidden': 'true' }, [el('span', { text: text })]); };
    return el('section', { class: 'lq-panel lb-wait', 'aria-busy': 'true', 'aria-label': 'Loading your points' }, [
      el('header', { class: 'lq-head' }, [el('h2', { text: 'Your points' }), fill('span', 'lq-status', 'Online')]),
      el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [
        fill('p', '', 'Collect points here and spend them in every Giddy\u2019s app.'),
        fill('div', 'lq-btn lq-primary', 'Play for points'),
        el('div', { class: 'lq-row' }, [fill('div', 'lq-input', 'Code from another app'), fill('div', 'lq-btn', 'Use code')]),
      ]),
      el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [
        el('h3', { text: 'Leaderboards' }),
        el('div', { class: 'lq-tabs' }, [fill('div', 'lq-tab', 'Giddy\u2019s'), fill('div', 'lq-tab lq-right', 'Week'), fill('div', 'lq-tab', 'All time')]),
        fill('p', 'lq-muted', 'No one on this board yet.'),
      ]),
    ]);
  }
  function whenReady(target, holder, wait) {
    var done = false;
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var show = function () {
      if (done) return; done = true; obs.disconnect(); clearTimeout(t); clearTimeout(settle);
      if (calm) { wait.remove(); holder.hidden = false; return; }
      var from = target.offsetHeight;
      target.classList.add('lb-swap');
      target.style.height = from + 'px';
      holder.hidden = false;                       // laid over the frame (.lb-swap > div), see-through to start
      var to = holder.offsetHeight;
      requestAnimationFrame(function () {
        target.classList.add('lb-swap-in');        // frame fades out, panel fades in, both in place
        target.style.height = to + 'px';           // and the box eases to the panel's height
      });
      setTimeout(function () { wait.remove(); target.classList.remove('lb-swap', 'lb-swap-in'); target.style.height = ''; }, 360);
    };
    // Ready once the panel says online or offline and has stopped redrawing for a moment: its board arrives just after its
    // status, and showing it in between would let the rows push the page down after the swap.
    var ready = function () { return holder.querySelector('.lq-status:not(.lq-checking)'); };
    var settle = null;
    var check = function () { if (!ready()) return; clearTimeout(settle); settle = setTimeout(show, 300); };
    var obs = new MutationObserver(check);
    obs.observe(holder, { childList: true, subtree: true });
    var t = setTimeout(show, 8000);   // the engine never answered: show the panel as it is (it says Offline itself)
    check();
  }

  function mount() {
    var target = doc.getElementById('points');
    var wait = placeholder(), holder = el('div', { hidden: true });
    target.replaceChildren(wait, holder);
    whenReady(target, holder, wait);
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
      kids = [el('div', { class: 'lq-card lq-row lq-between' }, [
        el('span', null, ['Signed in', p && !p.guest ? ' as ' : '', p && !p.guest ? el('b', { text: p.name }) : null]),
        el('button', { class: 'lq-link', type: 'button', onclick: signOutHere, text: 'Sign out' }),
      ])];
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
