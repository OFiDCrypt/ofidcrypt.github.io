/**
 * Turns variable frame times into fixed simulation steps, so a 60 Hz and a
 * 120 Hz phone run the same physics. A long frame (tab switch, lag) is capped.
 */
(function (GB) {
  'use strict';

  class FixedStepper {
    constructor(step = GB.CONFIG.step, maxFrame = GB.CONFIG.maxFrameTime) {
      this.step = step;
      this.maxFrame = maxFrame;
      this.accumulator = 0;
    }

    /** Calls onStep(step) once per whole step owed. onStep may return false to stop early. Returns steps run. */
    advance(frameSeconds, onStep) {
      this.accumulator += Math.min(Math.max(frameSeconds, 0), this.maxFrame);
      let steps = 0;
      while (this.accumulator >= this.step) {
        this.accumulator -= this.step;
        steps++;
        if (onStep(this.step) === false) { this.accumulator = 0; break; }
      }
      return steps;
    }

    /** How far (0..1) the leftover time is into the next step, for drawing between steps. */
    alpha() { return this.accumulator / this.step; }

    reset() { this.accumulator = 0; }
  }

  GB.FixedStepper = FixedStepper;
})(globalThis.GBlinko = globalThis.GBlinko || {});
