/* ================================================================
   liquidity/account/code-boxes.js
   The six boxes for an emailed sign-in code, one shared piece for every place our sites ask for one (Madden, Jan 2, 2027:
   "make the individual auth code input move to next field automatically after input and allow paste to all fields";
   "checking all other 6 digit verification [boxes] are upright"). Each box is the shared lean (liquidity/lean.css): the left edge
   slanted 8 degrees, the right edge upright, the wallet's 14px corner.

     LiquidityCodeBoxes.html()              the boxes' markup, for a page that builds with strings (the setup card)
     LiquidityCodeBoxes.make()              the same as an element, for a page that builds with elements
     LiquidityCodeBoxes.wire(root, done)    makes the boxes inside root behave; done(code) once all six are in. Wire each root once.
     LiquidityCodeBoxes.value(root)         the digits typed so far
     LiquidityCodeBoxes.clear(root)
     LiquidityCodeBoxes.field(done)         make() and wire() together: { el, value() }, for a sign-in card's code step

   How they behave: a digit moves on to the next box, Backspace on an empty box goes back, the arrow keys move, and a pasted or
   autofilled code (the phone's one-time-code offer lands in the first box) fills every box from the one it lands in.
   Styles: liquidity/account/code-boxes.css and liquidity/lean.css, which this file adds to the page itself if they're missing,
   so no page can show the boxes unstyled.
   ================================================================ */
(function (root) {
  'use strict';
  if (root.LiquidityCodeBoxes) return;
  var doc = root.document, N = 6;
  var here = doc.currentScript && doc.currentScript.src;

  // ---- its styles, once ----
  function styles() {
    if (!here) return;
    [['lean.css', '../lean.css'], ['code-boxes.css', 'code-boxes.css']].forEach(function (f) {
      if (doc.querySelector('link[href*="' + f[0] + '"]')) return;
      var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = new root.URL(f[1], here).href; doc.head.appendChild(l);
    });
  }

  function html() {
    var s = '';
    for (var i = 0; i < N; i++) s += '<span class="lean lean-left lean-field"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="' + N + '" autocomplete="' + (i ? 'off' : 'one-time-code') + '" aria-label="Digit ' + (i + 1) + ' of ' + N + '" data-code="' + i + '"></span>';
    return '<div class="lq-code">' + s + '</div>';
  }
  function make() { var t = doc.createElement('div'); t.innerHTML = html(); return t.firstChild; }

  var boxes = function (r) { return [].slice.call(r.querySelectorAll('[data-code]')); };
  var value = function (r) { return boxes(r).map(function (b) { return b.value; }).join(''); };
  var clear = function (r) { boxes(r).forEach(function (b) { b.value = ''; }); };

  function wire(r, done) {
    styles();
    function fillFrom(i, text) {
      var bs = boxes(r), digits = String(text).replace(/\D/g, '').slice(0, bs.length - i).split('');
      digits.forEach(function (d, n) { bs[i + n].value = d; });
      var go = bs[Math.min(i + digits.length, bs.length - 1)];
      if (go) go.focus();
      if (bs.length && bs.every(function (b) { return b.value; }) && done) done(value(r));   // all six in: carry on, as autofill expects
    }
    r.addEventListener('input', function (e) {
      var i = e.target.dataset && e.target.dataset.code; if (i == null) return;
      // One key typed over a filled box replaces it; anything longer (autofill, a paste the browser let through) spreads
      var v = (e.inputType === 'insertText' && e.data ? e.data : e.target.value).replace(/\D/g, '');
      if (v.length > 1) { fillFrom(+i, v); return; }
      e.target.value = v;
      if (v) fillFrom(+i, v);
    });
    r.addEventListener('keydown', function (e) {
      var i = e.target.dataset && e.target.dataset.code; if (i == null) return;
      var bs = boxes(r), n = +i;
      if (e.key === 'Backspace' && !e.target.value && n > 0) { e.preventDefault(); bs[n - 1].value = ''; bs[n - 1].focus(); }
      if (e.key === 'ArrowLeft' && n > 0) bs[n - 1].focus();
      if (e.key === 'ArrowRight' && n < bs.length - 1) bs[n + 1].focus();
      if (e.key === 'Enter' && value(r).length === N && done) { e.preventDefault(); done(value(r)); }
    });
    r.addEventListener('paste', function (e) {
      var i = e.target.dataset && e.target.dataset.code; if (i == null) return;
      e.preventDefault();
      fillFrom(+i, (e.clipboardData || root.clipboardData).getData('text'));
    });
    r.addEventListener('focusin', function (e) { if (e.target.dataset && e.target.dataset.code != null) e.target.select(); });
  }

  function field(done) { var el = make(); wire(el, done); return { el: el, value: function () { return value(el); } }; }

  root.LiquidityCodeBoxes = { html: html, make: make, wire: wire, value: value, clear: clear, field: field };
})(window);

/* ================================================================
   End of liquidity/account/code-boxes.js
   ================================================================ */
