/* Giddy's Daily Wheel page (wheel.html): the website's host for the shared wheel (liquidity/wheel/wheel-play.js). This file only
   wires the page: the points engine calls through liquidity/points/site-session.js, the sign-in card, the "How it works" steps,
   the reset time and the odds in small print (Madden, Dec 28), which print from what the engine sends so they always match.
   Guests get one practice spin, then the sign-in card. Remove the wheel by taking out wheel.html and liquidity/wheel/. */
(function (root) {
  'use strict';
  var doc = root.document;
  var $ = function (id) { return doc.getElementById(id); };
  var S = root.LiquiditySiteSession;
  var fmt = function (n) { return Number(n).toLocaleString('en-CA'); };
  // The engine's answers as the shared module wants them: the body, or a rejection { status, code }
  var ask = function (method, path) {
    return S.call(method, path, method === 'POST' ? {} : undefined).then(function (r) {
      if (r.status >= 200 && r.status < 300 && r.body) return r.body;
      throw { status: r.status, code: r.body && r.body.error && r.body.error.code };
    });
  };
  var clock = function (iso) { return iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; };

  function odds(info) {
    var seg = info.segments || [], mult = info.multipliers || [];
    var line = 'Every spin wins at least ' + fmt(Math.min.apply(null, seg)) + ' points, up to ' + fmt(Math.max.apply(null, seg)) +
      ' \u00d7 ' + Math.max.apply(null, mult) + '. Free to play, nothing to buy; prizes are Giddy\u2019s points only, with no cash value. ' +
      'One spin a day per account; a new spin opens at ' + clock(info.resetsAt) + ' your time.';
    var pct = function (vals, w, label) {
      var total = w.reduce(function (a, b) { return a + b; }, 0), by = {};
      vals.forEach(function (v, i) { by[v] = (by[v] || 0) + w[i]; });
      return Object.keys(by).sort(function (a, b) { return a - b; }).map(function (v) { return label(v) + ' ' + Math.round(by[v] / total * 1000) / 10 + '%'; }).join(', ');
    };
    if (Array.isArray(info.segmentWeights) && info.segmentWeights.length === seg.length && Array.isArray(info.multiplierWeights) && info.multiplierWeights.length === mult.length) {
      line = 'Odds per spin. Wheel: ' + pct(seg, info.segmentWeights, function (v) { return fmt(v) + ' points'; }) +
        '. Multiplier: ' + pct(mult, info.multiplierWeights, function (v) { return '\u00d7' + v; }) + '. ' + line;
    }
    $('wheel-odds').textContent = line;
  }

  var play = null;
  // One email code sign-in for both: a new account or one from Blinko, Trip Sheet or the shop app (one account across the apps)
  function showSignIn(lead, auto, returning) {
    var box = $('wheel-signin');
    S.card(box, {
      focus: !auto,   // opened by itself after a practice spin: no keyboard popping up on a phone
      title: returning ? 'Sign in' : 'Create an account',
      lead: returning ? 'Use the email you sign in with on Giddy\u2019s, Blinko or the shop app.' : (lead || 'Create a free account with your email and you get one real spin every day.'),
      onDone: function () { box.classList.remove('is-open'); play.reload(); },
    });
    box.classList.add('is-open');
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  play = root.LiquidityWheelPlay.mount($('wheel-play'), {
    load: function () { return ask('GET', '/v1/wheel'); },
    spin: function () { return ask('POST', '/v1/wheel/spin'); },
    practice: function () { return ask('POST', '/v1/wheel/practice'); },
    guest: function () { return !S.signedIn(); },
    onNeedAccount: showSignIn,
    onSignIn: function () { showSignIn(null, false, true); },
    onSpun: function () { S.refreshChip(); },
    onChange: function (info, mode) {
      if (!info) return;
      $('wheel-reset').textContent = clock(info.resetsAt) || '\u2014';
      var practiced = false; try { practiced = root.localStorage.getItem('lq:wheel:practiced') === '1'; } catch (e) { /* private mode */ }
      var on = mode === 'ready' || mode === 'spun' ? '3' : (practiced ? '2' : '1');
      doc.querySelectorAll('#wheel-steps li').forEach(function (li) { li.classList.toggle('is-on', li.dataset.s === on); });
      odds(info);
    },
  });
  if (S.signedIn()) S.refreshChip().then(function (me) { if (me && me.profile) play.setBalance(me.profile.points); });
})(window);
