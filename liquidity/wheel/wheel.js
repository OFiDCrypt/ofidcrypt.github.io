/* Liquidity wheel: a prize wheel drawn from a list of values, turned to the wedge the server picked. No libraries.
   The look comes from the brand pack (brands/<brand>/wheel/look.css): --wheel-colors, --wheel-gold, --wheel-number,
   --wheel-badge, --wheel-needle. The page never picks a result: it calls spinTo() with the engine's answer.

     const wheel = LiquidityWheel.mount(element, { values: [50, 75, 100], unit: 'PTS', onTap: () => {} });
     wheel.spinTo(index, { reduced })  -> Promise, resolves when it stops on that wedge
     wheel.show(index)                 turns straight to a wedge (today's spin when the page opens)
     wheel.enable(on)                  the SPIN button in the middle
     wheel.destroy()

   The silver rim, its gold line and the light on it stay still; only the wedges turn (Madden, Dec 28: smooth rims). */
(function (root) {
  'use strict';
  if (root.LiquidityWheel) return;
  var SVG = 'http://www.w3.org/2000/svg';
  var R = 88;      // wedge radius in the 200 x 200 drawing; the still rim covers 87 to 100
  var PLATE = 27;  // the dark plate under the SPIN button (the button's radius is 22)

  function cssList(el, name, fallback) {
    var v = getComputedStyle(el).getPropertyValue(name).trim();
    return v ? v.split(',').map(function (s) { return s.trim(); }).filter(Boolean) : fallback;
  }
  function cssVal(el, name, fallback) { return getComputedStyle(el).getPropertyValue(name).trim().replace(/^["']|["']$/g, '') || fallback; }
  function node(tag, attrs, parent) {
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  var pt = function (deg, r) { var a = deg * Math.PI / 180; return [r * Math.sin(a), -r * Math.cos(a)]; };
  var ease = function (t) { return 1 - Math.pow(1 - t, 4); };

  function mount(host, opts) {
    var values = (opts && opts.values || []).map(Number);
    var n = values.length, seg = 360 / n, half = seg / 2;
    var colors = cssList(host, '--wheel-colors', ['#e0353c', '#f4b62c', '#7c3aed', '#2f8be8', '#c026d3', '#f07c1a', '#22a35a']);
    var gold = cssVal(host, '--wheel-gold', '#d8a940'), ink = cssVal(host, '--wheel-number', '#f3c34a'), badge = cssVal(host, '--wheel-badge', '#140d2a');
    var top = Math.max.apply(null, values);

    host.classList.add('lqw');
    host.innerHTML = '<div class="lqw-tilt"><div class="lqw-face"></div><div class="lqw-rim"></div><div class="lqw-sheen"></div>' +
      '<button class="lqw-hub" type="button" aria-label="Spin">SPIN</button><img class="lqw-needle" alt="" width="240" height="238"></div>';
    var face = host.querySelector('.lqw-face'), hub = host.querySelector('.lqw-hub'), needle = host.querySelector('.lqw-needle');

    // ---- the drawing ----
    var svg = node('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }, face);
    var defs = node('defs', {}, svg);
    var g = node('radialGradient', { id: 'lqw-badge', cx: '50%', cy: '50%', r: '60%' }, defs);   // centred: looks the same at every turn
    node('stop', { offset: '0', 'stop-color': '#352a5c' }, g); node('stop', { offset: '1', 'stop-color': badge }, g);
    values.forEach(function (v, i) {
      var a = i * seg, p1 = pt(a - half, R), p2 = pt(a + half, R);
      node('path', { d: 'M0 0L' + p1[0].toFixed(3) + ' ' + p1[1].toFixed(3) + 'A' + R + ' ' + R + ' 0 0 1 ' + p2[0].toFixed(3) + ' ' + p2[1].toFixed(3) + 'Z',
        fill: colors[i % colors.length] }, svg);
    });
    // a soft shade toward the middle, so the wedges read as one disc
    var shade = node('radialGradient', { id: 'lqw-shade' }, defs);
    node('stop', { offset: '0.15', 'stop-color': '#000', 'stop-opacity': '0.28' }, shade); node('stop', { offset: '0.7', 'stop-color': '#000', 'stop-opacity': '0' }, shade);
    node('circle', { r: R, fill: 'url(#lqw-shade)' }, svg);
    values.forEach(function (v, i) {
      var b1 = pt(i * seg + half, PLATE), b2 = pt(i * seg + half, R);
      node('line', { x1: b1[0], y1: b1[1], x2: b2[0], y2: b2[1], stroke: gold, 'stroke-width': 1.4, 'stroke-linecap': 'round' }, svg);
      var pin = pt(i * seg + half, 82);
      node('circle', { cx: pin[0], cy: pin[1], r: 2.6, fill: gold }, svg);
      node('circle', { cx: pin[0], cy: pin[1], r: 1, fill: '#fff6d6' }, svg);
      var b = node('g', { transform: 'rotate(' + (i * seg) + ') translate(0 -55)' }, svg);
      var star = v === top;
      node('circle', { r: 15.5, fill: 'url(#lqw-badge)', stroke: star ? '#f6d77a' : gold, 'stroke-width': star ? 2.2 : 1.6 }, b);
      var t = node('text', { y: 2.2, 'text-anchor': 'middle', fill: ink, 'font-size': String(v).length > 3 ? 8.4 : 10.6, 'font-weight': 900, class: 'lqw-num' }, b);
      t.textContent = String(v);
      var u = node('text', { y: 8.6, 'text-anchor': 'middle', fill: ink, 'font-size': 4.1, 'font-weight': 800, 'letter-spacing': '0.3' }, b);
      u.textContent = star ? 'TOP' : (opts.unit || 'PTS');
    });
    // A plain dark plate round the SPIN button: breathing room between it and the wedges (Madden, Dec 28). It has no
    // shading of its own, so nothing on it shows the turn; the metal ring is the button's own and stays still.
    node('circle', { r: PLATE, fill: badge }, svg);

    // the pointer: the brand's picture, faded in once loaded (never pops in)
    needle.addEventListener('load', function () { needle.classList.add('is-in'); });
    needle.src = cssVal(host, '--wheel-needle', '');
    if (needle.complete && needle.naturalWidth) needle.classList.add('is-in');

    var rot = 0;
    var turn = function (deg) { face.style.transform = 'rotate(' + deg + 'deg)'; };
    var flick = function (deg) { needle.style.setProperty('--flick', deg.toFixed(2) + 'deg'); };
    hub.addEventListener('click', function () { if (opts.onTap) opts.onTap(); });

    function stopAt(i) { return ((360 - i * seg) % 360 + 360) % 360; }
    function show(i) { rot = stopAt(i); turn(rot); }

    function spinTo(i, o) {
      var reduced = o && o.reduced;
      var target = stopAt(i) + (Math.random() - 0.5) * seg * 0.55;
      var from = rot, turns = reduced ? 0 : 5 + Math.floor(Math.random() * 2);
      var to = from + turns * 360 + ((target - (from % 360)) % 360 + 360) % 360;
      var dur = reduced ? 650 : 6200;
      return new Promise(function (done) {
        var start = null, last = from, lastT = 0;
        function frame(now) {
          if (start === null) { start = lastT = now; }
          var t = Math.min(1, (now - start) / dur), v = from + (to - from) * ease(t);
          turn(v);
          if (!reduced) {   // the pointer flicks as each gold pin passes, gentler as the wheel slows
            var speed = Math.abs(v - last) / Math.max(1, now - lastT), k = Math.min(1, Math.max(0.35, speed / 0.25));
            var phase = (((v + half) % seg) + seg) % seg / seg;
            flick(phase < 0.2 ? -16 * (1 - phase / 0.2) * k : 0);
          }
          last = v; lastT = now;
          if (t < 1) return requestAnimationFrame(frame);
          rot = to; flick(0); done();
        }
        requestAnimationFrame(frame);
      });
    }

    return {
      spinTo: spinTo,
      show: show,
      enable: function (on) { hub.disabled = !on; },
      destroy: function () { host.innerHTML = ''; host.classList.remove('lqw'); },
    };
  }

  root.LiquidityWheel = { mount: mount };
})(window);
