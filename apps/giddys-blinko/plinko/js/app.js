/**
 * PLINKO TEST PAGE: draws the board on a canvas, drops balls with js/physics.js, picks a prize from js/table.js and lists it.
 * Nothing is counted or sent anywhere. The prize table can be tuned on the page (saved on this device only), and "Drop 1,000 test balls"
 * shows where balls land with this board's physics, next to a fair board's odds.
 */
(function () {
  'use strict';

  const P = globalThis.PlinkoPhysics, T = globalThis.PlinkoTable;
  const $ = id => document.getElementById(id);
  const STORE = 'blinko-plinko-table', FADE_MS = 320, W = 360, H = 640;
  const ART = { bg: '../assets/themes/giddy/background.webp', ball: '../assets/shared/items/ball_main.webp', gold: '../assets/shared/coins/coin_cadg.webp',
    silver: '../assets/shared/coins/coin_giddy.webp', card: '../assets/cards/back.webp', powerup: 'assets/hot-streak.webp', chest: '../assets/shared/items/chest_closed.webp', logo: '../assets/shared/title_logo.webp' };
  if (!T.TABLE.enabled) { document.querySelector('.pk-main').innerHTML = '<p class="pk-muted">The Plinko test is turned off.</p>'; return; }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const table = JSON.parse(JSON.stringify(T.TABLE));
  try { const saved = JSON.parse(localStorage.getItem(STORE) || 'null'); if (saved && saved.prizes) table.prizes = saved.prizes; } catch (e) { /* nothing saved */ }

  // ---------- pictures: each fades in once it has loaded, never pops in ----------
  const pics = {};
  Object.entries(ART).forEach(([k, src]) => { const el = new Image(), rec = { el, t0: null }; el.onload = () => { rec.t0 = performance.now(); }; el.src = src; pics[k] = rec; });
  const alpha = k => (pics[k] && pics[k].t0 != null ? Math.min(1, (performance.now() - pics[k].t0) / FADE_MS) : 0);
  function draw(k, x, y, w, h) {
    const a = alpha(k); if (!a) return;
    ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(pics[k].el, x - w / 2, y - h / 2, w, h); ctx.restore();
  }

  // ---------- round state ----------
  let seed = (Date.now() & 0x7fffffff) || 1, sim, round, toast = null;
  function newRound() {
    sim = P.create({ rows: table.rows, seed: seed++ });
    round = { left: table.ballsPerRound, won: [], prizeRand: P.rng(seed * 7919) };
    $('again').hidden = true; renderBalls(); renderWon();
  }

  // ---------- drawing ----------
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let scale = 1;
  function resize() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 3), cssW = canvas.clientWidth || 360;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssW * H / W * dpr); scale = canvas.width / W;
  }

  function frame(now) {
    for (let i = 0; i < 3; i++) sim.step();   // the board runs 1.5x real time (3 physics steps a frame), so a drop takes about 3 seconds
    sim.balls.forEach(b => { if (b.cup && !b.paid) pay(b); });
    paint(now);
    canvas.classList.add('pk-ready');
    requestAnimationFrame(frame);
  }

  function paint(now) {
    const L = sim.L;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = '#12061f'; ctx.fillRect(0, 0, W, H);
    draw('bg', W / 2, H / 2, W, H);
    ctx.fillStyle = 'rgba(18, 6, 31, 0.45)'; ctx.fillRect(0, 0, W, H);
    // title
    draw('logo', W / 2, 46, 150, 62);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe0f5'; ctx.font = '800 24px Inter, system-ui, sans-serif'; ctx.fillText('BONUS ROUND', W / 2, 104);
    ctx.fillStyle = '#ffc2ec'; ctx.font = '500 12px Inter, system-ui, sans-serif'; ctx.fillText(round.left ? 'Tap to drop your ball' : 'Round over', W / 2, 122);
    // drop zone
    const g = ctx.createLinearGradient(L.dropMin, 0, L.dropMax, 0);
    g.addColorStop(0, 'rgba(255,128,213,0)'); g.addColorStop(0.5, `rgba(255,128,213,${round.left ? 0.75 : 0.2})`); g.addColorStop(1, 'rgba(255,128,213,0)');
    ctx.fillStyle = g; ctx.fillRect(L.dropMin - 10, L.dropY - 2, L.dropMax - L.dropMin + 20, 4);
    // pegs
    L.pegs.forEach(p => {
      ctx.fillStyle = 'rgba(255,128,213,0.25)'; ctx.beginPath(); ctx.arc(p.x, p.y, L.pegR + 2.5, 0, Math.PI * 2); ctx.fill();
      const pg = ctx.createRadialGradient(p.x - 1, p.y - 1, 0.5, p.x, p.y, L.pegR);
      pg.addColorStop(0, '#f2f6fc'); pg.addColorStop(1, '#8a95ab');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p.x, p.y, L.pegR, 0, Math.PI * 2); ctx.fill();
    });
    // cups
    table.cups.forEach((tier, k) => {
      const x0 = L.edges[k], w = L.pitch, t = table.tiers[tier], empty = tier === 'empty';
      ctx.fillStyle = empty ? 'rgba(14,8,24,0.8)' : 'rgba(26,15,46,0.85)'; roundRect(x0 + 2.5, L.cupTop + 4, w - 5, L.cupBottom - L.cupTop - 4, 5); ctx.fill();
      ctx.strokeStyle = t.color; ctx.globalAlpha = empty ? 0.45 : 1; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
      const cx = x0 + w / 2;
      if (tier === 'rare' || tier === 'good') draw('chest', cx, L.cupTop + 40, 20, 16);
      if (tier === 'small') draw('ball', cx, L.cupTop + 40, 14, 14);
      ctx.fillStyle = empty ? '#968caa' : '#fff0fa'; ctx.font = `700 ${empty ? 13 : 8.5}px Inter, system-ui, sans-serif`;
      ctx.fillText(t.label, cx, L.cupTop + 70);
    });
    L.edges.forEach(x => { ctx.fillStyle = '#e7defe'; roundRect(x - 1.5, L.cupTop, 3, L.cupBottom - L.cupTop + 4, 1.5); ctx.fill(); });
    ctx.fillStyle = '#2a1450'; ctx.fillRect(0, L.cupBottom + 4, W, H - L.cupBottom - 4);
    // balls
    sim.balls.forEach(b => { if (!b.paid || now - b.paidAt < 1600) draw('ball', b.x, b.y, L.ballR * 2, L.ballR * 2); });
    // prize toast
    if (toast) {
      const age = now - toast.t0, a = age < 200 ? age / 200 : age > 1800 ? Math.max(0, 1 - (age - 1800) / 300) : 1;
      if (a <= 0) toast = null;
      else {
        ctx.save(); ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(18,10,32,0.92)'; roundRect(60, 300, 240, 64, 16); ctx.fill();
        ctx.strokeStyle = toast.color; ctx.lineWidth = 2; ctx.stroke();
        if (toast.icon) draw(toast.icon, 96, 332, toast.icon === 'card' || toast.icon === 'powerup' ? 30 : 34, toast.icon === 'card' || toast.icon === 'powerup' ? 42 : 34);
        ctx.textAlign = toast.icon ? 'left' : 'center'; ctx.fillStyle = '#fff'; ctx.font = '700 15px Inter, system-ui, sans-serif';
        ctx.fillText(toast.text, toast.icon ? 122 : W / 2, 337);
        ctx.restore(); ctx.textAlign = 'center';
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- dropping and prizes ----------
  canvas.addEventListener('pointerdown', e => {
    if (!round.left) return;
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    if (y > sim.L.pegs[0].y - 8) return;   // drops start above the pegs
    round.left--; sim.drop(x); renderBalls();
  });

  function pay(b) {
    b.paid = true; b.paidAt = performance.now();
    const tier = table.cups[b.cup.index], prize = T.pick(table, tier, round.prizeRand());
    const t = table.tiers[tier];
    round.won.push({ cup: b.cup.index + 1, tier, prize });
    toast = { t0: performance.now(), text: prize ? prize.name : 'So close!', icon: prize && prize.icon, color: t.color };
    renderWon();
    if (!round.left && sim.balls.every(x => x.paid)) $('again').hidden = false;
  }

  function renderBalls() { $('balls').textContent = round.left ? `${round.left} ball${round.left === 1 ? '' : 's'} left` : 'No balls left'; }
  function renderWon() {
    $('won').innerHTML = round.won.length ? round.won.map(w => `<li>Cup ${w.cup} (${esc(table.tiers[w.tier].label === '\u2013' ? 'empty' : table.tiers[w.tier].label)}): ${esc(w.prize ? w.prize.name : 'So close!')}</li>`).join('')
      : '<li class="pk-muted">No drops yet.</li>';
  }
  $('again').addEventListener('click', newRound);

  // ---------- prize table ----------
  function renderTable() {
    $('table').innerHTML = Object.keys(table.prizes).map(tier => {
      const list = table.prizes[tier], sum = list.reduce((n, p) => n + Math.max(0, +p.weight || 0), 0) || 1, t = table.tiers[tier];
      return `<div class="pk-tier" style="color:${t.color}">${esc(tier[0].toUpperCase() + tier.slice(1))} cups</div>` + list.map((p, i) =>
        `<div class="pk-row"><span>${esc(p.name)}</span><input type="number" min="0" max="1000" step="1" value="${+p.weight}" data-tier="${tier}" data-i="${i}" aria-label="Share for ${esc(p.name)}"><span class="pk-pct">${Math.round(Math.max(0, +p.weight || 0) / sum * 100)}%</span></div>`).join('');
    }).join('');
  }
  $('table').addEventListener('change', e => {
    const el = e.target; if (!el.dataset.tier) return;
    table.prizes[el.dataset.tier][+el.dataset.i].weight = Math.max(0, Math.min(1000, Math.round(+el.value || 0)));
    try { localStorage.setItem(STORE, JSON.stringify({ prizes: table.prizes })); } catch (err) { /* private mode */ }
    renderTable();
  });
  $('reset').addEventListener('click', () => { table.prizes = JSON.parse(JSON.stringify(T.TABLE.prizes)); try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } renderTable(); });

  // ---------- odds check ----------
  $('sim').addEventListener('click', () => {
    const btn = $('sim'); btn.disabled = true; btn.textContent = 'Dropping...';
    setTimeout(() => {
      const L = sim.L, n = 1000, counts = Array(L.cups).fill(0);
      for (let s = 1; s <= n; s++) { const x = L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin), c = P.run(table.rows, seed * 1000 + s, x); if (c >= 0) counts[c]++; }
      const fair = T.fairOdds(table.rows), max = Math.max(...counts, 1), tiers = {};
      counts.forEach((c, k) => { const t = table.cups[k]; tiers[t] = tiers[t] || { got: 0, fair: 0 }; tiers[t].got += c; tiers[t].fair += fair[k]; });
      $('simout').innerHTML = `<div class="pk-bars">${counts.map((c, k) => `<span title="Cup ${k + 1}: ${c}" style="height:${Math.max(2, c / max * 100)}%;background:${table.tiers[table.cups[k]].color}"></span>`).join('')}</div>`
        + `<div class="pk-sum">${Object.entries(tiers).map(([t, v]) => `<span><b style="color:${table.tiers[t].color}">${esc(t[0].toUpperCase() + t.slice(1))}</b> ${(v.got / n * 100).toFixed(1)}%</span><span class="pk-muted">fair board ${(v.fair * 100).toFixed(1)}%</span>`).join('')}</div>`;
      requestAnimationFrame(() => { const b = $('simout').querySelector('.pk-bars'); if (b) b.classList.add('pk-in'); });
      btn.disabled = false; btn.textContent = 'Drop 1,000 test balls';
    }, 30);
  });

  addEventListener('resize', resize);
  newRound(); resize(); renderTable(); requestAnimationFrame(frame);
  globalThis.PlinkoTestPage = { table, newRound, get sim() { return sim; } };   // for the console
})();
