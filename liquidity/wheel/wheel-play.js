/* Liquidity Daily Wheel play: the one shared piece every host loads (the website's giddys.ca/wheel, the Giddy's Shop app's
   once-a-day sheet, and Giddy's Blinko). It draws the wheel and reel (wheel.js, reel.js), asks the host's engine calls, and shows
   the engine's result; it never picks one. Look: the host's theme (brands/<brand>/wheel/look.css, or the app's own --wheel-*
   and --reel-* values) and the host's button classes. No libraries.

     const play = LiquidityWheelPlay.mount(element, {
       load:     () => Promise<wheel>,          // GET /v1/wheel answer
       spin:     () => Promise<answer>,         // POST /v1/wheel/spin answer; reject { status, code } (403 account_needed)
       practice: () => Promise<answer>,         // optional: POST /v1/wheel/practice (guests); left out: no practice spins
       guest:    () => boolean,                 // optional: this visitor has no account sign-in
       onNeedAccount: (lead, auto) => {},       // optional: the host shows its sign-in (after a practice spin, auto is true)
       onSignIn: () => {},                      // optional: guests see "Already have an account? Sign in" under the button
       onChange: (wheel, mode) => {},           // optional: after every change (the host's own odds line, steps, etc.)
       onSpun:   (answer) => {},                // optional: a real spin finished showing (refresh the host's points)
       buttonClass: 'btn btn-primary btn-lg',   // the host's main button
       practiceKey: 'lq:wheel:practiced',       // where this browser remembers its one practice spin
     });
     play.reload();  play.info();  play.mode();  play.destroy();

   mode(): 'loading', 'off', 'guest', 'ready' (a real spin is waiting) or 'spun' (today's spin is done). */
