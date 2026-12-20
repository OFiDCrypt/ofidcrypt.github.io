/**
 * The unlock moment, shared by every collectable (a card back or menu look in the theme store, a character on the home screen or in the
 * profile drawer, and later cards and other apps' collectables). One call plays the same three beats wherever the item is:
 *   1. the padlock pops: it swells, rises a little and fades away;
 *   2. the item comes toward the player: it grows and lifts, the way a theme tile does when it is chosen;
 *   3. it slams back into place with a shake, a thud and a ring of sparks that stop at its own edge (the theme store's pop).
 * View only, so plain Math is fine. With Motion effects off the padlock simply goes and the item stays still.
 *
 * GB.UnlockFx.play(scene, {
 *   items: [obj, ...],   // what comes forward (a container, or the picture and ring of a portrait); each keeps its own place and size
 *   lock:  [obj, ...],   // the padlock pieces; hidden at the end (and destroyed when destroyLock is true)
 *   spark: { parent, x, y, w, h, depth },   // where the sparks fly: inside `parent` (a container) around x, y, stopping inside a w by h box (no parent: on the scene at `depth`)
 *   onDone,              // called once the slam has settled (or at once with Motion effects off)
 * })
 * GB.UnlockFx.burst(scene, parent, x, y, w, h, depth): the flash and sparks alone (the theme store's pop when a tile is chosen).
 */
