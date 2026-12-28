/* Liquidity reel: a side-on drum of small cards that rolls to the value the server picked (the Daily Wheel's multiplier).
   No libraries. Cards use the brand pack's --reel-card and --reel-rims (brands/<brand>/wheel/look.css).

     const reel = LiquidityReel.mount(element, { values: [1, 2, 3, 5], label: 'MULTIPLIER', format: v => '\u00d7' + v });
     reel.rollTo(value, { reduced })  -> Promise   reel.show(value)   reel.destroy()

   It spins like a real drum (Madden, Dec 28): it speeds up, runs at a steady pace slow enough to see each card pass, friction
   slows it evenly, and it rolls a few degrees past the card before settling back onto it. */
(function (root) {
  'use strict';
  if (root.LiquidityReel) return;

  function mount(host, opts) {
    var values = (opts && opts.values || []).map(Number);
    var fmt = opts.format || String;
    var faces = [];
    while (faces.length < 12) faces = faces.concat(values);          // at least 12 cards round the drum
    var step = 360 / faces.length;
    var rims = (getComputedStyle(host).getPropertyValue('--reel-rims') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var rimOf = function (v) { return rims.length ? rims[Math.min(rims.length - 1, sorted.indexOf(v))] : '#c7ccd6'; };

    host.classList.add('lqr');
    host.innerHTML = '<div class="lqr-drum"></div><div class="lqr-shade"></div><div class="lqr-window"></div>';
    var drum = host.querySelector('.lqr-drum');
    drum.innerHTML = faces.map(function (v) {
      return '<div class="lqr-card" style="--rim:' + rimOf(v) + '"><span>' + (opts.label || '') + '</span><b>' + fmt(v) + '</b></div>';
    }).join('');
    var cards = Array.prototype.slice.call(drum.children);
    var angle = 0;

    // The drum's radius follows the card height the CSS gives (phone or desktop)
    function layout() {
      var h = cards[0] ? cards[0].offsetHeight : 66, r = (h / 2) / Math.tan(Math.PI / faces.length) + 2;
      cards.forEach(function (c, i) { c.style.transform = 'rotateX(' + (-i * step) + 'deg) translateZ(' + r.toFixed(2) + 'px)'; });
    }
    var set = function (a) { drum.style.transform = 'rotateX(' + a + 'deg)'; };
    var ro = root.ResizeObserver ? new ResizeObserver(layout) : null;
    if (ro) ro.observe(host);
    layout(); set(0);

    function faceFor(v) {
      var at = faces.map(function (x, i) { return x === v ? i : -1; }).filter(function (i) { return i >= 0; });
      return at.length ? at[Math.floor(Math.random() * at.length)] : 0;
    }
    function show(v) { angle = faceFor(v) * step; set(angle); host.classList.add('is-hit'); }

    function rollTo(v, o) {
      var target = faceFor(v) * step, from = angle;
      host.classList.remove('is-hit');
      var land = function (to) { angle = to; set(to); host.classList.add('is-hit'); };
      if (o && o.reduced) {
        var to = from + ((target - (from % 360)) % 360 + 360) % 360;
        return new Promise(function (done) {
          var start = null;
          requestAnimationFrame(function frame(now) {
            if (start === null) start = now;
            var t = Math.min(1, (now - start) / 500);
            set(from + (to - from) * (1 - Math.pow(1 - t, 3)));
            if (t < 1) requestAnimationFrame(frame); else { land(to); done(); }
          });
        });
      }
      var speed = 640, ramp = 0.35, brake = 2.3, settle = 0.5, over = 7;   // deg/s; speed-up, slow-down, settle (s); overshoot (deg)
      var up = speed * ramp / 2, down = speed * brake / 2;
      var end = from + up + down + 360 + ((target - ((from + up + down + 360) % 360)) % 360 + 360) % 360;   // lands on the card
      var cruise = Math.max(0, (end + over - from - up - down) / speed), total = ramp + cruise + brake;
      var at = function (t) {
        if (t < ramp) return speed * t * t / (2 * ramp);
        if (t < ramp + cruise) return up + speed * (t - ramp);
        var u = t - ramp - cruise;
        return up + speed * cruise + speed * u - speed * u * u / (2 * brake);
      };
      return new Promise(function (done) {
        var start = null;
        requestAnimationFrame(function frame(now) {
          if (start === null) start = now;
          var t = (now - start) / 1000;
          if (t < total) { set(from + at(t)); return requestAnimationFrame(frame); }
          var u = Math.min(1, (t - total) / settle);                         // settle back from the overshoot
          set(end + over * Math.cos(u * Math.PI / 2) * Math.exp(-2.2 * u) * (1 - u * 0.15));
          if (u < 1) return requestAnimationFrame(frame);
          land(end); done();
        });
      });
    }

    return {
      rollTo: rollTo,
      show: show,
      destroy: function () { if (ro) ro.disconnect(); host.innerHTML = ''; host.classList.remove('lqr', 'is-hit'); },
    };
  }

  root.LiquidityReel = { mount: mount };
})(window);
