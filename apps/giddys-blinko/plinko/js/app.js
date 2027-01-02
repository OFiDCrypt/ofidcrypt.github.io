/**
 * PLINKO TEST PAGE: draws the board on a canvas, drops balls with js/physics.js, picks the cup and the prize from js/table.js and lists it.
 * Nothing is counted or sent anywhere. Tap anywhere across the top to drop (build 113). The cup is picked from the round's seed by the
 * table's odds and the ball is guided there with lively bounces. The odds and prize shares can be tuned on the page (saved on this device
 * only), and "Drop 1,000 test balls" shows where balls land against the table's odds.
 *
 * Bonus mode (?bonus=1, opened by the game, src/plinkoBonus.js), since Dec 29 (Madden: "make Plinko full screen"):
 *  - full screen: the board is as big as the screen allows and the background fills the rest; no header, side panel or bar (the balls
 *    left are drawn under the title instead)
 *  - counted (?counted=1): the game hands over the points engine's three drops ({ plan }); each ball is guided to its drop's cup and pays
 *    that drop's prize. A card won is sent up to the game ({ card }), which plays the gift reveal while the board holds still ({ pause }).
 *    No plan (no connection, switched off): the round plays from its seed, as the uncounted bonus round.
 *  - the end: a variation of the game's results panel (view/banner.js): COINS, POINTS, CARDS and the total, with Continue.
 */
