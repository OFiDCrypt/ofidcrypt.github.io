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

   A step: { name, ey, h, p, body(values) -> html, next(values) -> true | false | 'redraw' | a promise of one, last, done, once }.
   once: a step that Back doesn't return to once it's passed (signing in); it stays in the bar as done, so the bar and dots keep counting.
   next() may throw or reject with { field, message }: the message shows under that field, or above the fields.
   The code boxes (ui.code) are the shared ones, liquidity/account/code-boxes.js, which the page loads before this file.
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
    code: function (label) { return '<label class="cq-field" data-f="code"><span>' + (label || 'Code from your email') + '</span>' + root.LiquidityCodeBoxes.html() + '</label>'; },
    codeValue: function () { return el ? root.LiquidityCodeBoxes.value($('setupBody')) : ''; },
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
    $('setupBack').addEventListener('click', function () { keep(); if (at > 0 && !busy && !flow.steps[at - 1].once) { at -= 1; draw(); } });
    $('setupClose').addEventListener('click', function () { keep(); close(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { keep(); close(); } });
    wireCode($('setupBody'));
    if (coarse) { el.addEventListener('pointerdown', function () { tapped = Date.now(); }, true); $('setupCardBody').addEventListener('focusin', keepInSight); $('setupCardBody').addEventListener('focusout', typed); holdFoot(); }
  }
  // While open on a phone, the card follows what's visible (the keyboard shrinks it), so nothing scrolls out at the top
  var vv = root.visualViewport;
  function fit() {
    if (!el || el.hidden || !vv || el.classList.contains('is-typing')) return;
    el.style.setProperty('--setup-top', vv.offsetTop + 'px');
    el.style.setProperty('--setup-h', vv.height + 'px');
  }
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  // The page behind stays still while the card is open: the shared page lock (liquidity/core.js section 1), as the Shop's and the
  // wallet's sheets hold it, so a finger only scrolls the card's own content (core.js keeps iPhone's page from moving too)
  function lock(on) { if (root.LiquidityPageLock) root.LiquidityPageLock.set('setup-card', on); else doc.body.classList.toggle('is-locked', on); }

  // While the keyboard is up, the card ends where the keyboard starts: its Back and Next row rides up and sits just above the
  // keyboard, and drops back smoothly when it closes (Madden, Jan 2: "Do both"). Where the browser reports the keyboard, fit()
  // above already does this from the visible area; where it doesn't say (inside some app frames), the usual keyboard height
  // stands in (is-typing). Then a tapped field moves up only by what it takes to clear the card's end, with a small gap, and a
  // field already clear doesn't move (Madden, Jan 2: "The keyboard just shouldn't cover the field").
  var KEYBOARD_LINE = 0.58, GAP = 14;   // a phone keyboard with its suggestion bar covers about the lower 42% of the screen (iPhone, Jan 2); the gap above it, px
  var told = function () { return vv && vv.height < root.innerHeight - 120; };
  function typing(on) {
    if (!el) return;
    if (on && !told()) { el.classList.add('is-typing'); el.style.setProperty('--setup-top', '0px'); el.style.setProperty('--setup-h', Math.round(root.innerHeight * KEYBOARD_LINE) + 'px'); }
    if (!on && el.classList.contains('is-typing')) { el.classList.remove('is-typing'); el.style.removeProperty('--setup-h'); fit(); }
  }
  var tapped = 0;   // when a finger last went down on the card: focus that follows it opens the keyboard; a focus set by the page alone doesn't
  function keepInSight(e) {
    var f = e.target.closest && e.target.closest('.cq-field, .cq-choice'); if (!f || !e.target.matches('input, select, textarea')) return;
    if (!carried && !told() && Date.now() - tapped > 1200) return;   // no keyboard came up, so nothing moves
    var card = $('setupCardBody');
    root.setTimeout(function () {   // after the keyboard has come up
      if (!el || el.hidden || !card.contains(doc.activeElement)) return;
      typing(true);
      root.setTimeout(function () {   // after the card has settled at its new height
        var by = f.getBoundingClientRect().bottom + GAP - card.getBoundingClientRect().bottom;
        if (by > 0) card.scrollTo({ top: card.scrollTop + by, behavior: still() ? 'auto' : 'smooth' });
      }, still() ? 0 : 260);
    }, 320);
  }
  // The keyboard goes: the card grows back, except while a finger is on Back or Next, so the button doesn't move under the tap
  var pressing = false;
  var typingEnds = function () { if (!pressing && !(el.contains(doc.activeElement) && doc.activeElement.matches('input, select, textarea'))) typing(false); };
  function typed() { root.setTimeout(typingEnds, 60); }
  function holdFoot() {
    el.querySelector('.wbot').addEventListener('pointerdown', function () { pressing = true; });
    doc.addEventListener('pointerup', function () { if (pressing) root.setTimeout(function () { pressing = false; typingEnds(); }, 80); });
  }

  // The keyboard's return key: Next while there's another field on the step, Go on the step's last field; pressing it does that
  var typedIn = function () { return [].slice.call($('setupBody').querySelectorAll('input:not([type=radio]):not([type=checkbox]):not([data-code]), select')); };
  function returnKeys() {
    var fields = typedIn();
    fields.forEach(function (f, i) { f.setAttribute('enterkeyhint', i < fields.length - 1 ? 'next' : 'go'); });
    [].forEach.call($('setupBody').querySelectorAll('[data-code]'), function (b) { b.setAttribute('enterkeyhint', 'go'); });
  }
  var coarse = root.matchMedia && root.matchMedia('(pointer: coarse)').matches;

  function open(f) {
    build();
    flow = f; V = f.values || {}; at = 0;
    $('setupFlow').textContent = f.title;
    lock(true);
    el.hidden = false; fit(); root.requestAnimationFrame(function () { el.classList.add('on'); });
    draw();
  }
  function close() {
    if (!el || el.hidden) return;
    el.classList.remove('on');
    lock(false); typing(false);
    var f = flow;
    root.setTimeout(function () { el.hidden = true; unpeel(); if (f && f.onClose) f.onClose(); }, 300);
  }
  function draw(say) {
    var steps = flow.steps, st = steps[at], shown = steps.filter(function (x) { return !x.done; });
    $('setupSteps').innerHTML = shown.map(function (x, i) {
      var cls = st.done || i < at ? 'done' : (i === at ? 'on' : '');
      return (i ? CH : '') + '<span class="st ' + cls + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + (i === at ? (i + 1) + ' ' + esc(x.name) : (cls === 'done' ? '\u2713' : i + 1)) + '</span></span>';
    }).join('');
    // The dots beside Back and Next, as Trip Sheet's welcome cards (app-source/src/app/welcome-tour.js dotsPaint): made once, then
    // the open one is moved, so its long dash slides along with the steps (the width transition in setup.css)
    var dots = $('setupDots');
    if (dots.children.length !== steps.length) dots.innerHTML = steps.map(function () { return '<i class="wdot"></i>'; }).join('');
    [].forEach.call(dots.children, function (d, i) { d.classList.toggle('on', i === at); });
    $('setupEy').textContent = st.ey || ''; $('setupH').textContent = st.h || ''; $('setupP').textContent = st.p || '';
    $('setupBody').innerHTML = (flow.demo ? '<div class="dev lean lean-left"><b>Test sign-up</b>Square sandbox and devnet only. Nothing goes live.</div>' : '') +
      (say ? '<p class="setup-say" role="alert">' + esc(say) + '</p>' : '') + st.body(V);
    var card = $('setupCardBody'); card.style.animation = 'none'; void card.offsetWidth; card.style.animation = '';
    card.scrollTop = 0;   // each step starts at its top, right under the step bar
    returnKeys();
    $('setupBack').hidden = at === 0 || !!st.done || !!steps[at - 1].once;   // a step marked once (signing in) isn't gone back to
    $('setupNext').textContent = st.last || 'Next';
    var first = $('setupBody').querySelector('[data-code]') || $('setupBody').querySelector('input:not([type=radio]):not([type=checkbox]), select');
    // On a computer the first field takes the cursor. On a phone only the code boxes do (the keyboard would otherwise jump up on
    // every step and push the step's words out of sight)
    if (first && !say && (!coarse || first.dataset.code != null)) first.focus({ preventScroll: true });
    else if (carried && doc.activeElement === carry) carry.blur();
    carried = false;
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
  // iPhone opens a keyboard only inside a tap, and the code boxes appear after the code is emailed, well after the tap. So a step
  // whose Next brings up the code boxes (keepKeyboard) puts the cursor in a hidden number field during the tap, and draw()
  // moves it on to the first box: the number pad stays up and can offer the code from Mail (Madden, Jan 2).
  var carry = null;
  function carryKeyboard() {
    if (!carry) { carry = doc.createElement('input'); carry.type = 'text'; carry.setAttribute('inputmode', 'numeric'); carry.setAttribute('aria-hidden', 'true'); carry.tabIndex = -1; carry.className = 'setup-carry'; el.appendChild(carry); }
    carry.focus({ preventScroll: true }); carried = true;
  }
  var carried = false;
  function next() {
    if (busy) return;
    keep();
    var st = flow.steps[at], go;
    if (coarse && st.keepKeyboard && st.keepKeyboard()) carryKeyboard();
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

  // ====================== THE CODE BOXES (liquidity/account/code-boxes.js) ======================
  // All six in carries on, as a phone's autofill expects; Enter in any other field does too
  function wireCode(body) {
    root.LiquidityCodeBoxes.wire(body, function () { next(); });
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || !e.target.matches('input, select') || e.target.dataset.code != null || e.target.type === 'radio' || e.target.type === 'checkbox') return;
      e.preventDefault();
      var fields = typedIn(), i = fields.indexOf(e.target);
      if (i >= 0 && i < fields.length - 1) fields[i + 1].focus(); else next();
    });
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
  // In the card it rises from behind Back and Next only where that leaves every field clear; otherwise the words show in the
  // step itself, under its fields, and fade after a moment (Madden, Jan 2: the message covered the code boxes)
  var POP_ROOM = 64;   // px the risen message takes above the Back and Next row
  function covers() {
    var line = el.querySelector('.wbot').getBoundingClientRect().top - POP_ROOM;
    return [].some.call($('setupBody').querySelectorAll('.cq-field, .cq-choice, .setup-plan, button'), function (f) { var r = f.getBoundingClientRect(); return r.height && r.bottom > line && r.top < line + POP_ROOM; });
  }
  function note(text) {
    var n = doc.createElement('p'); n.className = 'setup-note'; n.setAttribute('role', 'status'); n.textContent = text;
    $('setupBody').appendChild(n);
    root.setTimeout(function () { n.classList.add('is-gone'); root.setTimeout(function () { n.remove(); }, 400); }, 2400);
  }
  function toast(text) {
    if (!here) return;
    var inCard = el && el.classList.contains('on'), box;
    if (inCard && covers()) { note(text); return; }
    if (inCard && !pops.card) { box = doc.createElement('div'); box.setAttribute('role', 'status'); el.querySelector('.wi').insertBefore(box, el.querySelector('.wbot')); }
    if (!inCard && !pops.page) { box = doc.createElement('div'); box.setAttribute('role', 'status'); doc.body.appendChild(box); }
    pop(inCard ? 'card' : 'page', box, inCard ? el.querySelector('.wbot') : null).then(function (say) { if (say) say(text); });
  }

  root.LiquiditySetup = { open: open, close: close, redraw: function () { if (el && !el.hidden) { keep(); draw(); } }, peel: peel, toast: toast, ui: ui };
})(window);

/* ================================================================
   End of liquidity/setup/setup.js
   ================================================================ */
