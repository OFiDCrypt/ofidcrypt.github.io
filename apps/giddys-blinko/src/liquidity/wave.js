/**
 * LIQUIDITY WAVE: a grid's items come in one after another, quickly, like a wave (Tokin, Dec 30: "animate the cards in quickly like a wave,
 * left to right top row then bottom row like from elevated placed down"), and leave the same way. App-agnostic: it only works out who moves
 * when; the app moves its own things (LiquidityWave.phaser does it for Phaser objects).
 *
 *   LiquidityWave.TIMING                       { stagger, ms, lift, grow, outStagger, outMs }  ms and px
 *   LiquidityWave.plan(count, cols, dir)       -> [{ index, delay, ms }] in reading order: the top row left to right, then the next row
 *   LiquidityWave.total(count, dir)            -> ms until the last item has finished
 *   LiquidityWave.phaser(scene, groups, { dir: 'in' | 'out', cols, done })   groups[i] = the objects of item i (moved together)
 *        in:  each group starts raised by `lift`, a touch larger and clear, and settles down into place
 *        out: the mirror: each group rises by `lift`, grows a touch and clears, in the same order and rhythm
 *
 * Off (motion effects off, the phone's reduce-motion, an app's light mode): don't call it, and everything simply stands in place.
 */
(function (root) {
  'use strict';

  const TIMING = Object.freeze({ stagger: 40, ms: 220, lift: 16, grow: 0.06, outStagger: 25, outMs: 150 });

  function plan(count, cols, dir = 'in') {
    const T = TIMING, step = dir === 'out' ? T.outStagger : T.stagger, ms = dir === 'out' ? T.outMs : T.ms;
    // reading order is the items' own order when they are laid out row by row (cols per row): top row left to right, then the next
    return Array.from({ length: Math.max(0, count | 0) }, (_, index) => ({ index, delay: index * step, ms, row: cols ? Math.floor(index / cols) : 0 }));
  }
  const total = (count, dir = 'in') => {
    const p = plan(count, 1, dir);
    return p.length ? p[p.length - 1].delay + p[p.length - 1].ms : 0;
  };

  /** Run the wave on Phaser objects. Each object's own place, scale and alpha are kept as they are now and returned to (in) or left from (out). */
  function phaser(scene, groups, { dir = 'in', cols = 0, done = null } = {}) {
    const T = TIMING, list = plan(groups.length, cols, dir);
    if (!scene || !scene.tweens || !groups.length) { if (done) done(); return; }
    let left = 0;
    const finish = () => { if (--left <= 0 && done) { const d = done; done = null; d(); } };
    list.forEach(({ index, delay, ms }) => {
      (groups[index] || []).filter(o => o && o.scene).forEach(o => {
        const y = o.y, a = o.alpha, sx = o.scaleX, sy = o.scaleY;
        left++;
        if (dir === 'in') {
          o.setY(y - T.lift).setAlpha(0).setScale(sx * (1 + T.grow), sy * (1 + T.grow));
          scene.tweens.add({ targets: o, y, alpha: a, scaleX: sx, scaleY: sy, delay, duration: ms, ease: 'Cubic.easeOut', onComplete: finish });
        } else {
          scene.tweens.add({ targets: o, y: y - T.lift, alpha: 0, scaleX: sx * (1 + T.grow), scaleY: sy * (1 + T.grow), delay, duration: ms, ease: 'Cubic.easeIn', onComplete: finish });
        }
      });
    });
    if (!left && done) done();
  }

  root.LiquidityWave = { TIMING, plan, total, phaser };
})(typeof globalThis !== 'undefined' ? globalThis : this);