(function () {
  'use strict';

  const P = globalThis.PlinkoPhysics, T = globalThis.PlinkoTable;
  const $ = id => document.getElementById(id);
  const STORE = 'blinko-plinko-table', FADE_MS = 320, W = 360, H = 640;
  const ART = {
    bg: '../assets/themes/giddy/background.webp',
    ball: '../assets/shared/items/ball_main.webp',
    gold: '../assets/shared/coins/coin_cadg.webp',
    silver: '../assets/shared/coins/coin_giddy.webp',
    card: '../assets/cards/back.webp',
    powerup: 'assets/hot-streak.webp',
    chest: '../assets/shared/items/chest_closed.webp',
    logo: '../assets/shared/title_logo.webp',
    cardsLogo: '../assets/cards/book/cards-word.webp',
  };   // the holo "Cards" word from the Giddy's Cards logo over the cards won (Tokin, Dec 30: centred; "Just use Cards": the screen already says Giddy's)
  if (!T.TABLE.enabled) { document.querySelector('.pk-main').innerHTML = '<p class="pk-muted">The Plinko test is turned off.</p>'; return; }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const table = JSON.parse(JSON.stringify(T.TABLE));
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.prizes) table.prizes = saved.prizes;
    if (saved && saved.odds) Object.assign(table.odds, saved.odds);
  } catch (e) {
    /* nothing saved */
  }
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
  const counting = bonus && qs.get('counted') === '1';
  // Win test (build 145; Tokin, Dec 28: "I can't simulate end of round I haven't won yet", Dec 30 "Rebuild"): ?win=card, gold, rare, good,
  // powerup or 10 makes every ball of a round that doesn't count land in a cup that gives that prize, so the end of a winning round can be
  // seen. Never in a counted round (the engine's drops decide those), shown on the board, nothing counted.
  const WIN = { card: ['rare', 'card'], gold: ['rare', 'gold'], rare: ['rare'], good: ['good'], powerup: ['good', 'powerup'], 10: ['small', 'points10'] };
  const WIN_SAY = { card: 'a card', gold: 'a gold coin', rare: 'a Rare prize', good: 'a Good prize', powerup: 'a power-up card', 10: '10 points' };
  const winTest = !counting && WIN[qs.get('win')] && table.cups.includes(WIN[qs.get('win')][0]) ? qs.get('win') : null;
  function winCup(r) {   // a cup of the asked tier, picked fairly among that tier's cups
    const cups = table.cups.map((t, k) => (t === WIN[winTest][0] ? k : -1)).filter(k => k >= 0);
    return cups[Math.min(cups.length - 1, Math.floor(r * cups.length))];
  }
  let plan = null, waiting = counting, paused = false;   // plan: the engine's drops; waiting: a counted round before they arrive; paused: a card's reveal is up
  const up = msg => { if (globalThis.parent && globalThis.parent !== globalThis) globalThis.parent.postMessage(Object.assign({ type: 'blinko-plinko' }, msg), '*'); };
  if (bonus) {
    addEventListener('message', e => {
      if (e.source !== globalThis.parent || !e.data || e.data.type !== 'blinko-plinko') return;
      if (e.data.final) {
        plan = e.data.plan && Array.isArray(e.data.plan.drops) && e.data.plan.drops.length ? e.data.plan : null;
        waiting = false;
        if (plan) {
          round.left = plan.drops.length;
          renderBalls();
        }
      }
      if (typeof e.data.pause === 'boolean') paused = e.data.pause;
      // the player's chosen card back (the game's theme store) for cards until their picture is there; only a picture in the game's own card folder
      if (typeof e.data.back === 'string' && /^assets\/cards\/[\w\/.-]+\.webp$/.test(e.data.back) && !/\.\./.test(e.data.back)) {
        ART.card = '../' + e.data.back;
        delete pics.card;
        loadPic('card', ART.card);
      }
    });
    up({ ready: true });
  }
  function newRound() {
    oddsLines = null;
    sim = P.create({ rows: table.rows, seed: seed++ });
    round = { left: table.ballsPerRound, won: [], prizeRand: P.rng(seed * 7919), cupRand: P.rng(seed * 104729) };
    $('again').hidden = true; renderBalls(); renderWon();
  }

  // ---------- drawing ----------
  const canvas = $('board'), ctx = canvas.getContext('2d');
  let scale = 1, offX = 0, offY = 0, dprNow = 1;   // the board's scale and where it sits on the canvas (full screen: centred, the background fills round it)
  function resize() {
    const dpr = dprNow = Math.min(globalThis.devicePixelRatio || 1, 3), cssW = canvas.clientWidth || 360;
    if (!bonus) { canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssW * H / W * dpr); scale = canvas.width / W; offX = offY = 0; return; }
    const cssH = canvas.clientHeight || cssW * H / W;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    scale = Math.min(canvas.width / W, canvas.height / H);          // the whole board always shows, as big as the screen allows
    offX = (canvas.width - W * scale) / 2; offY = (canvas.height - H * scale) / 2;
  }
  /** The background picture over the whole canvas (full screen), cropped to fill like CSS cover. */
  function paintBackdrop() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#12061f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    const a = alpha('bg');
    if (a) {
      const k = Math.max(canvas.width / W, canvas.height / H), w = W * k, h = H * k;
      ctx.save(); ctx.globalAlpha = a; ctx.drawImage(pics.bg.el, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h); ctx.restore();
    }
    ctx.fillStyle = 'rgba(18, 6, 31, 0.45)'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function frame(now) {
    if (!paused) for (let i = 0; i < 3; i++) sim.step();   // 3 physics steps a frame (118: slower, his ask), so a drop takes a little over 3 seconds; held still under a card's reveal
    sim.balls.forEach(b => { if (b.cup && !b.paid) pay(b); });
    paint(now);
    canvas.classList.add('pk-ready');
    requestAnimationFrame(frame);
  }

  function paint(now) {
    const L = sim.L;
    if (bonus) { paintBackdrop(); ctx.setTransform(scale, 0, 0, scale, offX, offY); }
    else {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = '#12061f'; ctx.fillRect(0, 0, W, H);
      draw('bg', W / 2, H / 2, W, H);
      ctx.fillStyle = 'rgba(18, 6, 31, 0.45)'; ctx.fillRect(0, 0, W, H);
    }
    // title
    draw('logo', W / 2, 46, 150, 62);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffe0f5'; ctx.font = '800 24px Inter, system-ui, sans-serif'; ctx.fillText('BONUS ROUND', W / 2, 104);
    ctx.fillStyle = '#ffc2ec'; ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillText(waiting ? 'Getting your prizes ready\u2026' : round.left ? 'Tap anywhere above the pegs to drop' : 'Round over', W / 2, 122);
    if (bonus) paintBallsLeft();
    // drop zone: the whole space above the pegs (build 146), a faint glow that deepens toward the pegs, and the old line where it meets them
    if (round.left && !waiting) {
      const zg = ctx.createLinearGradient(0, L.dropTop, 0, L.dropBottom + L.ballR);
      zg.addColorStop(0, 'rgba(255,128,213,0)'); zg.addColorStop(1, 'rgba(255,128,213,0.07)');
      ctx.fillStyle = zg; ctx.fillRect(0, L.dropTop, W, L.dropBottom + L.ballR - L.dropTop);
    }
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, `rgba(255,128,213,${round.left ? 0.3 : 0.08})`);
    g.addColorStop(0.5, `rgba(255,128,213,${round.left ? 0.75 : 0.2})`);
    g.addColorStop(1, `rgba(255,128,213,${round.left ? 0.3 : 0.08})`);
    ctx.fillStyle = g; ctx.fillRect(0, L.dropBottom + L.ballR + 1, W, 3);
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
      // what the cup can pay, as coins (Madden, Dec 29: "the silver coins and the gold coins too"): gold in a rare cup, silver in good and 10 cups
      const coin = tier === 'rare' ? 'gold' : tier === 'good' || tier === 'small' ? 'silver' : null;
      if (coin) draw(coin, cx, L.cupTop + (tier === 'small' ? 66 : 88), 13, 13);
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
    line(
      plan
        ? 'Prizes count: points, coins and cards go to your account'
        : winTest
          ? `Test round: every ball wins ${WIN_SAY[winTest]}, nothing is counted`
          : 'Test round: nothing is counted',
      y0 + 26,
      8
    );
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // ---------- dropping and prizes ----------
  canvas.addEventListener('pointerdown', e => {
    if (!round.left || waiting || paused || scoreShown) return;
    const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;   // screen px to canvas px, then to board units
    const x = ((e.clientX - r.left) * k - offX) / scale, y = ((e.clientY - r.top) * k - offY) / scale;
    if (y > sim.L.pegs[0].y - 8) return;   // drops start above the pegs, from wherever was tapped there (build 146, as in Blinko)
    const n = (plan ? plan.drops.length : table.ballsPerRound) - round.left;   // which ball this is (0, 1, 2)
    const cup = plan ? plan.drops[n].cup : winTest ? winCup(round.cupRand()) : T.pickCup(table, round.cupRand());   // counted: the engine's cup for this ball
    round.left--; const b = sim.drop(x, cup, y); b.n = n; renderBalls();
  });

  function pay(b) {
    b.paid = true; b.paidAt = performance.now();
    const drop = plan && plan.drops[b.n];
    let tier, prize;
    if (drop) {   // counted: the engine's prize for this ball (the ball was guided to its cup)
      tier = drop.tier; prize = enginePrize(drop);
      if (drop.card) up({ card: { id: drop.card.id, copy: drop.card.copy }, ball: drop.ball });   // the game plays the gift reveal by rarity
    } else {
      tier = table.cups[b.cup.index];
      const want = winTest && WIN[winTest][1], forced = want && (table.prizes[tier] || []).find(p => p.id === want);
      const picked = forced || T.pick(table, tier, round.prizeRand());
      prize = picked && picked.id === 'card' ? (cardPrize(round.prizeRand()) || picked) : picked;
    }
    const t = table.tiers[tier];
    round.won.push({ cup: b.cup.index + 1, tier, prize, drop: drop || null });
    toast = { t0: performance.now(), text: prize ? prize.name : 'So close!', icon: prize && prize.icon, color: t.color };
    renderWon();
    if (!round.left && sim.balls.every(x => x.paid)) {
      if (!bonus) $('again').hidden = false;
      else if (!told) { told = true; up({ done: true }); setTimeout(showScore, 1900); }   // the last prize line shows first, then the results
    }
  }

  /** A counted drop's prize as the board shows it: the engine's card (its picture from the game's files), else the table's own icon. */
  function enginePrize(d) {
    if (d.card) {
      const F = globalThis.GBlinko && globalThis.GBlinko.CardFaces, full = F ? F.small(d.card.id) : null, key = 'card:' + d.card.id;   // any card type (core/cardFaces.js)
      if (full) loadPic(key, '../' + full);
      const rar = d.card.rarity ? ` (${d.card.rarity[0].toUpperCase() + d.card.rarity.slice(1)})` : '';
      return { id: 'card', name: `${d.card.name}${rar}`, icon: full ? key : 'card', card: d.card };
    }
    const own = [].concat(...Object.values(table.prizes)).find(p => p.id === d.prize.id);
    return { id: d.prize.id, name: d.prize.id === 'powerup' ? 'Power-up card (not counted yet)' : d.prize.name, icon: own ? own.icon : null };
  }

  // The balls left, drawn under the title (full screen has no bar under the board)
  function paintBallsLeft() {
    const total = plan ? plan.drops.length : table.ballsPerRound, y = 142;
    for (let i = 0; i < total; i++) {
      const x = W / 2 + (i - (total - 1) / 2) * 22;
      ctx.save(); ctx.globalAlpha *= i < round.left ? 1 : 0.22; draw('ball', x, y, 14, 14); ctx.restore();
    }
  }

  // ---------- the end of a bonus round: a variation of the game's results panel (view/banner.js) ----------
  // Same parts as the round's results: a dark rounded panel with a gold edge, one heading per kind (COINS, POINTS, CARDS), an icon in
  // front of each row and the total underneath, then Continue. Values: the engine's for a counted round, else the coin values for show.
  const SHOW_VALUE = { gold: 500, silver1: 50, silver2: 100, points10: 10 };
  let scoreShown = false;
  function showScore() {
    if (scoreShown) return;
    scoreShown = true;
    const rows = { gold: 0, silver: 0, points: 0 }, value = { gold: 0, silver: 0, points: 0 }, cards = [];
    let total = 0;
    round.won.forEach(w => {
      const id = w.prize && w.prize.id, pts = w.drop ? (w.drop.points || 0) : (SHOW_VALUE[id] || 0);
      if (id === 'gold') { rows.gold += 1; value.gold += pts; }
      else if (id === 'silver1' || id === 'silver2') { rows.silver += id === 'silver2' ? 2 : 1; value.silver += pts; }
      else if (id === 'points10') { rows.points += 1; value.points += pts; }
      else if (id === 'card') cards.push({ prize: w.prize, pts });
      total += pts;
    });
    const row = (icon, label, v) =>
      `<div class="pk-s-row">${icon ? `<img src="${ART[icon]}" alt="">` : '<span class="pk-s-dot"></span>'}<span>${esc(label)}</span><b>${v ? '+' + v.toLocaleString('en-US') : ''}</b></div>`;
    const coinRows = [
      rows.gold && row('gold', `Gold coin${rows.gold > 1 ? 's' : ''} \u00d7 ${rows.gold}`, value.gold),
      rows.silver && row('silver', `Silver coin${rows.silver > 1 ? 's' : ''} \u00d7 ${rows.silver}`, value.silver),
    ].filter(Boolean);
    const cardThumbs = cards
      .map(c => {
        const k = c.prize.card || {},
          pic = pics[c.prize.icon];
        return `<figure class="pk-s-card"><img src="${pic ? pic.el.src : ART.card}" alt=""><figcaption>${esc(k.name || c.prize.name)}${k.copy ? `<small>No. ${k.copy}</small>` : ''}</figcaption></figure>`;
      })
      .join('');
    const counted = !!plan, capped = counted && plan.points && plan.points.overDailyCap;
    const note = !counted ? 'Test round: nothing is counted' : capped ? 'Today\u2019s points limit is reached: your cards still count' : 'Added to your points';
    const box = document.createElement('div');
    box.className = 'pk-score'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Bonus round results');
    box.innerHTML =
      `<div class="pk-s-panel"><h2>Bonus round</h2>` +
      (coinRows.length ? `<h3>COINS</h3>${coinRows.join('')}` : '') +
      (rows.points ? `<h3>POINTS</h3>${row(null, `10 points \u00d7 ${rows.points}`, value.points)}` : '') +
      (cards.length
        ? `<h3 class="pk-s-cardshead"><img class="pk-s-logo" src="${ART.cardsLogo}" alt="Cards"><span>${cards.reduce((n, c) => n + c.pts, 0) ? '+' + cards.reduce((n, c) => n + c.pts, 0).toLocaleString('en-US') : ''}</span></h3><div class="pk-s-cards">${cardThumbs}</div>`
        : '') +
      (!coinRows.length && !rows.points && !cards.length ? '<p class="pk-s-none">So close! No prizes this time.</p>' : '') +
      `<div class="pk-s-total"><span>Total</span><b>${(counted ? (plan.points.paid != null ? plan.points.paid : total) : total).toLocaleString('en-US')} pts</b></div>` +
      `<p class="pk-s-note">${esc(note)}</p></div><button class="pk-btn pk-primary pk-s-go" type="button">Continue</button>`;
    document.body.appendChild(box);
    const logo = box.querySelector('.pk-s-logo');   // fades in once loaded, never pops in
    if (logo) {
      const on = () => logo.classList.add('pk-in');
      if (logo.complete && logo.naturalWidth) requestAnimationFrame(on);
      else {
        logo.addEventListener('load', on);
        logo.addEventListener('error', () => logo.remove());
      }
    }
    requestAnimationFrame(() => box.classList.add('pk-in'));
    box.querySelector('.pk-s-go').addEventListener('click', () => up({ close: true }));
  }

  function renderBalls() { $('balls').textContent = round.left ? `${round.left} ball${round.left === 1 ? '' : 's'} left` : 'No balls left'; }
  function renderWon() {
    $('won').innerHTML = round.won.length
      ? round.won
          .map(
            w =>
              `<li>Cup ${w.cup} (${esc(table.tiers[w.tier].label === '\u2013' ? 'empty' : table.tiers[w.tier].label)}): ${esc(w.prize ? w.prize.name : 'So close!')}</li>`
          )
          .join('')
      : '<li class="pk-muted">No drops yet.</li>';
  }
  $('again').addEventListener('click', newRound);

  // ---------- prize table ----------
  function renderTable() {
    oddsLines = null;
    const shares = T.tierShares(table);
    $('odds').innerHTML = Object.keys(table.odds)
      .map(
        tier =>
          `<div class="pk-row"><span style="color:${table.tiers[tier].color}">${esc(tier[0].toUpperCase() + tier.slice(1))}</span><input type="number" min="0" max="100" step="0.1" value="${+table.odds[tier]}" data-odds="${tier}" aria-label="Chance of ${esc(tier)}"><span class="pk-pct">${(shares[tier] * 100).toFixed(1)}%</span></div>`
      )
      .join('');
    $('table').innerHTML = Object.keys(table.prizes).map(tier => {
      const list = table.prizes[tier], sum = list.reduce((n, p) => n + Math.max(0, +p.weight || 0), 0) || 1, t = table.tiers[tier];
      return (
        `<div class="pk-tier" style="color:${t.color}">${esc(tier[0].toUpperCase() + tier.slice(1))} cups</div>` +
        list
          .map(
            (p, i) =>
              `<div class="pk-row"><span>${esc(p.name)}</span><input type="number" min="0" max="1000" step="1" value="${+p.weight}" data-tier="${tier}" data-i="${i}" aria-label="Share for ${esc(p.name)}"><span class="pk-pct">${Math.round((Math.max(0, +p.weight || 0) / sum) * 100)}%</span></div>`
          )
          .join('')
      );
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
      $('simout').innerHTML =
        `<div class="pk-bars">${counts.map((c, k) => `<span title="Cup ${k + 1}: ${c}" style="height:${Math.max(2, (c / max) * 100)}%;background:${table.tiers[table.cups[k]].color}"></span>`).join('')}</div>` +
        `<div class="pk-sum">${Object.entries(tiers)
          .map(
            ([t, v]) =>
              `<span><b style="color:${table.tiers[t].color}">${esc(t[0].toUpperCase() + t.slice(1))}</b> ${((v / n) * 100).toFixed(1)}%</span><span class="pk-muted">table ${(shares[t] * 100).toFixed(1)}%</span>`
          )
          .join('')}</div>` +
        `<p class="pk-muted pk-small">${same} of ${n} balls landed in the cup the table picked.</p>`;
      requestAnimationFrame(() => { const b = $('simout').querySelector('.pk-bars'); if (b) b.classList.add('pk-in'); });
      btn.disabled = false; btn.textContent = 'Drop 1,000 test balls';
    }, 30);
  });

  addEventListener('resize', resize);
  newRound(); resize(); renderTable(); requestAnimationFrame(frame);
  globalThis.PlinkoTestPage = { table, newRound, get sim() { return sim; } };   // for the console
})();
