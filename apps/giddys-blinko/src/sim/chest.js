/**
 * A treasure chest on a platform. A ball touching it starts the opening; after a
 * short delay the world applies its reward (see rewards.js).
 */
(function (GB) {
  'use strict';

  class Chest {
    /** `def` is the spot it sits on. `home` is the level's own spot for this chest (it differs when the chest is on a spare spot), so it returns there next time. */
    constructor(id, platform, def, home = def) {
      const cfg = GB.CONFIG.chest;
      this.id = id;
      this.def = def;
      this.home = home;
      this.platform = platform;
      this.x = platform.x + def.offsetX;
      this.y = platform.top - cfg.height / 2;
      this.state = 'closed';   // closed -> opening -> revealed
      this.timer = 0;
      this.outcome = null;
      this.view = null;
    }

    touches(ball) {
      const cfg = GB.CONFIG.chest;
      return this.state === 'closed' && Math.abs(ball.x - this.x) < cfg.triggerX && Math.abs(ball.y - this.y) < cfg.triggerY;
    }

    open(outcome) {
      this.state = 'opening';
      this.timer = GB.CONFIG.chest.revealDelay;
      this.outcome = outcome;
    }

    /** Returns true on the step the chest bursts open. */
    update(dt) {
      if (this.state !== 'opening') return false;
      this.timer -= dt;
      if (this.timer > 0) return false;
      this.state = 'revealed';
      return true;
    }
  }

  GB.Chest = Chest;
})(globalThis.GBlinko = globalThis.GBlinko || {});