(function (GB) {
  'use strict';

  const POP_MS = 260;      // the padlock swells and fades
  const RISE_MS = 220;     // the item comes toward the player...
  const HOLD_MS = 110;     // ...waits a moment at the top...
  const SLAM_MS = 130;     // ...and slams back down
  const RISE_SCALE = 1.32, RISE_PX = 14, LOCK_SCALE = 1.7, LOCK_RISE_PX = 18;
  const SHAKE = [0, -7, 6, -4, 3, 0], SHAKE_MS = 380;   // the same side-to-side steps as a locked tap, now as a landing
  const BURST_MS = 480, BURST_SPARKS = 14, SPARK_COLOURS = [0xffd34d, 0xffffff];   // gold and white, so the sparks stand out on any theme

  const motionOn = scene => !GB.Motion || !scene.settings || GB.Motion.enabled(scene.settings);
  const scaleOf = o => ({ sx: typeof o.scaleX === 'number' ? o.scaleX : 1, sy: typeof o.scaleY === 'number' ? o.scaleY : 1 });

  /** The flash and the ring of sparks, added to `parent` (a container) around x, y and kept inside a w by h box. Skipped with Motion effects off. */
  function burst(scene, parent, x, y, w, h, depth) {
    if (!motionOn(scene) || !scene.tweens) return;
    const add = o => { if (parent && parent.add) parent.add(o); else if (typeof depth === 'number' && o.setDepth) o.setDepth(depth); return o; };
    const hw = w / 2 - 5, hh = h / 2 - 5;
    const flash = add(scene.add.rectangle(x, y, w - 2, h - 2, 0xffffff, 0.45));
    scene.tweens.add({ targets: flash, alpha: 0, duration: 260, ease: 'Quad.easeOut', onComplete: () => flash.destroy() });
    for (let i = 0; i < BURST_SPARKS; i++) {
      const a = (i / BURST_SPARKS) * Math.PI * 2 + (i % 2 ? 0.12 : 0), cx = Math.cos(a), sy = Math.sin(a);
      const reach = Math.min(hw / Math.max(Math.abs(cx), 1e-6), hh / Math.max(Math.abs(sy), 1e-6)) * (i % 2 ? 0.7 : 1);   // the straight-line distance to the box's edge, so a spark ends inside it
      const dot = add(scene.add.circle(x, y, i % 2 ? 3 : 4.5, SPARK_COLOURS[i % 3 === 0 ? 0 : 1]));
      scene.tweens.add({ targets: dot, x: x + cx * reach, y: y + sy * reach, scale: 0.4, duration: BURST_MS, ease: 'Cubic.easeOut', onComplete: () => dot.destroy() });
      scene.tweens.add({ targets: dot, alpha: 0, delay: BURST_MS * 0.45, duration: BURST_MS * 0.55 });   // bright until near the edge, then gone
    }
  }

  /** Side to side, as a landing. Puts every target back where it started. */
  function shake(scene, targets, base) {
    const put = off => targets.forEach((t, n) => { t.x = base[n] + off; });
    if (!scene.tweens.addCounter) { put(0); return; }
    scene.tweens.addCounter({ from: 0, to: 1, duration: SHAKE_MS, onUpdate: tw => {
      const i = tw.getValue() * (SHAKE.length - 1), a = Math.min(SHAKE.length - 2, Math.floor(i));
      put(SHAKE[a] + (SHAKE[a + 1] - SHAKE[a]) * (i - a));
    }, onComplete: () => put(0) });
  }

  function play(scene, { items = [], lock = [], spark = null, destroyLock = false, onDone } = {}) {
    items = items.filter(Boolean); lock = lock.filter(Boolean);
    let finished = false;
    const done = () => { if (finished) return; finished = true; if (typeof onDone === 'function') onDone(); };
    const lockGone = () => lock.forEach(o => { if (destroyLock && o.destroy) o.destroy(); else if (o.setVisible) o.setVisible(false); });
    if (!scene || !scene.tweens || !motionOn(scene)) { lockGone(); done(); return; }
    if (scene.sfx && scene.sfx.affirm) scene.sfx.affirm();

    // 1. The padlock pops.
    lock.forEach(o => {
      const { sx, sy } = scaleOf(o), y = o.y, a = typeof o.alpha === 'number' ? o.alpha : 1;
      scene.tweens.killTweensOf(o);
      scene.tweens.add({ targets: o, scaleX: sx * LOCK_SCALE, scaleY: sy * LOCK_SCALE, y: y - LOCK_RISE_PX, alpha: 0, duration: POP_MS, ease: 'Back.easeIn',
        onComplete: () => { lockGone(); if (!destroyLock && o.setScale) { o.setScale(sx, sy); o.y = y; o.alpha = a; } } });
    });

    // 2 and 3. The item comes forward, then slams back with a shake, a thud and the sparks.
    const home = items.map(o => ({ o, x: o.x, y: o.y, ...scaleOf(o) }));
    const land = () => {
      home.forEach(h => { h.o.y = h.y; if (h.o.setScale) h.o.setScale(h.sx, h.sy); });
      if (scene.sfx && scene.sfx.slam) scene.sfx.slam(false, 1.6);
      if (spark) burst(scene, spark.parent, spark.x, spark.y, spark.w, spark.h, spark.depth);
      shake(scene, home.map(h => h.o), home.map(h => h.x));
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(SHAKE_MS, done); else done();
    };
    if (!home.length) { land(); return; }
    let landed = 0;
    home.forEach(h => {
      scene.tweens.killTweensOf(h.o);
      const parent = h.o.parentContainer;
      if (parent && parent.bringToTop) parent.bringToTop(h.o);
      scene.tweens.add({ targets: h.o, scaleX: h.sx * RISE_SCALE, scaleY: h.sy * RISE_SCALE, y: h.y - RISE_PX, duration: RISE_MS, delay: POP_MS * 0.6, ease: 'Quad.easeOut',
        onComplete: () => scene.tweens.add({ targets: h.o, scaleX: h.sx, scaleY: h.sy, y: h.y, duration: SLAM_MS, delay: HOLD_MS, ease: 'Quad.easeIn',
          onComplete: () => { if (++landed === home.length) land(); } }) });
    });
  }

  GB.UnlockFx = { play, burst, SPEC: { POP_MS, RISE_MS, HOLD_MS, SLAM_MS, SHAKE_MS, BURST_MS } };
})(globalThis.GBlinko = globalThis.GBlinko || {});
