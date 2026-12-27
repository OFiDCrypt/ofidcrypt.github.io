/**
 * PLINKO TEST: the ball's own physics, separate from the game's (src/sim/ is not touched, so replays of normal rounds stay exact).
 * Deterministic: the same seed and drop spot always give the same path and cup. Units are the game's 360 x 640 screen.
 *
 *   const sim = PlinkoPhysics.create({ rows: 12, seed: 42 });
 *   const ball = sim.drop(x);                 // x: where the ball starts (kept inside the drop zone)
 *   while (!ball.cup && sim.t < 30) sim.step();   // ball.cup = { index } once it settles
 *   PlinkoPhysics.run(rows, seed, x)          // the same, in one call: the cup index it lands in
 */
(function (root) {
  'use strict';

  const W = 360, BALL_R = 8, PEG_R = 3.5, TOP = 172, DY = 25, CUP_TOP = 480, CUP_BOTTOM = 592, DIVIDER = 1.5;
  // Tuned (Dec 27) so 3,000 test drops land close to a fair board's odds: Rare about 0.8%, Good 2.7%, Empty 49%, Small 47% (fair: 0.6, 3.2, 49.4, 46.7).
  const G = 900, DT = 1 / 120, BOUNCE = 0.25, WALL_BOUNCE = 0.4, JITTER = 8, MAX_SPEED = 350, DRAG = 0.985;

  /** A small fast seeded random (mulberry32). */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /** The board for this many rows: pegs (staggered rows), cup edges and the drop zone. */
  function layout(rows = 12) {
    const cups = rows + 1, pitch = W / cups, pegs = [];
    for (let i = 0; i < rows; i++) {
      const xs = i % 2 === 0 ? Array.from({ length: cups - 1 }, (_, j) => pitch * (j + 1)) : Array.from({ length: cups }, (_, j) => pitch * (j + 0.5)).slice(1, -1);
      xs.forEach(x => pegs.push({ x, y: TOP + i * DY }));
    }
    const edges = Array.from({ length: cups + 1 }, (_, k) => k * pitch);
    return { W, rows, cups, pitch, pegs, edges, ballR: BALL_R, pegR: PEG_R, cupTop: CUP_TOP, cupBottom: CUP_BOTTOM, dropY: TOP - 30,
      dropMin: W / 2 - pitch * 2, dropMax: W / 2 + pitch * 2 };   // the drop zone: the middle, so the edge cups stay rare
  }

  function create({ rows = 12, seed = 1 } = {}) {
    const L = layout(rows), rand = rng(seed);
    const sim = { L, t: 0, balls: [],
      drop(x) {
        const b = { x: Math.min(L.dropMax, Math.max(L.dropMin, +x || W / 2)), y: L.dropY, vx: (rand() - 0.5) * 20, vy: 0, cup: null, still: 0, hits: 0 };
        sim.balls.push(b); return b;
      },
      step() { sim.t += DT; sim.balls.forEach(b => { if (!b.cup) move(b); }); },
    };

    function collideCircle(b, cx, cy, r, bounce, jitter) {
      const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), min = r + BALL_R;
      if (d >= min || d === 0) return false;
      const nx = dx / d, ny = dy / d;
      b.x = cx + nx * min; b.y = cy + ny * min;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= (1 + bounce) * vn * nx; b.vy -= (1 + bounce) * vn * ny; }
      if (jitter) b.vx += (rand() - 0.5) * JITTER;   // a peg is never perfectly round: a little sideways nudge, from the seed
      b.hits++;
      return true;
    }

    function move(b) {
      b.vy += G * DT; b.vx *= DRAG;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
      b.x += b.vx * DT; b.y += b.vy * DT;
      // pegs
      for (const p of L.pegs) if (Math.abs(p.y - b.y) < 14 && Math.abs(p.x - b.x) < 14) collideCircle(b, p.x, p.y, PEG_R, BOUNCE, true);
      // side walls
      if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * WALL_BOUNCE; }
      if (b.x > W - BALL_R) { b.x = W - BALL_R; b.vx = -Math.abs(b.vx) * WALL_BOUNCE; }
      // cup dividers: thin posts from the cup top down, with a round cap on top
      if (b.y > CUP_TOP - BALL_R) {
        for (const ex of L.edges) {
          if (Math.abs(b.x - ex) > BALL_R + DIVIDER + 1) continue;
          if (b.y < CUP_TOP) collideCircle(b, ex, CUP_TOP, DIVIDER, BOUNCE, true);
          else if (Math.abs(b.x - ex) < BALL_R + DIVIDER) { b.x = ex + Math.sign(b.x - ex || 1) * (BALL_R + DIVIDER); b.vx = -b.vx * WALL_BOUNCE; }
        }
      }
      // cup floor
      if (b.y > CUP_BOTTOM - BALL_R) {
        b.y = CUP_BOTTOM - BALL_R;
        b.vy = -Math.abs(b.vy) * 0.25; b.vx *= 0.8;
        if (Math.abs(b.vy) < 30 && Math.abs(b.vx) < 30) b.still += DT;
        if (b.still > 0.25) b.cup = { index: Math.min(L.cups - 1, Math.max(0, Math.floor(b.x / L.pitch))), at: sim.t };
      }
    }

    return sim;
  }

  /** Drop one ball and return the cup index it lands in (or -1 if it has not settled after 30 seconds). */
  function run(rows, seed, x) {
    const sim = create({ rows, seed }), b = sim.drop(x);
    while (!b.cup && sim.t < 30) sim.step();
    return b.cup ? b.cup.index : -1;
  }

  const api = { create, layout, run, rng, DT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlinkoPhysics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
