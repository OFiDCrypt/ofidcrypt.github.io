/**
 * LIQUIDITY PANEL WAIT: mounts the points engine's panel (liquidity/points/liquidity-panel.js, the engine's copy, untouched) behind a
 * loading frame, for every page that shows it: the website's Leaderboard (site-board.js) and the Giddy's Shop app's Points tab
 * (apps/giddys-shop/mobile/native/points.js). Madden, Dec 27: the page must not pop in, and must not jump when it lands.
 *
 *   LiquidityPanelWait.mount(target, opts)   the same as LiquidityPanel.mount(target, opts), returns the panel
 *
 * While the first answer from the engine is on its way, the target shows the panel's own frame, built from the panel's own classes
 * with the same words as its signed-out view drawn as placeholder shapes (.lq-fill in liquidity/loading.css), so each block is the
 * size it will be, with the shared holo pass over the cards. Once the panel says online or offline and has stopped redrawing (its
 * board lands just after its status), it crossfades in, in place, while the box eases from the frame's height to the panel's
 * (.lq-swap), so nothing below jumps. Motion off: the panel simply replaces the frame. Without LiquidityPanel nothing happens.
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var SETTLE_MS = 300, GIVE_UP_MS = 8000, SWAP_MS = 520;

  function el(tag, attrs, kids) {
    var n = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  // A block whose words are drawn as a shape: the words keep it its real size. solid: the whole box is the shape (a button, a box).
  function fill(tag, cls, text, solid) { return el(tag, { class: (cls ? cls + ' ' : '') + 'lq-fill' + (solid ? ' lq-solid' : ''), 'aria-hidden': 'true' }, [el('span', { text: text })]); }

  var BLOCKS = {
    account: function () {
      return el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [
        fill('p', '', 'Collect points here and spend them in every Giddy\u2019s app.'),
        fill('div', 'lq-btn lq-primary', 'Play for points', true),
        el('div', { class: 'lq-row' }, [fill('div', 'lq-input', 'Code from another app', true), fill('div', 'lq-btn', 'Use code', true)]),
      ]);
    },
    boards: function () {
      return el('div', { class: 'lq-card lq-loader lq-loader--holo-pass' }, [
        el('h3', { text: 'Leaderboards' }),
        el('div', { class: 'lq-tabs' }, [fill('div', 'lq-tab', 'Giddy\u2019s', true), fill('div', 'lq-tab lq-right', 'Week', true), fill('div', 'lq-tab', 'All time', true)]),
        fill('p', 'lq-muted', 'No one on this board yet.'),
      ]);
    },
  };

  function frame(opts) {
    var kids = [el('header', { class: 'lq-head' }, [el('h2', { text: opts.title || 'Giddy\u2019s points' }), fill('span', 'lq-status', 'Online')])];
    (opts.sections || ['account', 'boards']).forEach(function (s) { if (BLOCKS[s]) kids.push(BLOCKS[s]()); });
    return el('section', { class: 'lq-panel lq-wait', 'aria-busy': 'true', 'aria-label': 'Loading' }, kids);
  }

  function mount(target, opts) {
    var P = root.LiquidityPanel;
    if (!P) return null;
    var wait = frame(opts || {}), holder = el('div');
    holder.hidden = true;
    target.replaceChildren(wait, holder);
    var done = false, settle = null, giveUp = null, obs = null;
    var calm = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function show() {
      if (done) return; done = true; obs.disconnect(); clearTimeout(giveUp); clearTimeout(settle);
      if (calm) { wait.remove(); holder.hidden = false; return; }
      // The frame's height first, then the swap class: .lq-swap lays both children over each other (position: absolute), so
      // measured after it the box was 0 px tall and the panel vanished, then grew back (Madden, Dec 27: "it reloads")
      target.style.height = target.offsetHeight + 'px';
      target.classList.add('lq-swap');
      holder.hidden = false;                               // laid over the frame, see-through to start
      var to = holder.offsetHeight;
      root.requestAnimationFrame(function () { target.classList.add('lq-swap-in'); target.style.height = to + 'px'; });
      root.setTimeout(function () { wait.remove(); target.classList.remove('lq-swap', 'lq-swap-in'); target.style.height = ''; }, SWAP_MS);
    }
    function check() { if (!holder.querySelector('.lq-status:not(.lq-checking)')) return; clearTimeout(settle); settle = root.setTimeout(show, SETTLE_MS); }
    obs = new root.MutationObserver(check);
    obs.observe(holder, { childList: true, subtree: true });
    giveUp = root.setTimeout(show, GIVE_UP_MS);   // the engine never answered: show the panel as it is (it says Offline itself)
    var panel = P.mount(holder, opts);
    check();
    return panel;
  }

  root.LiquidityPanelWait = Object.freeze({ mount: mount });
})(window);