(function (root) {
  'use strict';
  if (root.LiquidityWheelPlay) return;
  var doc = root.document;
  var fmt = function (n) { return Number(n).toLocaleString('en-CA'); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  function mount(host, opts) {
    var reduced = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var key = opts.practiceKey || 'lq:wheel:practiced';
    var info = null, wheel = null, reel = null, busy = false, balance = null, timer = null;
    var practiced = function () { try { return root.localStorage.getItem(key) === '1'; } catch (e) { return false; } };
    var markPracticed = function () { try { root.localStorage.setItem(key, '1'); } catch (e) { /* private mode */ } };
    var isGuest = function () { return opts.guest ? !!opts.guest() : false; };

    host.classList.add('lqw-play');
    host.innerHTML = '<div class="lqw-stage"><div class="lqw-wheelbox"></div><div class="lqw-reelbox"><div class="lqw-reel"></div><span>Multiplier</span></div></div>' +
      '<div class="lqw-result" aria-live="polite"></div>' +
      '<div class="lqw-actions"><button type="button" disabled></button><p class="lqw-hint"></p>' +
      (opts.onSignIn ? '<p class="lqw-hint lqw-have" hidden>Already have an account? <button type="button" class="lqw-link">Sign in</button></p>' : '') + '</div>';
    var stage = host.querySelector('.lqw-stage'), result = host.querySelector('.lqw-result');
    var go = host.querySelector('.lqw-actions button'), hint = host.querySelector('.lqw-hint'), have = host.querySelector('.lqw-have');
    if (have) have.querySelector('button').addEventListener('click', function () { opts.onSignIn(); });
    go.className = opts.buttonClass || 'btn btn-primary btn-lg';

    // ---- what it says (the site's info style: a short bold line, then plain text) ----
    function say(title, text, tag) {
      result.replaceChildren();
      if (tag) { var t = doc.createElement('span'); t.className = 'lqw-tag'; t.textContent = tag; result.appendChild(t); }
      if (title) { var b = doc.createElement('strong'); b.textContent = title; result.appendChild(b); }
      if (text) { var p = doc.createElement('p'); p.textContent = text; result.appendChild(p); }
    }
    var resetAt = function () { return info && info.resetsAt ? new Date(info.resetsAt) : null; };
    var resetClock = function () { var d = resetAt(); return d ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; };
    function countdown() {
      var d = resetAt(); if (!d) return '';
      var ms = Math.max(0, d - Date.now());
      return Math.floor(ms / 36e5) + ' h ' + Math.floor(ms % 36e5 / 6e4) + ' min';
    }
    function mode() {
      if (!info) return 'loading';
      if (!info.enabled) return 'off';
      if (info.canSpin) return 'ready';
      if (info.today && info.today.length) return 'spun';
      return 'guest';
    }
    var withBalance = function (t) { return t + (balance !== null ? ' Balance: ' + fmt(balance) + ' points.' : ''); };
    function render() {
      var m = mode();
      go.disabled = busy || m === 'loading' || m === 'off' || m === 'spun';
      if (have) have.hidden = m !== 'guest';   // the sign-in line: guests only
      if (wheel) wheel.enable(!go.disabled);
      if (m === 'loading') { go.textContent = 'Loading the wheel\u2026'; hint.textContent = ''; }
      else if (m === 'off') { go.textContent = 'The wheel is resting'; hint.textContent = 'Check back soon.'; }
      else if (m === 'ready') { go.textContent = 'Spin today\u2019s wheel'; hint.textContent = withBalance('One real spin a day.'); }
      else if (m === 'spun') { go.textContent = 'Next spin in ' + countdown(); hint.textContent = withBalance('A new spin opens at ' + resetClock() + ' your time.'); }
      else if (!opts.practice || practiced() || !isGuest()) { go.textContent = 'Create an account to spin'; hint.textContent = 'Real spins need an account. They\u2019re free.'; }
      else { go.textContent = 'Try a practice spin'; hint.textContent = 'Practice spins are free and don\u2019t count.'; }
      if (opts.onChange) opts.onChange(info, m);
    }

    function load() {
      return Promise.resolve().then(opts.load).then(function (w) {
        if (!w || !Array.isArray(w.segments)) throw { status: 0 };
        var first = !info;
        info = w;
        if (first) {
          wheel = root.LiquidityWheel.mount(stage.querySelector('.lqw-wheelbox'), { values: info.segments, unit: 'PTS', onTap: press });
          reel = root.LiquidityReel.mount(stage.querySelector('.lqw-reel'), { values: info.multipliers, label: 'MULTIPLIER', format: function (v) { return '\u00d7' + v; } });
          stage.classList.add('is-in');
        }
        var today = info.today && info.today[info.today.length - 1];
        if (today && !busy) {
          wheel.show(today.segment); reel.show(today.multiplier);
          say('Today: +' + fmt(today.points) + ' points', fmt(today.base) + ' \u00d7 ' + today.multiplier + '. Come back tomorrow for another spin.');
        }
        render();
      }).catch(function () { say('The wheel can\u2019t reach the points server', 'Try again in a moment.'); render(); });
    }

    function show(spin) {
      return wheel.spinTo(spin.segment, { reduced: reduced })
        .then(function () { say(fmt(spin.base) + ' points', 'Now the multiplier\u2026'); return wait(reduced ? 100 : 350); })
        .then(function () { return reel.rollTo(spin.multiplier, { reduced: reduced }); });
    }

    function needAccount(lead, auto) { if (opts.onNeedAccount) opts.onNeedAccount(lead, auto); }

    function press() {
      var m = mode();
      if (busy || m === 'loading' || m === 'off' || m === 'spun') return;
      if (m === 'guest' && (!opts.practice || practiced() || !isGuest())) return needAccount();
      busy = true; render(); say('', 'Spinning\u2026');
      if (m === 'guest') {
        Promise.resolve().then(opts.practice).then(function (b) {
          var spin = b.spin;
          return show(spin).then(function () {
            busy = false; markPracticed();
            say(fmt(spin.base) + ' \u00d7 ' + spin.multiplier + ' = ' + fmt(spin.base * spin.multiplier) + ' points', 'Create an account to keep your points.', 'Practice, no points');
            render();
            return wait(reduced ? 200 : 900).then(function () { needAccount('Keep your points: create a free account and you get one real spin every day.', true); });
          });
        }).catch(function (e) {
          busy = false; say('Practice spins are resting', e && e.status === 429 ? 'Try again later.' : 'The points server did not answer. Try again in a moment.'); render();
        });
        return;
      }
      Promise.resolve().then(opts.spin).then(function (b) {
        var spin = b.spin;
        balance = typeof b.points === 'number' ? b.points : balance;
        info.resetsAt = b.resetsAt || info.resetsAt;
        var finish = function () {
          busy = false; info.canSpin = false; info.today = [spin];
          say(b.alreadySpun ? 'Today: +' + fmt(spin.points) + ' points' : '+' + fmt(spin.points) + ' points added', fmt(spin.base) + ' \u00d7 ' + spin.multiplier + '. Come back tomorrow for another spin.');
          render();
          if (opts.onSpun) opts.onSpun(b);
        };
        if (b.alreadySpun) { wheel.show(spin.segment); reel.show(spin.multiplier); return finish(); }
        return show(spin).then(finish);
      }).catch(function (e) {
        busy = false;
        if (e && e.status === 403 && e.code === 'account_needed') { render(); return needAccount(); }
        say('The spin didn\u2019t go through', 'Nothing was spent. Try again in a moment.'); render();
      });
    }

    go.addEventListener('click', press);
    render();
    var loaded = load();
    // The countdown and the new day: a fresh spin opens by itself at the reset time
    timer = setInterval(function () { if (mode() === 'spun') { if (resetAt() && Date.now() >= resetAt()) load(); else render(); } }, 30000);

    return {
      ready: loaded,
      reload: load,
      info: function () { return info; },
      mode: mode,
      setBalance: function (n) { if (typeof n === 'number') { balance = n; render(); } },
      destroy: function () {
        clearInterval(timer);
        if (wheel) wheel.destroy(); if (reel) reel.destroy();
        host.innerHTML = ''; host.classList.remove('lqw-play');
      },
    };
  }

  root.LiquidityWheelPlay = { mount: mount };
})(window);
