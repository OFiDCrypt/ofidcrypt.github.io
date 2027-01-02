/* ================================================================
   liquidity/setup/setup.js
   The setup card (liquidity/setup/setup.css): one stepped card for sign-in and the longer setups. A page gives it steps;
   the card draws the step bar, the words, the fields, Back and Next, and keeps what was typed between steps.

     LiquiditySetup.open({ title, steps, values, demo })   opens it; values are kept in `values` as typed
     LiquiditySetup.close()
     LiquiditySetup.redraw()                               draws the open step again (a value changed from outside)
     LiquiditySetup.peel(wrap, onOpen)                     the Get started card's peel, then onOpen()
     LiquiditySetup.toast(text)                            a short message that rises from behind the card's Back and Next row, the
                                                           shared nav pop (liquidity/nav-pop.js), as it rises from the lower nav elsewhere
     LiquiditySetup.ui                                     field(), choice(), select(), sum(), code(), esc(): the parts a step's body uses

   A step: { name, ey, h, p, body(values) -> html, next(values) -> true | false | a promise of either, last, done }.
   next() may throw or reject with { field, message }: the message shows under that field, or above the fields.
   The code boxes (ui.code): a digit moves on to the next box, Backspace on an empty box goes back, and a pasted or autofilled
   code (the phone's one-time-code offer lands in the first box) fills every box from the one it lands in.
   ================================================================ */
