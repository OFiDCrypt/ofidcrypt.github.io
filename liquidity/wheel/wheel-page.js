/* Giddy's Daily Wheel page (wheel.html): the points engine's wheel (GET /v1/wheel, POST /v1/wheel/spin, POST /v1/wheel/practice),
   drawn by liquidity/wheel/wheel.js and reel.js. The engine picks every result; this page only shows it.

   Guests get one practice spin (it pays nothing), then the sign-in card: "Create an account to keep your points".
   A signed-in account gets one real spin a day (the UTC day; the page shows when the next one opens in the visitor's own time).
   The odds print along the bottom from what the engine sends, so they always match its settings (Madden, Dec 28).
   Turn the wheel off from the engine (settings wheel.enabled); remove it by taking out wheel.html and liquidity/wheel/. */
(function (root) {
  'use strict';
  var doc = root.document;
  var $ = function (id) { return doc.getElementById(id); };
  var S = root.LiquiditySiteSession;
  var PRACTICED = 'lq:wheel:practiced';
  var reduced = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var info = null, wheel = null, reel = null, busy = false, balance = null;
  var fmt = function (n) { return Number(n).toLocaleString('en-CA'); };
  var practiced = function () { try { return root.localStorage.getItem(PRACTICED) === '1'; } catch (e) { return false; } };
  var markPracticed = function () { try { root.localStorage.setItem(PRACTICED, '1'); } catch (e) { /* private mode */ } };

  // ---- messages (the site's info style: a short bold line, then plain text) ----
  function say(title, text, tag) {
    var box = $('wheel-result');
    box.replaceChildren();
    if (tag) { var t = doc.createElement('span'); t.className = 'wh-tag'; t.textContent = tag; box.appendChild(t); }
    if (title) { var b = doc.createElement('strong'); b.textContent = title; box.appendChild(b); }
    if (text) { var p = doc.createElement('p'); p.textContent = text; box.appendChild(p); }
  }
  var resetAt = function () { return info && info.resetsAt ? new Date(info.resetsAt) : null; };
  var resetClock = function () { var d = resetAt(); return d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; };
  function countdown() {
    var d = resetAt(); if (!d) return '';
    var ms = Math.max(0, d - Date.now()), h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return h + ' h ' + m + ' min';
  }

  // ---- what the button says ----
  function mode() {
    if (!info) return 'loading';
    if (!info.enabled) return 'off';
    if (info.canSpin) return 'ready';
    if (info.today && info.today.length) return 'spun';
    return 'guest';
  }
  function render() {
    var go = $('wheel-go'), hint = $('wheel-hint'), m = mode();
    go.disabled = busy || m === 'loading' || m === 'off' || m === 'spun';
    if (wheel) wheel.enable(!go.disabled);
    if (m === 'loading') { go.textContent = 'Loading the wheel\u2026'; hint.textContent = ''; }
    else if (m === 'off') { go.textContent = 'The wheel is resting'; hint.textContent = 'Check back soon.'; }
    else if (m === 'ready') { go.textContent = 'Spin today\u2019s wheel'; hint.textContent = 'One real spin a day.' + (balance !== null ? ' Balance: ' + fmt(balance) + ' points.' : ''); }
    else if (m === 'spun') { go.textContent = 'Next spin in ' + countdown(); hint.textContent = 'A new spin opens at ' + resetClock() + ' your time.' + (balance !== null ? ' Balance: ' + fmt(balance) + ' points.' : ''); }
    else if (practiced() || S.signedIn()) { go.textContent = 'Create an account to spin'; hint.textContent = 'Real spins need an account. They\u2019re free.'; }
    else { go.textContent = 'Try a practice spin'; hint.textContent = 'Practice spins are free and don\u2019t count.'; }
    $('wheel-reset').textContent = resetClock() || '\u2014';
    steps(m);
  }
  function steps(m) {
    var on = m === 'ready' || m === 'spun' ? '3' : (practiced() ? '2' : '1');
    doc.querySelectorAll('#wheel-steps li').forEach(function (li) { li.classList.toggle('is-on', li.dataset.s === on); });
  }

  // ---- the odds, in small print along the bottom ----
  function odds() {
    var seg = info.segments || [], mult = info.multipliers || [];
    var line = 'Every spin wins at least ' + fmt(Math.min.apply(null, seg)) + ' points, up to ' + fmt(Math.max.apply(null, seg)) +
      ' \u00d7 ' + Math.max.apply(null, mult) + '. Free to play, nothing to buy; prizes are Giddy\u2019s points only, with no cash value. ' +
      'One spin a day per account; a new spin opens at ' + resetClock() + ' your time (midnight UTC).';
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

  // ---- loading the wheel from the engine ----
  function load() {
    return S.call('GET', '/v1/wheel').then(function (r) {
      if (r.status !== 200 || !r.body || !Array.isArray(r.body.segments)) {
        say('The wheel can\u2019t reach the points server', 'Try again in a moment.');
        return render();
      }
      var first = !info;
      info = r.body;
      if (first) {
        wheel = root.LiquidityWheel.mount($('wheel'), { values: info.segments, unit: 'PTS', onTap: go });
        reel = root.LiquidityReel.mount($('reel'), { values: info.multipliers, label: 'MULTIPLIER', format: function (v) { return '\u00d7' + v; } });
        $('wheel-stage').classList.add('is-in');
      }
      var today = info.today && info.today[info.today.length - 1];
      if (today && !busy) {
        wheel.show(today.segment); reel.show(today.multiplier);
        say('Today: +' + fmt(today.points) + ' points', fmt(today.base) + ' \u00d7 ' + today.multiplier + '. Come back tomorrow for another spin.');
      }
      odds(); render();
    });
  }

  function showSignIn(lead, auto) {
    var box = $('wheel-signin');
    S.card(box, {
      focus: !auto,   // opened by itself after a practice spin: no keyboard popping up on a phone
      title: 'Create an account',
      lead: lead || 'Create a free account with your email and you get one real spin every day.',
      onDone: function () { box.classList.remove('is-open'); say('You\u2019re in', 'Your daily spin is ready.'); load(); },
    });
    box.classList.add('is-open');
    box.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }

  function play(spin) {
    return wheel.spinTo(spin.segment, { reduced: reduced })
      .then(function () { say(fmt(spin.base) + ' points', 'Now the multiplier\u2026'); return new Promise(function (r) { setTimeout(r, reduced ? 100 : 350); }); })
      .then(function () { return reel.rollTo(spin.multiplier, { reduced: reduced }); });
  }

  // ---- the button and the SPIN in the middle ----
  function go() {
    var m = mode();
    if (busy || m === 'loading' || m === 'off' || m === 'spun') return;
    if (m === 'guest' && (practiced() || S.signedIn())) return showSignIn();
    busy = true; render(); say('', 'Spinning\u2026');
    if (m === 'guest') {
      S.call('POST', '/v1/wheel/practice', {}).then(function (r) {
        if (r.status !== 200) { busy = false; say('Practice spins are resting', r.status === 429 ? 'Try again later.' : 'The points server did not answer. Try again in a moment.'); return render(); }
        var spin = r.body.spin;
        return play(spin).then(function () {
          busy = false; markPracticed();
          say(fmt(spin.base) + ' \u00d7 ' + spin.multiplier + ' = ' + fmt(spin.base * spin.multiplier) + ' points', 'Create an account to keep your points.', 'Practice, no points');
          render();
          setTimeout(function () { showSignIn('Keep your points: create a free account and you get one real spin every day.', true); }, reduced ? 200 : 900);
        });
      });
      return;
    }
    S.call('POST', '/v1/wheel/spin', {}).then(function (r) {
      var e = r.body && r.body.error;
      if (r.status === 403 && e && e.code === 'account_needed') { busy = false; render(); return showSignIn(); }
      if (r.status !== 200) { busy = false; say('The spin didn\u2019t go through', 'Nothing was spent. Try again in a moment.'); return render(); }
      var b = r.body, spin = b.spin;
      balance = b.points;
      info.resetsAt = b.resetsAt || info.resetsAt;
      var finish = function () {
        busy = false; info.canSpin = false; info.today = [spin];
        say(b.alreadySpun ? 'Today: +' + fmt(spin.points) + ' points' : '+' + fmt(spin.points) + ' points added', fmt(spin.base) + ' \u00d7 ' + spin.multiplier + '. Come back tomorrow for another spin.');
        render(); S.refreshChip();
      };
      if (b.alreadySpun) { wheel.show(spin.segment); reel.show(spin.multiplier); return finish(); }
      return play(spin).then(finish);
    });
  }

  $('wheel-go').addEventListener('click', go);
  render();
  load();
  if (S.signedIn()) S.refreshChip().then(function (me) { if (me && me.profile && typeof me.profile.points === 'number') { balance = me.profile.points; render(); } });
  setInterval(function () { if (mode() === 'spun') { if (resetAt() && Date.now() >= resetAt()) load(); else render(); } }, 30000);
})(window);
