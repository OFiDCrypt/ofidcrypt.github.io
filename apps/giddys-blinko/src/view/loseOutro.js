/**
 * The game-over moment: the action pauses, the camera zooms in on the character (facing forward),
 * then the game-over panel fades in over her. Purely visual; the round has already ended.
 */
(function (GB) {
  'use strict';

  const OUTRO = { pauseMs: 350, zoomMs: 800, zoom: 2.4, shade: 0.4 };

  class LoseOutro {
    constructor(scene) {
      this.scene = scene;
      this.shade = null;
      this.running = null;
      this.focus = null;   // { x, y, zoom }: where the camera ends up, for drawing over the zoomed view
    }

    /** Zoom in on the hero's spot, then call onDone(focus). The camera stays zoomed until reset() or cancel(). */
    play(heroX, onDone) {
      const { width, height } = GB.CONFIG, scene = this.scene, cam = scene.cameras.main;
      const zoom = OUTRO.zoom, halfW = width / 2 / zoom, halfH = height / 2 / zoom;
      const tx = GB.clamp(heroX, halfW, width - halfW);
      const ty = Math.min(560, height - halfH);   // keep the view inside the level
      this.cancel();
      this.focus = { x: tx, y: ty, zoom };
      this.shade = scene.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0).setDepth(8);
      const state = { t: 0 };
      this.running = scene.tweens.add({
        targets: state, t: 1, delay: OUTRO.pauseMs, duration: OUTRO.zoomMs, ease: 'Sine.easeInOut',
        onUpdate: () => {
          const t = state.t;
          cam.setZoom(scene.res * (1 + (zoom - 1) * t));
          cam.centerOn(width / 2 + (tx - width / 2) * t, height / 2 + (ty - height / 2) * t);
          this.shade.setAlpha(OUTRO.shade * t);
        },
        onComplete: () => { this.running = null; onDone(this.focus); },   // stays zoomed: the game-over overlay is drawn over it
      });
    }

    /** The reverse of play(): zoom back out (and lift the shade) over half a second, then call onDone(). */
    release(onDone) {
      if (!this.focus) { this.reset(); onDone(); return; }
      const { width, height } = GB.CONFIG, scene = this.scene, cam = scene.cameras.main, f = this.focus;
      const state = { t: 1 };
      this.running = scene.tweens.add({
        targets: state, t: 0, duration: 500, ease: 'Sine.easeInOut',
        onUpdate: () => {
          const t = state.t;
          cam.setZoom(scene.res * (1 + (f.zoom - 1) * t));
          cam.centerOn(width / 2 + (f.x - width / 2) * t, height / 2 + (f.y - height / 2) * t);
          if (this.shade) this.shade.setAlpha(OUTRO.shade * t);
        },
        onComplete: () => { this.running = null; this.reset(); onDone(); },
      });
    }

    /** Put the camera back and remove the shade (when leaving the game-over screens or a new round starts). */
    reset() {
      const { width, height } = GB.CONFIG, cam = this.scene.cameras.main;
      cam.setZoom(this.scene.res).centerOn(width / 2, height / 2);
      if (this.shade) { this.shade.destroy(); this.shade = null; }
      this.focus = null;
    }

    cancel() {
      if (this.running) { this.scene.tweens.killTweensOf(this.running.targets ? this.running.targets[0] : {}); this.running = null; }
      this.reset();
    }
  }

  GB.LoseOutro = LoseOutro;
})(globalThis.GB = globalThis.GB || {});
