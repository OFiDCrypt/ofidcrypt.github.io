/* ================================================================
   liquidity/lean-step.js
   Content that follows the lean (Madden, Jan 2, 2027: "Left alignment needs to be stepped with normal margin to follow line of
   lean and the lines also extend"). In a box whose left edge leans (liquidity/lean.css .lean-left), each row starts the normal
   margin in from the slanted edge at its own height, so lower rows start further left, and the lines between rows reach into
   the same space. It works on every leaning card, list and note on the page, now and when more are drawn later:
   .lean-left.card, .lean-left.list, .lean-left.dev. Nothing to call; lean.css has the margin (--lean-step-pad).
   Without this file, those boxes keep their wider fixed padding, so nothing ever touches the slanted edge.
   ================================================================ */
(function (root) {
  'use strict';
  if (root.LiquidityLeanStep || !root.ResizeObserver) return;
  var doc = root.document;
  var PICK = '.lean-left.card, .lean-left.list, .lean-left.dev';
  var tan = function () {
    var a = parseFloat(root.getComputedStyle(doc.documentElement).getPropertyValue('--lean-unangle')) || 8;   // lean.css, in degrees
    return Math.tan(a * Math.PI / 180);
  };

  /** The slanted edge sits (height - y) x tan(lean) in from the box's left at height y (the lean grows from the bottom left corner) */
  function step(box) {
    var h = box.clientHeight, t = tan();
    box.classList.add('is-stepped');
    [].forEach.call(box.children, function (row) {
      if (row.offsetParent !== box || root.getComputedStyle(row).position === 'absolute') return;   // hidden, or laid over the box
      var px = Math.max(0, Math.round((h - row.offsetTop) * t));
      if (row.style.marginLeft !== px + 'px') row.style.marginLeft = px + 'px';
    });
  }

  // Each box is stepped again whenever its size changes (text wraps, a value loads), which also settles the rows' own wrapping
  var seen = typeof root.WeakSet === 'function' ? new root.WeakSet() : null;
  var ro = new root.ResizeObserver(function (entries) { entries.forEach(function (e) { step(e.target); }); });
  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    var boxes = node.matches && node.matches(PICK) ? [node] : [];
    [].push.apply(boxes, node.querySelectorAll(PICK));
    boxes.forEach(function (b) { if (seen && seen.has(b)) return; if (seen) seen.add(b); ro.observe(b); });
  }
  function start() {
    scan(doc.body);
    new root.MutationObserver(function (list) { list.forEach(function (m) { [].forEach.call(m.addedNodes, scan); }); })
      .observe(doc.body, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start); else start();

  root.LiquidityLeanStep = { step: step };
})(window);

/* ================================================================
   End of liquidity/lean-step.js
   ================================================================ */
