/* Liquidity daily spin reminder: whether the Daily Wheel slides out on its own once a day, and the two controls that change it
   (Madden, Dec 31: "The 24 hour notification for daily wheel should slide out automatically with a checkbox for do not remind me
   and a way to reset that in the shop account/leaderboards panel section").

   One choice per account, kept on the points engine (POST /v1/wheel/remind { on }; GET /v1/wheel answers remind), so a tick in
   the Giddy's Shop app also quiets the website and the other way round. This device keeps a copy (lq:wheel:remind) so the
   Settings switch shows the right word before the engine answers, and so the offer still holds back while offline.
   Switched off, nothing else changes: the spin still waits under the bell and on giddys.ca/wheel.

   Used by:
     liquidity/wheel/daily-offer.js     wanted(wheel): false when the account said "Don't remind me" (the offer then opens nothing)
     native/daily-wheel.js (shop app)   checkbox(...) under "Not now" in the daily spin sheet
     liquidity/wheel/daily-site.js      checkbox(...) in the website's daily spin sheet
     native/app-panel.js (shop app)     settingsRow(...) under Notifications in the side panel's Settings
     liquidity/points/site-board.js     settingsRow(...) under "Signed in as" on giddys.ca/leaderboard

     LiquidityWheelRemind.wanted(wheel)             -> boolean (the engine's answer wins; this device's copy when it has none)
     LiquidityWheelRemind.set(on, post)             -> Promise<boolean>; post(on) is the host's call to POST /v1/wheel/remind
     LiquidityWheelRemind.checkbox({ post, hint })  -> <label> "Don't remind me" (hint: where to turn it back on, shown once ticked)
     LiquidityWheelRemind.settingsRow({ load, post, btn, on, note }) -> <section>: one outlined button "Spin reminder: On|Off"
         load() -> Promise<wheel> refreshes the word from the engine; btn / on are the host's button classes (its own look)
   Look: liquidity/wheel/daily-remind.css (the box and its hint); the Settings row takes the host's own button classes.
   No libraries. */
(function (root) {
  'use strict';
  if (root.LiquidityWheelRemind) return;
  var doc = root.document;
  var KEY = 'lq:wheel:remind';   // this device's copy of the account's choice: "0" off, "1" on (none: on)
  var store = {
    get: function (k) { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { root.localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  var listeners = [];
  var remembered = function () { return store.get(KEY) !== '0'; };
  function keep(on) {
    var was = remembered();
    store.set(KEY, on ? '1' : '0');
    if (was !== on) listeners.forEach(function (l) { try { l.fn(on); } catch (e) { /* a host's redraw failing changes nothing here */ } });
  }

  /** The offer's question: should the daily spin slide out for this account today? */
  function wanted(w) {
    if (w && typeof w.remind === 'boolean') { keep(w.remind); return w.remind; }
    return remembered();   // an engine from before the reminder, or no answer: go by this device
  }

  /** Changes the choice on the account; this device's copy follows at once and goes back if the engine says no. */
  function set(on, post) {
    var before = remembered();
    keep(on);
    return Promise.resolve().then(function () { return post(on); }).then(function () { return on; }, function (e) { keep(before); throw e; });
  }

  // ---- the sheet's box: "Don't remind me" (ticked = off). It saves as soon as it changes, so closing the sheet any way keeps it. ----
  function checkbox(o) {
    var label = doc.createElement('label');
    label.className = 'lq-remind';
    var box = doc.createElement('input');
    box.type = 'checkbox';
    box.checked = !remembered();
    var words = doc.createElement('span');
    words.textContent = 'Don\u2019t remind me';
    var hint = doc.createElement('small');
    hint.className = 'lq-remind-hint';
    hint.textContent = o.hint || '';
    hint.hidden = !box.checked || !o.hint;
    box.addEventListener('change', function () {
      var on = !box.checked;
      hint.hidden = on || !o.hint;
      set(on, o.post).catch(function () { box.checked = !remembered(); hint.hidden = remembered() || !o.hint; });
    });
    label.append(box, words, hint);
    return label;
  }

  // ---- Settings: one outlined button, primary while on (the Blinko app switch's look, native/blinko-handoff.js) ----
  function settingsRow(o) {
    var box = doc.createElement('section');
    box.className = o.className || 'gp-account';
    box.setAttribute('aria-label', 'Daily spin reminder');
    var b = doc.createElement('button');
    b.type = 'button';
    var words = function (v) { return 'Spin reminder: ' + (v ? 'On' : 'Off'); };   // short, so it fits one line on a 320 px phone
    var paint = function (v) { b.textContent = words(v); b.className = o.btn + (v && o.on ? ' ' + o.on : ''); b.setAttribute('aria-pressed', v ? 'true' : 'false'); };
    paint(remembered());
    b.addEventListener('click', function () {
      b.disabled = true;
      set(!remembered(), o.post).catch(function () { /* offline: the word goes back */ }).then(function () { b.disabled = false; paint(remembered()); });
    });
    var note = doc.createElement('p');
    note.className = o.noteClass || 'gp-note';
    note.textContent = o.note || 'On: your free daily spin slides up once a day when it\u2019s ready. Off: it still waits under the bell.';
    box.append(b, note);
    // The sheet's box changed it while this row is on screen. Rows that have left the page drop out, so repainting Settings adds none.
    listeners = listeners.filter(function (l) { return l.el.isConnected; });
    listeners.push({ el: b, fn: paint });
    if (o.load) Promise.resolve().then(o.load).then(function (w) { if (w && typeof w.remind === 'boolean') keep(w.remind); paint(remembered()); }).catch(function () {});
    return box;
  }

  root.LiquidityWheelRemind = Object.freeze({ wanted: wanted, set: set, checkbox: checkbox, settingsRow: settingsRow, remembered: remembered });
})(window);
