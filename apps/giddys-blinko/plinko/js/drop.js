/**
 * GIDDY DROP (Dec 30, Madden: "Build the preview"): the family version's bonus round, in place of Plinko. Google Play's Families policy
 * doesn't allow real or simulated gambling, so this is a timing game with no chance in it: a basket glides along the bottom, the ball
 * waits at the top, and a tap drops it straight down. A ball that lands in the basket is a catch. Three balls, each basket a little
 * faster and narrower. Nothing is won, lost or counted: no points, coins or cards, no odds, no prize cups.
 *
 * In the game: src/plinkoBonus.js opens drop.html in a full-screen frame (the family version only). Messages to the game, as the Plinko
 * board sends them ({ type: 'blinko-plinko' }): { ready } once loaded, { done } after the last ball, { close } on Continue.
 * The game may send { pause: true | false }. On its own (no game around it), Continue starts a new round.
 *
 *   GiddyDrop.step(state, dt)      moves the basket and the ball one step (pure, for tests)
 *   GiddyDrop.caught(state)        true when the falling ball is over the basket at the basket's rim
 *   GiddyDrop.ROUND                the three baskets: speed (board units a second) and width
 */
(function (root) {
  'use strict';

  const W = 360, H = 640;
  const BALL_R = 12, BALL_Y = 196, G = 1400;                  // the ball waits at BALL_Y and falls with gravity G
  const BASKET_Y = 540, BASKET_H = 44, MARGIN = 18;           // the basket's rim height and how close it glides to the sides
  const ROUND = Object.freeze([{ speed: 110, width: 96 }, { speed: 150, width: 84 }, { speed: 190, width: 72 }]);
  const RESULT_MS = 1100;                                      // how long "Caught it!" or "So close!" shows before the next ball

  /** A new round's state. */
  const fresh = () => ({ ball: 0, caught: 0, results: [], x: W / 2, dir: 1, drop: null, result: null, resultAt: 0, over: false });

  /** One step of dt seconds: the basket glides and turns at the sides; a falling ball moves down and is judged at the rim. */
  function step(s, dt) {
    if (s.over) return s;
    const b = ROUND[Math.min(s.ball, ROUND.length - 1)], half = b.width / 2;
    if (!s.result) {   // the basket stops while a result shows, so the player sees where it was
      s.x += s.dir * b.speed * dt;
      if (s.x > W - MARGIN - half) { s.x = W - MARGIN - half; s.dir = -1; }
      if (s.x < MARGIN + half) { s.x = MARGIN + half; s.dir = 1; }
    }
    if (s.drop && !s.result) {
      s.drop.vy += G * dt; s.drop.y += s.drop.vy * dt;
      if (s.drop.y + BALL_R >= BASKET_Y) {
        const hit = caught(s);
        s.result = hit ? 'caught' : 'missed';
        s.results.push(s.result);
        if (hit) { s.caught++; s.drop.y = BASKET_Y + BASKET_H / 2 - BALL_R; }
      }
    }
    return s;
  }
  /** The ball's centre is inside the basket's opening (its rim, less the ball's half). */
  function caught(s) {
    const b = ROUND[Math.min(s.ball, ROUND.length - 1)];
    return !!s.drop && Math.abs(s.drop.x - s.x) <= b.width / 2 - BALL_R * 0.5;
  }
  /** After the result: the next ball, or the end of the round. */
  function next(s) {
    s.ball++; s.drop = null; s.result = null;
    if (s.ball >= ROUND.length) s.over = true;
    return s;
  }

  const api = { step, caught, next, fresh, ROUND, W, H, BALL_Y, BASKET_Y, BALL_R };
  root.GiddyDrop = api;
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  // ---------- the page ----------
  const $ = id => document.getElementById(id);
  const canvas = $('board'), ctx = canvas.getContext('2d');
  const inGame = root.parent && root.parent !== root;
  const up = msg => { if (inGame) root.parent.postMessage(Object.assign({ type: 'blinko-plinko' }, msg), '*'); };
  let state = fresh(), paused = false, told = false;
  api.state = () => state;   // read only, for the pictures script (tests/shots/family.js)

  // pictures: each fades in once loaded, never pops in
  const pics = {};
  [['bg', '../assets/themes/giddy/background.webp'], ['ball', '../assets/shared/items/ball_main.webp'], ['logo', '../assets/shared/title_logo.webp']]
    .forEach(([k, src]) => { const el = new Image(), rec = { el, t0: null }; el.onload = () => { rec.t0 = performance.now(); }; el.src = src; pics[k] = rec; });
  const alpha = k => (pics[k] && pics[k].t0 != null ? Math.min(1, (performance.now() - pics[k].t0) / 320) : 0);
  const pic = (k, x, y, w, h) => { const a = alpha(k); if (!a) return; ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(pics[k].el, x - w / 2, y - h / 2, w, h); ctx.restore(); };

  let scale = 1, offX = 0, offY = 0;
  function resize() {
    const dpr = Math.min(root.devicePixelRatio || 1, 3), cw = canvas.clientWidth || W, ch = canvas.clientHeight || H;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    scale = Math.min(canvas.width / W, canvas.height / H); offX = (canvas.width - W * scale) / 2; offY = (canvas.height - H * scale) / 2;
  }
  addEventListener('resize', resize); resize();

  function basket(x, width) {
    const top = BASKET_Y, half = width / 2, lip = 6;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, top + BASKET_H + 8, half, 7, 0, 0, Math.PI * 2); ctx.fill();   // shadow
    const g = ctx.createLinearGradient(0, top, 0, top + BASKET_H); g.addColorStop(0, '#b05cff'); g.addColorStop(1, '#5b2a9e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - half, top);
    ctx.lineTo(x + half, top);
    ctx.lineTo(x + half - 10, top + BASKET_H);
    ctx.lineTo(x - half + 10, top + BASKET_H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2;   // a woven look: two bands
    [0.4, 0.72].forEach(f => { ctx.beginPath(); ctx.moveTo(x - half + 10 * f, top + BASKET_H * f); ctx.lineTo(x + half - 10 * f, top + BASKET_H * f); ctx.stroke(); });
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - half - 3, top - lip / 2, width + 6, lip, 3) : ctx.rect(x - half - 3, top - lip / 2, width + 6, lip); ctx.fill();   // the gold rim
  }
  function ballAt(x, y) {
    if (alpha('ball')) pic('ball', x, y, BALL_R * 2.2, BALL_R * 2.2);
    else { ctx.fillStyle = '#ff80d5'; ctx.beginPath(); ctx.arc(x, y, BALL_R, 0, Math.PI * 2); ctx.fill(); }
  }
  function paint(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#12061f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const a = alpha('bg');
    if (a) {
      const k = Math.max(canvas.width / W, canvas.height / H);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.drawImage(pics.bg.el, (canvas.width - W * k) / 2, (canvas.height - H * k) / 2, W * k, H * k);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(18, 6, 31, 0.45)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offX, offY);
    pic('logo', W / 2, 52, 150, 62);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe0f5'; ctx.font = '800 26px Inter, system-ui, sans-serif'; ctx.fillText('GIDDY DROP', W / 2, 112);
    ctx.fillStyle = '#ffc2ec'; ctx.font = '500 13px Inter, system-ui, sans-serif';
    ctx.fillText(state.over ? 'Round over' : 'Tap to drop the ball into the basket', W / 2, 134);
    // balls left: one dot per ball, gold once caught, dim once missed, bright for the ones to come
    for (let i = 0; i < ROUND.length; i++) {
      const x = W / 2 + (i - 1) * 26, r = state.results[i];
      ctx.fillStyle = r === 'caught' ? '#ffd34d' : r === 'missed' ? 'rgba(255,255,255,0.25)' : '#ff80d5';
      ctx.beginPath(); ctx.arc(x, 160, 6, 0, Math.PI * 2); ctx.fill();
    }
    const b = ROUND[Math.min(state.ball, ROUND.length - 1)];
    basket(state.x, b.width);
    if (!state.over) {
      if (state.drop) ballAt(state.drop.x, state.drop.y);
      else { ctx.fillStyle = 'rgba(255,128,213,0.35)'; ctx.fillRect(W / 2 - 1, BALL_Y + BALL_R + 6, 2, BASKET_Y - BALL_Y - BALL_R - 14); ballAt(W / 2, BALL_Y); }   // a faint line shows where it will fall
    }
    if (state.result) {
      ctx.fillStyle = state.result === 'caught' ? '#ffd34d' : '#cfc3ee'; ctx.font = '800 22px Inter, system-ui, sans-serif';
      ctx.fillText(state.result === 'caught' ? 'Caught it!' : 'So close!', W / 2, 330);
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!paused) {
      step(state, dt);
      if (state.result && !state.resultAt) state.resultAt = now;
      if (state.result && now - state.resultAt > RESULT_MS) { state.resultAt = 0; next(state); if (state.over) end(); }
    }
    paint(now);
    canvas.classList.add('dr-ready');
    requestAnimationFrame(frame);
  }
  function dropBall() {
    if (paused || state.over || state.drop) return;
    state.drop = { x: W / 2, y: BALL_Y, vy: 0 };
  }
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); dropBall(); });
  addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); dropBall(); } });

  const endBox = $('end');
  function end() {
    const n = state.caught;
    $('end-title').textContent = n === ROUND.length ? 'Perfect!' : n ? 'Nice drops!' : 'Good try!';
    $('end-body').textContent = `You caught ${n} of ${ROUND.length}. Giddy Drop is just for fun: nothing is won or lost.`;
    $('again').hidden = inGame;   // in the game, Continue goes back to it; on its own, both are here
    endBox.hidden = false; requestAnimationFrame(() => endBox.classList.add('dr-in'));
    if (!told) { told = true; up({ done: true }); }
  }
  const restart = () => { endBox.classList.remove('dr-in'); endBox.hidden = true; state = fresh(); };
  $('continue').addEventListener('click', () => { if (inGame) up({ close: true }); else restart(); });
  $('again').addEventListener('click', restart);
  addEventListener('message', e => { if (e.source === root.parent && e.data && e.data.type === 'blinko-plinko' && typeof e.data.pause === 'boolean') paused = e.data.pause; });
  up({ ready: true });
  requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
