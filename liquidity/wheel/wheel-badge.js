/* Liquidity daily wheel badge: one small pill any app can put on its own button or header (Madden, Dec 28: "a unified countdown
   badge"). It says "Spin ready" while today's spin waits, or the time to the next one ("4h 12m"). Hidden for guests and when the
   wheel is off. Colours come from the host's theme (--wheel-gold, --wheel-badge, --wheel-number). No libraries.

     const badge = LiquidityWheelBadge.mount(element, { load: () => Promise<wheel> });   // GET /v1/wheel for this player
     badge.update(wheel)   // a host that already has the answer (after a spin) passes it in
     badge.reload(); badge.destroy(); */
(function (root) {
  'use strict';
  if (root.LiquidityWheelBadge) return;
  function mount(el, o) {
    var info = null, timer = null;
    el.classList.add('lqw-badge');
    function draw() {
      var spun = info && info.today && info.today.length;
      var on = !!(info && info.enabled && (info.canSpin || spun));
      el.hidden = !on;
      if (!on) return;
      el.classList.toggle('is-ready', !!info.canSpin);
      if (info.canSpin) { el.textContent = 'Spin ready'; el.setAttribute('aria-label', 'Daily spin ready'); return; }
      var ms = Math.max(0, new Date(info.resetsAt) - Date.now());
      if (ms === 0) { reload(); return; }
      var h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4);
      el.textContent = (h ? h + 'h ' : '') + m + 'm';
      el.setAttribute('aria-label', 'Next daily spin in ' + (h ? h + ' hours ' : '') + m + ' minutes');
    }
    function update(w) { info = w || null; draw(); }
    function reload() { return Promise.resolve().then(o.load).then(update, function () { update(null); }); }
    reload();
    timer = setInterval(draw, 30000);
    return { update: update, reload: reload, destroy: function () { clearInterval(timer); el.classList.remove('lqw-badge', 'is-ready'); el.textContent = ''; } };
  }
  root.LiquidityWheelBadge = { mount: mount };
})(window);
