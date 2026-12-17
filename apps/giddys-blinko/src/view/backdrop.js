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
      else keep(add.rectangle(width / 2, (layout.skyHeight - extra) / 2, width, layout.skyHeight + extra, c.skyZone, alpha));   // the extra sky is tap area too
      keep(add.rectangle(width / 2, layout.skyHeight, width, 3, c.skyZoneLine));
    }

    destroy() { this.objects.forEach(o => o.destroy()); this.objects = []; }
  }

  GB.Backdrop = Backdrop;
})(globalThis.GB = globalThis.GB || {});
