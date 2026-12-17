/** The floor. Balls bounce a little, then come to rest and wait for the hero. */
(function (GB) {
  'use strict';

  class Ground {
    constructor() {
      const { height, layout } = GB.CONFIG;
      this.top = height - layout.groundHeight;
    }

    collide(ball) {
      const bounce = GB.CONFIG.ball.groundBounce;
      const restY = this.top - ball.radius;
      if (ball.y <= restY) return;

      ball.y = restY;
      if (ball.vy > bounce.minSpeed) {
        ball.addSpin(ball.vx, bounce.spinBlend);
        ball.vy *= -bounce.damping;
        ball.vx *= bounce.friction;
      } else {
        ball.vy = 0;
        ball.resting = true;
      }
    }
  }

  GB.Ground = Ground;
})(globalThis.GBlinko = globalThis.GBlinko || {});