(function (root) {
  'use strict';
  if (root.LiquiditySetup) return;
  var doc = root.document;
  var here = doc.currentScript && doc.currentScript.src;   // this file's address: the shared nav pop sits beside it (../nav-pop.js)

  // ====================== THE PARTS A STEP USES ======================
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var V = {};   // the open setup's values
  var val = function (k, d) { return V[k] == null ? (d == null ? '' : d) : V[k]; };
  var ui = {
    esc: esc,
    tag: function (on) { return on ? '<span class="setup-tag">Test</span>' : ''; },
    field: function (k, label, o) {
      o = o || {};
      return '<label class="cq-field" data-f="' + k + '"><span>' + label + '</span>' + (o.prefix ? '<div class="setup-prefix"><em>' + esc(o.prefix) + '</em>' : '') +
        '<span class="lean lean-left lean-field"><input type="' + (o.type || 'text') + '" data-k="' + k + '" value="' + esc(val(k)) + '" placeholder="' + esc(o.ph || '') + '"' +
        (o.mode ? ' inputmode="' + o.mode + '"' : '') + ' autocomplete="' + (o.ac || 'off') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '') + '></span>' +
        (o.prefix ? '</div>' : '') + (o.small ? '<small>' + o.small + '</small>' : '') + '</label>';
    },
    select: function (k, label, items, d) {
      return '<label class="cq-field" data-f="' + k + '"><span>' + label + '</span><span class="lean lean-left lean-field"><select data-k="' + k + '">' +
        items.map(function (x) { var id = x.id || x, name = x.name || x; return '<option value="' + esc(id) + '"' + (val(k, d) === id ? ' selected' : '') + '>' + esc(name) + '</option>'; }).join('') + '</select></span></label>';
    },
    choice: function (k, legend, items, multi) {
      return '<fieldset class="cq-choice" data-f="' + k + '"><legend>' + legend + '</legend>' + items.map(function (x) {
        var id = x.id || x, name = x.name || x, on = multi ? (val(k, []).indexOf(id) >= 0) : val(k) === id;
        return '<label class="lean lean-left"><input type="' + (multi ? 'checkbox' : 'radio') + '" name="' + k + '" value="' + esc(id) + '" data-k="' + k + '"' + (on ? ' checked' : '') + '>' + esc(name) + '</label>';
      }).join('') + '</fieldset>';
    },
    sum: function (rows) { return '<div class="list sum lean lean-left">' + rows.map(function (r) { return '<div><span>' + esc(r[0]) + '</span><b>' + esc(r[1] || 'Not set') + '</b></div>'; }).join('') + '</div>'; },
    code: function (label) {
      var boxes = '';
      for (var i = 0; i < 6; i++) boxes += '<span class="lean lean-left lean-field"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="' + (i ? 'off' : 'one-time-code') + '" aria-label="Digit ' + (i + 1) + ' of 6" data-code="' + i + '"></span>';
      return '<label class="cq-field" data-f="code"><span>' + (label || 'Code from your email') + '</span><div class="setup-code">' + boxes + '</div></label>';
    },
    codeValue: function () { return codeBoxes().map(function (b) { return b.value; }).join(''); },
  };

  // ====================== THE CARD ======================
  var el = null, flow = null, at = 0, busy = false;
  var $ = function (id) { return doc.getElementById(id); };
  var CH = '<svg class="ch" viewBox="0 0 14 12" aria-hidden="true"><path d="M2 1l5 5-5 5M7 1l5 5-5 5"/></svg>';   // a drawn double chevron: no font can turn it into an arrow
  function build() {
    if (el) return;
    el = doc.createElement('div');
    el.className = 'wel'; el.id = 'setupCard'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'setupH');
    el.innerHTML = '<div class="wi"><div class="wtop"><div class="wbrand"><i></i><span id="setupFlow"></span></div><button type="button" class="wskip" id="setupClose">Close</button></div>' +
      '<div class="steps" id="setupSteps" aria-label="Steps"></div>' +
      '<div class="wcard" id="setupCardBody"><div class="wcopy"><p class="we" id="setupEy"></p><h2 id="setupH"></h2><p class="wp" id="setupP"></p></div><div class="cq" id="setupBody"></div></div>' +
      '<div class="wbot"><div class="wdots" id="setupDots" aria-hidden="true"></div><div class="wbtns"><button type="button" class="wb g" id="setupBack">Back</button><button type="button" class="wb" id="setupNext">Next</button></div></div></div>';
    doc.body.appendChild(el);
    $('setupNext').addEventListener('click', next);
    $('setupBack').addEventListener('click', function () { keep(); if (at > 0 && !busy) { at -= 1; draw(); } });
    $('setupClose').addEventListener('click', function () { keep(); close(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { keep(); close(); } });
    wireCode($('setupBody'));
  }
  // While open on a phone, the card follows what's visible (the keyboard shrinks it), so nothing scrolls out at the top
  var vv = root.visualViewport;
  function fit() {
    if (!el || el.hidden || !vv) return;
    el.style.setProperty('--setup-top', vv.offsetTop + 'px');
    el.style.setProperty('--setup-h', vv.height + 'px');
  }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  function open(f) {
    build();
    flow = f; V = f.values || {}; at = 0;
    $('setupFlow').textContent = f.title;
    el.hidden = false; fit(); root.requestAnimationFrame(function () { el.classList.add('on'); });
    draw();
  }
  function close() {
    if (!el || el.hidden) return;
    el.classList.remove('on');
    var f = flow;
    root.setTimeout(function () { el.hidden = true; unpeel(); if (f && f.onClose) f.onClose(); }, 300);
  }
  function draw(say) {
    var steps = flow.steps, st = steps[at], shown = steps.filter(function (x) { return !x.done; });
    $('setupSteps').innerHTML = shown.map(function (x, i) {
      var cls = st.done || i < at ? 'done' : (i === at ? 'on' : '');
      return (i ? CH : '') + '<span class="st ' + cls + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + (i === at ? (i + 1) + ' ' + esc(x.name) : (cls === 'done' ? '\u2713' : i + 1)) + '</span></span>';
    }).join('');
    $('setupDots').innerHTML = steps.map(function (_, i) { return '<i class="wdot' + (i === at ? ' on' : '') + '"></i>'; }).join('');
    $('setupEy').textContent = st.ey || ''; $('setupH').textContent = st.h || ''; $('setupP').textContent = st.p || '';
    $('setupBody').innerHTML = (flow.demo ? '<div class="dev lean lean-left"><b>Test sign-up</b>Square sandbox and devnet only. Nothing goes live.</div>' : '') +
      (say ? '<p class="setup-say" role="alert">' + esc(say) + '</p>' : '') + st.body(V);
    var card = $('setupCardBody'); card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    $('setupBack').hidden = at === 0 || !!st.done;
    $('setupNext').textContent = st.last || 'Next';
    var first = $('setupBody').querySelector('[data-code]') || $('setupBody').querySelector('input:not([type=radio]):not([type=checkbox]), select');
    if (first && !say) first.focus({ preventScroll: true });
  }
  function keep() {
    if (!el) return;
    [].forEach.call($('setupBody').querySelectorAll('[data-k]'), function (f) {
      var k = f.dataset.k;
      if (f.type === 'checkbox') V[k] = [].map.call($('setupBody').querySelectorAll('input[name="' + k + '"]:checked'), function (x) { return x.value; });
      else if (f.type === 'radio') { if (f.checked) V[k] = f.value; }
      else V[k] = f.value;
    });
  }
  function showError(e) {
    var msg = (e && e.message) || 'Something went wrong. Try again.';
    var f = e && e.field && $('setupBody').querySelector('[data-f="' + e.field + '"]');
    if (!f) { draw(msg); return; }
    [].forEach.call($('setupBody').querySelectorAll('.is-bad'), function (x) { x.classList.remove('is-bad'); });
    [].forEach.call($('setupBody').querySelectorAll('.setup-err'), function (x) { x.remove(); });
    f.classList.add('is-bad');
    var p = doc.createElement('small'); p.className = 'setup-err'; p.setAttribute('role', 'alert'); p.textContent = msg; f.appendChild(p);
    var input = f.querySelector('input, select'); if (input) input.focus();
  }
  function next() {
    if (busy) return;
    keep();
    var st = flow.steps[at], go;
    try { go = st.next ? st.next(V) : true; } catch (e) { showError(e); return; }
    busy = true; $('setupNext').setAttribute('aria-busy', 'true');
    Promise.resolve(go).then(function (ok) {
      busy = false; $('setupNext').removeAttribute('aria-busy');
      if (ok === false) return;
      if (ok === 'redraw') { draw(); return; }
      if (at < flow.steps.length - 1) { at += 1; draw(); return; }
      close();
      if (flow.onDone) flow.onDone(V);
    }, function (e) { busy = false; $('setupNext').removeAttribute('aria-busy'); showError(e); });
  }
  /** Drops the steps a setup no longer needs (the sign-in step once signed in) and stays on the step that was next. */
  function skip(test) { var st = flow.steps[at]; flow.steps = flow.steps.filter(function (x) { return !test(x); }); at = Math.max(0, flow.steps.indexOf(st)); }

  // ====================== THE CODE BOXES ======================
  function codeBoxes() { return el ? [].slice.call($('setupBody').querySelectorAll('[data-code]')) : []; }
  function fillFrom(i, text) {
    var boxes = codeBoxes(), digits = String(text).replace(/\D/g, '').slice(0, boxes.length - i).split('');
    digits.forEach(function (d, n) { boxes[i + n].value = d; });
    var go = boxes[Math.min(i + digits.length, boxes.length - 1)];
    if (go) go.focus();
    if (boxes.length && boxes.every(function (b) { return b.value; })) next();   // all six in: carry on, as a phone's autofill expects
  }
  function wireCode(body) {
    body.addEventListener('input', function (e) {
      var i = e.target.dataset.code; if (i == null) return;
      // One key typed over a filled box replaces it; anything longer (autofill, a paste the browser let through) spreads
      var v = (e.inputType === 'insertText' && e.data ? e.data : e.target.value).replace(/\D/g, '');
      if (v.length > 1) { fillFrom(+i, v); return; }
      e.target.value = v;
      if (v) fillFrom(+i, v);
    });
    body.addEventListener('keydown', function (e) {
      var i = e.target.dataset.code;
      if (i == null) { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); next(); } return; }
      var boxes = codeBoxes(), n = +i;
      if (e.key === 'Backspace' && !e.target.value && n > 0) { e.preventDefault(); boxes[n - 1].value = ''; boxes[n - 1].focus(); }
      if (e.key === 'ArrowLeft' && n > 0) boxes[n - 1].focus();
      if (e.key === 'ArrowRight' && n < boxes.length - 1) boxes[n + 1].focus();
    });
    body.addEventListener('paste', function (e) {
      var i = e.target.dataset.code; if (i == null) return;
      e.preventDefault();
      fillFrom(+i, (e.clipboardData || root.clipboardData).getData('text'));
    });
    body.addEventListener('focusin', function (e) { if (e.target.dataset.code != null) e.target.select(); });
  }

  // ====================== THE PEEL ======================
  // The fold lifts from the lower right, then the card leaves to the left, the way it was pulled (Madden, Jan 2: "leave left not
  // right since it's peeled from the right towards left"). Timing from Blinko's card peel (apps/giddys-blinko/src/view/cardPeel.js,
  // GB.CardPeel.RELEASE: off 220 ms, Quad.easeOut). Reduced motion skips it.
  var PEEL = { liftMs: 360, liftTo: 0.9, offMs: 220 };
  var quadOut = function (t) { return 1 - (1 - t) * (1 - t); };
  var still = function () { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; };
  var peeled = null;
  function peel(wrap, onOpen) {
    var card = wrap.querySelector('.setup-pick');
    card.addEventListener('click', function () {
      if (wrap.classList.contains('is-peeling')) return;
      if (still() || !wrap.animate) { onOpen(); return; }
      wrap.classList.add('is-peeling');
      var from = parseFloat(root.getComputedStyle(wrap).getPropertyValue('--s')) || 22, to = card.offsetHeight * PEEL.liftTo, t0 = root.performance.now();
      (function lift(now) {
        var t = Math.min(1, (now - t0) / PEEL.liftMs);
        wrap.style.setProperty('--s', (from + (to - from) * quadOut(t)) + 'px');
        if (t < 1) { root.requestAnimationFrame(lift); return; }
        wrap.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(' + (-wrap.offsetWidth * 1.1) + 'px)', opacity: 0 }],
          { duration: PEEL.offMs, easing: 'cubic-bezier(.5, 1, .89, 1)', fill: 'forwards' }).onfinish = function () { peeled = wrap; onOpen(); };
      })(t0);
    });
  }
  // When the setup closes, the peeled card comes back folded as before, easing in
  function unpeel() {
    if (!peeled) return;
    var wrap = peeled; peeled = null;
    wrap.getAnimations().forEach(function (a) { a.cancel(); });
    wrap.classList.remove('is-peeling');
    wrap.style.removeProperty('--s');
    wrap.classList.add('is-back');
    root.setTimeout(function () { wrap.classList.remove('is-back'); }, 450);
  }

  // ====================== THE LITTLE MESSAGE ======================
  // The shared nav pop (liquidity/nav-pop.js), rising from behind the card's Back and Next row (Madden, Jan 2: "slide up from the
  // intro screen line same style as if from lower nav"), so it never covers the fields or Next. Loaded the first time it's needed.
  // With the card closed (a setup just finished, or a page message), it rises from the page's lower nav as everywhere else.
  var pops = {};
  function pop(where, box, from) {
    if (!pops[where]) pops[where] = import(new root.URL('../nav-pop.js', here).href).then(function (m) { return m.createNavPop(box, { from: from }); }, function () { return null; });
    return pops[where];
  }
  function toast(text) {
    if (!here) return;
    var inCard = el && el.classList.contains('on'), box;
    if (inCard && !pops.card) { box = doc.createElement('div'); box.setAttribute('role', 'status'); el.querySelector('.wi').insertBefore(box, el.querySelector('.wbot')); }
    if (!inCard && !pops.page) { box = doc.createElement('div'); box.setAttribute('role', 'status'); doc.body.appendChild(box); }
    pop(inCard ? 'card' : 'page', box, inCard ? el.querySelector('.wbot') : null).then(function (say) { if (say) say(text); });
  }

  root.LiquiditySetup = { open: open, close: close, redraw: function () { if (el && !el.hidden) { keep(); draw(); } }, skip: skip, peel: peel, toast: toast, ui: ui };
})(window);

/* ================================================================
   End of liquidity/setup/setup.js
   ================================================================ */
