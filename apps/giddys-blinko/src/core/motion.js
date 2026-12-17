/**
 * MOTION SWITCH: the one place that decides whether anything may move (same idea as Trip Sheet's motion switch).
 * "Motion effects" off in Settings, or the phone's own reduce-motion setting, makes every tween finish at once and
 * skips the zoom, confetti and splash animation. A new effect does not need its own check: it uses scene tweens.
 */
(function (GB) {
  'use strict';

  const FAST = 200;   // tween time scale when motion is off: a 450 ms fade takes ~2 ms

  GB.Motion = {
    phoneReducesMotion() {
      try { return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
    },
    enabled(settings) { return !(settings && settings.motionEffects === false) && !GB.Motion.phoneReducesMotion(); },
    /** The same check for a scene (reads the scene's settings): the one-liner views use before starting an optional animation. */
    on(scene) { return GB.Motion.enabled((scene && scene.settings) || {}); },
    /** Apply the current choice to a scene. Call again when the setting changes. */
    apply(scene, settings) {
      if (scene && scene.tweens) scene.tweens.timeScale = GB.Motion.enabled(settings) ? 1 : FAST;
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
