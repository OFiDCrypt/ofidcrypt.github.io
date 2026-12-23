/** The soft shadow on the ground under a character. One shared picture (assets/shared/shadow.webp) serves every theme. */
(function (GB) {
  'use strict';

  class HeroShadow {
    constructor(scene, theme, x) {
      const { height, layout, art } = GB.CONFIG, s = art.shadow;
      this.sprite = scene.add.image(x, height - layout.groundHeight + s.groundOffset, GB.texKey(theme, 'shadow'))
        .setDisplaySize(s.width, s.height).setAlpha(s.alpha);
    }

    follow(x) { this.sprite.x = x; }
    destroy() { this.sprite.destroy(); }
  }

  GB.HeroShadow = HeroShadow;
})(globalThis.GBlinko = globalThis.GBlinko || {});
