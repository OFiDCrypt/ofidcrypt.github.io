/**
 * PLINKO TEST PAGE: draws the board on a canvas, drops balls with js/physics.js, picks the cup and the prize from js/table.js and lists it.
 * Nothing is counted or sent anywhere. Tap anywhere across the top to drop (build 113). The cup is picked from the round's seed by the
 * table's odds and the ball is guided there with lively bounces. The odds and prize shares can be tuned on the page (saved on this device
 * only), and "Drop 1,000 test balls" shows where balls land against the table's odds.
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
  try { const saved = JSON.parse(localStorage.getItem(STORE) || 'null'); if (saved && saved.prizes) table.prizes = saved.prizes; if (saved && saved.odds) Object.assign(table.odds, saved.odds); } catch (e) { /* nothing saved */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ prizes: table.prizes, odds: table.odds })); } catch (err) { /* private mode */ } };

  // ---------- pictures: each fades in once it has loaded, never pops in ----------
  const pics = {};
  const loadPic = (k, src) => { if (pics[k]) return; const el = new Image(), rec = { el, t0: null }; el.onload = () => { rec.t0 = performance.now(); }; el.src = src; pics[k] = rec; };
  Object.entries(ART).forEach(([k, src]) => loadPic(k, src));

  // The rare cup's "A card" (build 115): which card the card distribution panel's settings would give from the Plinko source, on this device.
  // Needs the game's config and cards-admin/js/distribution.js; without them, or with Plinko switched off there, the prize stays "A card".
  const D = globalThis.CardsDistribution, GBc = globalThis.GBlinko, cardList = D && GBc && GBc.CONFIG ? D.cards(GBc) : null;
  function cardPrize(r) {
    if (!cardList) return null;
    const k = D.pick(D.load(cardList), cardList, 'plinko', r);
    if (!k) return null;
    const full = (GBc.sharedImages || {})[k.slot], key = 'card:' + k.id;
    if (full) loadPic(key, '../' + full.replace(/^assets\/cards\//, 'assets/cards/small/'));
    const label = k.boost ? `${k.name} (boost card)` : `#${String(k.num).padStart(4, '0')} ${k.name} (${k.rarity[0].toUpperCase() + k.rarity.slice(1)})`;
    return { id: 'card', name: label, icon: full ? key : 'card' };
  }
  const alpha = k => (pics[k] && pics[k].t0 != null ? Math.min(1, (performance.now() - pics[k].t0) / FADE_MS) : 0);
  function draw(k, x, y, w, h) {
    const a = alpha(k); if (!a) return;
    ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(pics[k].el, x - w / 2, y - h / 2, w, h); ctx.restore();
  }

  // ---------- round state ----------
  let seed = (Date.now() & 0x7fffffff) || 1, sim, round, toast = null;
  // Bonus mode (build 119): the game opens this page over its home screen as plinko/index.html?bonus=1&seed=N. One round from that seed,
  // no side panel, and the game is told when the last ball lands. Still nothing is counted.
  const qs = new URLSearchParams((globalThis.location && globalThis.location.search) || ''), bonus = qs.get('bonus') === '1';
  if (bonus && /^\d+$/.test(qs.get('seed') || '')) seed = (+qs.get('seed') & 0x7fffffff) || 1;
  if (bonus && document.documentElement) document.documentElement.classList.add('pk-bonus');
  let told = false;
  function newRound() {
    oddsLines = null;
    sim = P.create({ rows: table.rows, seed: seed++ });
    round = { left: table.ballsPerRound, won: [], prizeRand: P.rng(seed * 7919), cupRand: P.rng(seed * 104729) };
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
    for (let i = 0; i < 3; i++) sim.step();   // 3 physics steps a frame (118: slower, his ask), so a drop takes a little over 3 seconds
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
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, `rgba(255,128,213,${round.left ? 0.3 : 0.08})`); g.addColorStop(0.5, `rgba(255,128,213,${round.left ? 0.75 : 0.2})`); g.addColorStop(1, `rgba(255,128,213,${round.left ? 0.3 : 0.08})`);
    ctx.fillStyle = g; ctx.fillRect(0, L.dropY - 2, W, 4);
    // pegs
    L.pegs.forEach(p => {
      ctx.fillStyle = 'rgba(255,128,213,0.25)'; ctx.beginPath(); ctx.arc(p.x, p.y, L.pegR + 2.5, 0, Math.PI * 2); ctx.fill();
      const pg = ctx.createRadialGradient(p.x - 1, p.y - 1, 0.5, p.x, p.y, L.pegR);
      pg.addColorStop(0, '#f2f6fc'); pg.addColorStop(1, '#8a95ab');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p.x, p.y, L.pegR, 0, Math.PI * 2); ctx.fill();
    });
    // half-round bumpers on the walls
    L.bumpers.forEach(p => {
      ctx.fillStyle = '#b9c0d2'; ctx.beginPath(); ctx.arc(p.x, p.y, L.bumperR, p.x ? Math.PI / 2 : -Math.PI / 2, p.x ? Math.PI * 1.5 : Math.PI / 2); ctx.fill();
    });
    // cups
    table.cups.forEach((tier, k) => {
      const x0 = L.edges[k], w = L.pitch, t = table.tiers[tier], empty = tier === 'empty';
      ctx.fillStyle = empty ? 'rgba(14,8,24,0.8)' : 'rgba(26,15,46,0.85)'; roundRect(x0 + 2.5, L.cupTop + 4, w - 5, L.cupBottom - L.cupTop - 4, 5); ctx.fill();
      ctx.strokeStyle = t.color; ctx.globalAlpha = empty ? 0.45 : 1; ctx.lineWidth = 1.2; ctx.stroke(); ctx.globalAlpha = 1;
      const cx = x0 + w / 2;
      if (tier === 'rare' || tier === 'good') draw('chest', cx, L.cupTop + 40, 20, 16);
      ctx.fillStyle = empty ? '#968caa' : '#fff0fa'; ctx.font = `700 ${empty ? 13 : tier === 'small' ? 12 : 8.5}px Inter, system-ui, sans-serif`;
      ctx.fillText(t.label, cx, L.cupTop + (tier === 'small' ? 44 : 70));
    });
    L.edges.forEach(x => { ctx.fillStyle = '#e7defe'; roundRect(x - 1.5, L.cupTop, 3, L.cupBottom - L.cupTop + 4, 1.5); ctx.fill(); });
    ctx.fillStyle = '#2a1450'; ctx.fillRect(0, L.cupBottom + 4, W, H - L.cupBottom - 4);
    oddsPrint(L);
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
        const tall = /^card|powerup/.test(toast.icon || '');
        if (toast.icon) draw(toast.icon, 96, 332, tall ? 30 : 34, tall ? 42 : 34);
        ctx.textAlign = toast.icon ? 'left' : 'center'; ctx.fillStyle = '#fff'; ctx.font = `700 ${toast.text.length > 26 ? 11 : toast.text.length > 20 ? 12 : 15}px Inter, system-ui, sans-serif`;
        ctx.fillText(toast.text, toast.icon ? 122 : W / 2, 337);
        ctx.restore(); ctx.textAlign = 'center';
      }
    }
  }

  // The odds in small print along the bottom (118, Tokin: "Publish the odds in small print along the bottom"). Read from the same table the
  // drops use (tier odds), and the rare cup's card odds by rarity from the card distribution settings, so what is printed always matches.
  let oddsLines = null;                                                                  // worked out again on a new round or a table change
  function oddsText() {
    const sh = T.tierShares(table), pct = v => `${+(v * 100).toFixed(v >= 0.1 ? 1 : 2)}%`;
    const out = [`Odds per ball:  Rare ${pct(sh.rare || 0)}  \u00b7  Good ${pct(sh.good || 0)}  \u00b7  10 points ${pct(sh.small || 0)}  \u00b7  Empty ${pct(sh.empty || 0)}`];
    if (cardList) {
      const ch = D.chances(D.load(cardList), cardList, 'plinko'), by = {};
      cardList.emotes.concat(cardList.boosts).forEach(k => { by[k.rarity] = (by[k.rarity] || 0) + (ch[k.id] || 0); });
      const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'boost'].filter(r => by[r] > 0);
      if (order.length) out.push('Card in a Rare cup:  ' + order.map(r => `${r[0].toUpperCase() + r.slice(1)} ${pct(by[r])}`).join(' \u00b7 '));
    }
    return out;
  }
  function oddsPrint(L) {
    if (!oddsLines) oddsLines = oddsText();
    const y0 = L.cupBottom + 18;
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(232,224,250,0.82)';
    const line = (text, y, max = 9) => {   // small print, shrunk until it fits the board's width
      let size = max;
      do { ctx.font = `500 ${size}px Inter, system-ui, sans-serif`; size -= 0.5; } while (size > 6 && ctx.measureText && (ctx.measureText(text) || {}).width > W - 14);
      ctx.fillText(text, W / 2, y);
    };
    oddsLines.forEach((t, i) => line(t, y0 + 13 * i));
    line('Test round: nothing is counted', y0 + 26, 8);
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- dropping and prizes ----------
  canvas.addEventListener('pointerdown', e => {
    if (!round.left) return;
    const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height;
    if (y > sim.L.pegs[0].y - 8) return;   // drops start above the pegs
    round.left--; sim.drop(x, T.pickCup(table, round.cupRand())); renderBalls();
  });

  function pay(b) {
    b.paid = true; b.paidAt = performance.now();
    const tier = table.cups[b.cup.index], picked = T.pick(table, tier, round.prizeRand());
    const prize = picked && picked.id === 'card' ? (cardPrize(round.prizeRand()) || picked) : picked;
    const t = table.tiers[tier];
    round.won.push({ cup: b.cup.index + 1, tier, prize });
    toast = { t0: performance.now(), text: prize ? prize.name : 'So close!', icon: prize && prize.icon, color: t.color };
    renderWon();
    if (!round.left && sim.balls.every(x => x.paid)) {
      if (!bonus) $('again').hidden = false;
      else if (!told && globalThis.parent && globalThis.parent !== globalThis) { told = true; globalThis.parent.postMessage({ type: 'blinko-plinko', done: true }, '*'); }
    }
  }

  function renderBalls() { $('balls').textContent = round.left ? `${round.left} ball${round.left === 1 ? '' : 's'} left` : 'No balls left'; }
  function renderWon() {
    $('won').innerHTML = round.won.length ? round.won.map(w => `<li>Cup ${w.cup} (${esc(table.tiers[w.tier].label === '\u2013' ? 'empty' : table.tiers[w.tier].label)}): ${esc(w.prize ? w.prize.name : 'So close!')}</li>`).join('')
      : '<li class="pk-muted">No drops yet.</li>';
  }
  $('again').addEventListener('click', newRound);

  // ---------- prize table ----------
  function renderTable() {
    oddsLines = null;
    const shares = T.tierShares(table);
    $('odds').innerHTML = Object.keys(table.odds).map(tier =>
      `<div class="pk-row"><span style="color:${table.tiers[tier].color}">${esc(tier[0].toUpperCase() + tier.slice(1))}</span><input type="number" min="0" max="100" step="0.1" value="${+table.odds[tier]}" data-odds="${tier}" aria-label="Chance of ${esc(tier)}"><span class="pk-pct">${(shares[tier] * 100).toFixed(1)}%</span></div>`).join('');
    $('table').innerHTML = Object.keys(table.prizes).map(tier => {
      const list = table.prizes[tier], sum = list.reduce((n, p) => n + Math.max(0, +p.weight || 0), 0) || 1, t = table.tiers[tier];
      return `<div class="pk-tier" style="color:${t.color}">${esc(tier[0].toUpperCase() + tier.slice(1))} cups</div>` + list.map((p, i) =>
        `<div class="pk-row"><span>${esc(p.name)}</span><input type="number" min="0" max="1000" step="1" value="${+p.weight}" data-tier="${tier}" data-i="${i}" aria-label="Share for ${esc(p.name)}"><span class="pk-pct">${Math.round(Math.max(0, +p.weight || 0) / sum * 100)}%</span></div>`).join('');
    }).join('');
  }
  $('table').addEventListener('change', e => {
    const el = e.target; if (!el.dataset.tier) return;
    table.prizes[el.dataset.tier][+el.dataset.i].weight = Math.max(0, Math.min(1000, Math.round(+el.value || 0)));
    save(); renderTable();
  });
  $('odds').addEventListener('change', e => {
    const el = e.target; if (!el.dataset.odds) return;
    table.odds[el.dataset.odds] = Math.max(0, Math.min(100, Math.round((+el.value || 0) * 10) / 10));
    save(); renderTable();
  });
  $('reset').addEventListener('click', () => {
    table.prizes = JSON.parse(JSON.stringify(T.TABLE.prizes)); table.odds = { ...T.TABLE.odds };
    try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
    renderTable();
  });

  // ---------- odds check ----------
  $('sim').addEventListener('click', () => {
    const btn = $('sim'); btn.disabled = true; btn.textContent = 'Dropping...';
    setTimeout(() => {
      const L = sim.L, n = 1000, counts = Array(L.cups).fill(0), pickR = P.rng(seed * 31337);
      let same = 0;
      for (let s = 1; s <= n; s++) {
        const x = L.dropMin + ((s * 0.618034) % 1) * (L.dropMax - L.dropMin), want = T.pickCup(table, pickR()), c = P.run(table.rows, seed * 1000 + s, x, want);
        if (c >= 0) counts[c]++;
        if (c === want) same++;
      }
      const shares = T.tierShares(table), max = Math.max(...counts, 1), tiers = {};
      counts.forEach((c, k) => { const t = table.cups[k]; tiers[t] = (tiers[t] || 0) + c; });
      $('simout').innerHTML = `<div class="pk-bars">${counts.map((c, k) => `<span title="Cup ${k + 1}: ${c}" style="height:${Math.max(2, c / max * 100)}%;background:${table.tiers[table.cups[k]].color}"></span>`).join('')}</div>`
        + `<div class="pk-sum">${Object.entries(tiers).map(([t, v]) => `<span><b style="color:${table.tiers[t].color}">${esc(t[0].toUpperCase() + t.slice(1))}</b> ${(v / n * 100).toFixed(1)}%</span><span class="pk-muted">table ${(shares[t] * 100).toFixed(1)}%</span>`).join('')}</div>`
        + `<p class="pk-muted pk-small">${same} of ${n} balls landed in the cup the table picked.</p>`;
      requestAnimationFrame(() => { const b = $('simout').querySelector('.pk-bars'); if (b) b.classList.add('pk-in'); });
      btn.disabled = false; btn.textContent = 'Drop 1,000 test balls';
    }, 30);
  });

  addEventListener('resize', resize);
  newRound(); resize(); renderTable(); requestAnimationFrame(frame);
  globalThis.PlinkoTestPage = { table, newRound, get sim() { return sim; } };   // for the console
})();
