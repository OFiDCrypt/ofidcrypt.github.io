/**
 * PLINKO TEST: the ball's own physics, separate from the game's (src/sim/ is not touched, so replays of normal rounds stay exact).
 * Deterministic: the same seed and drop spot always give the same path and cup. Units are the game's 360 x 640 screen.
 *
 * Two ways to drop (build 113, Tokin: "make it less linear" and "tap anywhere across the top"):
 *  - guided: drop(x, cup). The prize table picks the cup first (from the round's seed), and every peg hit picks a left or right bounce
 *    leaning toward that cup, with random strength, bounciness and spin, so the path looks free but lands where the table said.
 *    The odds are then exactly the table's, wherever the player taps, and the points engine can check a prize from the seed alone.
 *  - free: drop(x). Plain random bounces (the 112 physics); used to compare with a fair board.
 *
 *   const sim = PlinkoPhysics.create({ rows: 12, seed: 42 });
 *   const ball = sim.drop(x, cup);            // x: anywhere across the top; cup: optional cup index
 *   while (!ball.cup && sim.t < 30) sim.step();   // ball.cup = { index } once it settles
 *   PlinkoPhysics.run(rows, seed, x, cup)     // the same, in one call: the cup index it lands in
 */
(function (root) {
  'use strict';

  const W = 360, BALL_R = 8, PEG_R = 3.5, BUMPER_R = 8, TOP = 172, DY = 25, CUP_TOP = 480, CUP_BOTTOM = 592, DIVIDER = 1.5;
  // Tuned (Dec 27) so 3,000 test drops land close to a fair board's odds: Rare about 0.8%, Good 2.7%, Empty 49%, Small 47% (fair: 0.6, 3.2, 49.4, 46.7).
  const G = 900, DT = 1 / 120, BOUNCE = 0.25, WALL_BOUNCE = 0.4, JITTER = 8, MAX_SPEED = 350, DRAG = 0.985;

  /** A small fast seeded random (mulberry32). */
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /** The board for this many rows: pegs (staggered rows), cup edges and the drop zone. */
  function layout(rows = 12) {
    const cups = rows + 1, pitch = W / cups, pegs = [], bumpers = [];
    for (let i = 0; i < rows; i++) {
      const xs = i % 2 === 0 ? Array.from({ length: cups - 1 }, (_, j) => pitch * (j + 1)) : Array.from({ length: cups }, (_, j) => pitch * (j + 0.5)).slice(1, -1);
      if (i % 2) bumpers.push({ x: 0, y: TOP + i * DY }, { x: W, y: TOP + i * DY });   // half-round bumpers on the walls, so no ball slides down a wall untouched (113)
      xs.forEach(x => pegs.push({ x, y: TOP + i * DY }));
    }
    const edges = Array.from({ length: cups + 1 }, (_, k) => k * pitch);
    return { W, rows, cups, pitch, pegs, bumpers, bumperR: BUMPER_R, edges, ballR: BALL_R, pegR: PEG_R, cupTop: CUP_TOP, cupBottom: CUP_BOTTOM, dropY: TOP - 30,
      lastPegY: TOP + (rows - 1) * DY, dropMin: BALL_R + 2, dropMax: W - BALL_R - 2,   // the drop zone: anywhere across the top
      dropTop: BALL_R + 4, dropBottom: TOP - PEG_R - BALL_R - 3 };   // and anywhere down the space above the pegs (build 146)
  }

  function create({ rows = 12, seed = 1 } = {}) {
    const L = layout(rows), rand = rng(seed);
    const sim = { L, t: 0, balls: [],
      // Build 146 (Tokin, Dec 30: "Can we have balls dropped from anywhere in the above space same as Blinko?"): y, when given, is where the
      // ball starts, anywhere between the top of the board and just above the pegs, as Blinko drops its ball where the sky was tapped.
      drop(x, cup, y) {
        const target = Number.isInteger(cup) && cup >= 0 && cup < L.cups ? cup : null;
        const y0 = Number.isFinite(+y) && y != null ? Math.min(L.dropBottom, Math.max(L.dropTop, +y)) : L.dropY;
        const b = { x: Math.min(L.dropMax, Math.max(L.dropMin, +x || W / 2)), y: y0, vx: (rand() - 0.5) * 20, vy: 0, cup: null, still: 0, hits: 0,
          target, tx: target == null ? null : (target + 0.5) * L.pitch, spin: (rand() - 0.5) * 2 };
        sim.balls.push(b); return b;
      },
      step() { sim.t += DT; sim.balls.forEach(b => { if (!b.cup) move(b); }); collideBalls(); },
    };

    function collideCircle(b, cx, cy, r, bounce, jitter, peg) {
      const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy), min = r + BALL_R;
      if (d >= min || d === 0) return false;
      const nx = dx / d, ny = dy / d;
      b.x = cx + nx * min; b.y = cy + ny * min;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= (1 + bounce) * vn * nx; b.vy -= (1 + bounce) * vn * ny; }
      if (jitter) {
        if (b.final && b.tx != null && Math.abs(b.x - b.tx) > L.pitch / 2 - BALL_R) { b.vy = -80 - 20 * rand(); aim(b, b.tx, CUP_TOP + BALL_R - b.y, 450); }   // off a cup's rim: hop on toward its cup
        else if (b.tx == null || b.y >= L.lastPegY + 6) b.vx += (rand() - 0.5) * JITTER;
        else if (peg && b.lastPeg !== peg && !b.final) guide(b, nx);   // once per peg: a ball resting on a peg is not re-steered every step
      }
      if (peg) b.lastPeg = peg;   // a peg is never perfectly round
      b.hits++;
      return true;
    }

    // Guided bounce: each peg springs the ball up and aims it one or more half-cups left or right, one row down, with a random strength,
    // momentum and spin that carry into the next hits. Below the last pegs it aims at the middle of its cup, so it lands where
    // the table said.
    const KD = -Math.log(DRAG) / DT;   // drag as a rate, to aim through it
    function fallTime(vy, dy) { return (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * dy))) / G; }
    function aim(b, x, dy, max = 240) {
      const t = Math.max(0.03, fallTime(b.vy, dy)), need = x - b.x;
      b.vx = Math.max(-max, Math.min(max, need * KD / (1 - Math.exp(-KD * t))));
    }
    function guide(b, nx) {
      // Build 118 (Tokin, Dec 27: "slow the drop down", "reduce the width of sideways travel without gravity"): each peg gives a small springy
      // rebound and sends the ball about half a cup to one side, now and then a little more, so it falls through the pegs instead of gliding
      // along a row. Which way leans toward the chosen cup only as much as the rows left need; only when the cup is far does a step grow.
      const rowsLeft = Math.max(1, Math.round((L.lastPegY - b.y) / DY) + 1), half = L.pitch / 2, steps = (b.tx - b.x) / half, reach = rowsLeft * 1.3;
      const keep = b.dir && rand() < 0.3 ? b.dir : 0;                                       // a little momentum
      const lean = Math.max(-1, Math.min(1, steps / Math.max(1, reach - 1)));
      const p = Math.abs(steps) >= reach - 1 ? (steps > 0 ? 1 : 0) : Math.max(0.05, Math.min(0.95, 0.5 + 0.45 * lean + b.spin * 0.06 + keep * 0.12));
      const dir = rand() < p ? 1 : -1, wild = rand();
      const size = 0.9 + 0.5 * Math.pow(rand(), 1.5) + (wild > 0.92 ? 0.4 : 0);              // about half a cup, now and then a bit more
      const step = Math.max(half * size, Math.abs(steps) >= reach - 1 ? Math.abs(b.tx - b.x) / rowsLeft : 0);
      b.vy = -(12 + 18 * rand()) - (wild < 0.06 ? 25 : 0);                                     // a small springy rebound off every peg
      aim(b, b.x + dir * step, DY, 180);
      b.dir = dir;
      b.spin = Math.max(-1, Math.min(1, b.spin * 0.6 + dir * 0.5 * rand() - nx * 0.2));
    }

    // Balls bounce off each other (build 122, Tokin Dec 28: "2 colliding balls in plinko needs to bounce off each other and recalculate the
    // appropriate path", confirmed "Yes, that": a natural bounce, then each ball's way to its own cup is planned again, with no sudden turn).
    // The bounce is a plain elastic push along the line between the two centres. Then each ball forgets its last peg, so the next peg it
    // touches steers it toward its cup again, and a ball already below the pegs is re-aimed at its cup in that same moment, so the new line
    // is part of the bounce. The cups were picked before the drop, so the odds never change; a single ball's path is exactly as before.
    const BALL_BOUNCE = 0.55;
    function collideBalls() {
      for (let pass = 0; pass < 2; pass++) {                                                  // twice, so three balls in a heap all end up apart
        for (let i = 0; i < sim.balls.length; i++) for (let j = i + 1; j < sim.balls.length; j++) {
          const a = sim.balls[i], c = sim.balls[j];
          if (a.cup && c.cup) continue;
          const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), min = 2 * BALL_R;
          if (d >= min) continue;
          // a ball that has already landed stays put: only the moving one is pushed off it (and can rest on it in the cup)
          const wa = a.cup ? 0 : c.cup ? 1 : 0.5, wc = 1 - wa;
          const nx = d ? dx / d : 1, ny = d ? dy / d : 0, gap = min - d;
          a.x -= nx * gap * wa; a.y -= ny * gap * wa; c.x += nx * gap * wc; c.y += ny * gap * wc;
          const vn = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
          if (vn < 0) { const k = -(1 + BALL_BOUNCE) * vn; a.vx -= k * wa * nx; a.vy -= k * wa * ny; c.vx += k * wc * nx; c.vy += k * wc * ny; }
          if (!a.cup) { a.onBall = true; if (pass === 0) replan(a); }
          if (!c.cup) { c.onBall = true; if (pass === 0) replan(c); }
        }
      }
    }
    function replan(b) {
      if (b.tx == null) return;
      b.lastPeg = null;                                                                       // the next peg steers it toward its cup again
      if (b.final && b.y < CUP_TOP) aim(b, b.tx, Math.max(BALL_R, CUP_TOP + BALL_R - b.y), 450);   // below the pegs: aimed at its cup in the bounce
    }

    function move(b) {
      b.lastOnBall = b.onBall; b.onBall = false;
      b.vy += G * DT; b.vx *= DRAG;
      const sp = Math.hypot(b.vx, b.vy);
      const cap = b.final ? 520 : MAX_SPEED;
      if (sp > cap) { b.vx *= cap / sp; b.vy *= cap / sp; }
      b.x += b.vx * DT; b.y += b.vy * DT;
      // pegs
      for (const p of L.pegs) if (Math.abs(p.y - b.y) < 14 && Math.abs(p.x - b.x) < 14) collideCircle(b, p.x, p.y, PEG_R, BOUNCE, true, p);
      for (const p of L.bumpers) if (Math.abs(p.y - b.y) < 18 && Math.abs(p.x - b.x) < 18) collideCircle(b, p.x, p.y, BUMPER_R, BOUNCE, true, p);
      // after the last row of pegs a guided ball heads for the middle of its cup
      if (b.tx != null && !b.final && b.y > L.lastPegY + PEG_R + BALL_R) { b.final = true; aim(b, b.tx, CUP_TOP + BALL_R - b.y, 450); }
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
      if (b.lastOnBall && b.y > CUP_TOP + BALL_R && Math.abs(b.vy) < 40 && Math.abs(b.vx) < 30) {   // resting on a ball that already landed in a cup
        b.still += DT;
        if (b.still > 0.35) b.cup = { index: Math.min(L.cups - 1, Math.max(0, Math.floor(b.x / L.pitch))), at: sim.t };
      }
      if (b.y > CUP_BOTTOM - BALL_R) {
        b.y = CUP_BOTTOM - BALL_R;
        b.vy = -Math.abs(b.vy) * 0.25; b.vx *= 0.8;
        if (Math.abs(b.vy) < 30 && Math.abs(b.vx) < 30) b.still += DT;
        if (b.still > 0.25) b.cup = { index: Math.min(L.cups - 1, Math.max(0, Math.floor(b.x / L.pitch))), at: sim.t };
      }
    }

    return sim;
  }

  /** Drop one ball and return the cup index it lands in (or -1 if it has not settled after 30 seconds). With a cup, the drop is guided. */
  function run(rows, seed, x, cup) {
    const sim = create({ rows, seed }), b = sim.drop(x, cup);
    while (!b.cup && sim.t < 30) sim.step();
    return b.cup ? b.cup.index : -1;
  }

  const api = { create, layout, run, rng, DT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PlinkoPhysics = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
