/** Static scenery for one theme: background, the sky touch zone and the ground strip. */
(function (GB) {
  'use strict';

  class Backdrop {
    constructor(scene, theme) {
      const { width, height, layout } = GB.CONFIG;
      const c = theme.colors, img = theme.images;
      const add = scene.add;
      const key = slot => GB.texKey(theme, slot);
      this.objects = [];
      const keep = o => { o.setDepth(-10); this.objects.push(o); return o; };

      scene.cameras.main.setBackgroundColor(c.background);
      if (img.background) keep(add.image(width / 2, height / 2, key('background')).setDisplaySize(width, height));
      // Above the playfield (extra height on a tall screen): the picture mirrored, so it carries on from the top edge with no seam and nothing stretched.
      const extra = GB.CONFIG.view.maxExtra;
      if (img.background) keep(add.image(width / 2, -height / 2, key('background')).setDisplaySize(width, height).setFlipY(true));
      else keep(add.rectangle(width / 2, -extra / 2, width, extra, c.background));

      const groundY = height - layout.groundHeight / 2;
      if (img.ground) keep(add.image(width / 2, groundY, key('ground')).setDisplaySize(width, layout.groundHeight));
      else keep(add.rectangle(width / 2, groundY, width, layout.groundHeight, c.ground));

      // Optional set piece along the bottom (Buster's boxing ring, Rex's mine rail), standing on the ground.
      if (img.stage) {
        const stageH = theme.stageHeight || 90;
        keep(add.image(width / 2, height - layout.groundHeight - stageH / 2 + 4, key('stage')).setDisplaySize(width, stageH)).setDepth(-9);
      }

      // The sky zone is the touch area, so it is tinted differently from the rest.
      const alpha = c.skyZoneAlpha === undefined ? 1 : c.skyZoneAlpha;
      if (img.skyZone) {
        keep(add.image(width / 2, layout.skyHeight / 2, key('skyZone')).setDisplaySize(width, layout.skyHeight));
        keep(add.rectangle(width / 2, -extra / 2, width, extra, c.skyZone, alpha));
      }
      else this.sky = keep(add.rectangle(width / 2, 0, width, 1, c.skyZone, alpha));   // the tinted tap area, from the top of any screen down to the line (see fitSky)
      this.line = keep(add.rectangle(width / 2, layout.skyHeight, width, 3, c.skyZoneLine));
      // The handle on the line: drag it to make the tap area shorter or taller (only shown while playing).
      this.scene = scene;
      this.grip = [add.rectangle(0, 0, 2 * GB.CONFIG.view.sky.grabHalfW, 10, GB.CONFIG.view.sky.gripColor, 0.5), add.rectangle(0, 0, 2 * GB.CONFIG.view.sky.grabHalfW - 20, 2, 0xffffff, 0.22)];   // a thin, quiet purple strip
      this.grip.forEach(o => { o.setDepth(4).setVisible(false); this.objects.push(o); });
      this.fitSky();
    }

    /** Put the tinted area, its line and the handle where View says the tap area ends. Call again when the screen shape or the setting changes. */
    fitSky() {
      const { width } = GB.CONFIG, top = -GB.CONFIG.view.maxExtra, y = GB.View.line();
      if (this.sky) { this.sky.setSize(width, y - top); this.sky.setPosition(width / 2, (y + top) / 2); }
      if (this.line) this.line.setY(y);
      if (this.grip) this.grip.forEach(o => o.setY(y));   // (its sideways place belongs to showGrip, which slides it in and out)
    }

    /** Show or hide the drag handle. */
    /** Show or hide the drag handle: it slides in from the right edge when a round starts and slides back out when it ends (instantly with Motion effects off). */
    showGrip(on) {
      if (!this.grip || this.gripOn === on) return;
      this.gripOn = on;
      const scene = this.scene, { grabX, grabHalfW } = GB.CONFIG.view.sky, away = GB.CONFIG.width + grabHalfW + 4;
      if (!scene || !scene.tweens || !scene.tweens.add || !GB.Motion.on(scene)) { this.grip.forEach(o => { o.x = grabX; o.setVisible(on); }); return; }
      this.grip.forEach(o => {
        scene.tweens.killTweensOf(o);
        if (on) { if (!o.visible) o.x = away; o.setVisible(true); scene.tweens.add({ targets: o, x: grabX, duration: 380, ease: 'Cubic.easeOut' }); }
        else scene.tweens.add({ targets: o, x: away, duration: 260, ease: 'Cubic.easeIn', onComplete: () => { if (!this.gripOn) o.setVisible(false); } });
      });
    }

    destroy() { this.objects.forEach(o => o.destroy()); this.objects = []; }
  }

  GB.Backdrop = Backdrop;
})(globalThis.GBlinko = globalThis.GBlinko || {});
