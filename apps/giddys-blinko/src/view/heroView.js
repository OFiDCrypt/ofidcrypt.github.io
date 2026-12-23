/**
 * The character on screen: its sprite (still picture or animated), the turntable under Rex,
 * the ground shadow, which pose to show, and where collected things fly to.
 * It only reads the world; it never changes game state.
 */
(function (GB) {
  'use strict';

  class HeroView {
    constructor(scene, hero, theme) {
      const cfg = GB.CONFIG, art = cfg.art;
      this.scene = scene;
      this.hero = hero;               // the simulation's Hero (position, direction)
      this.theme = theme;
      this.anim = theme.animations ? theme.animations.hero : null;
      this.animator = null;           // HeroAnimator, when the theme has animations
      this.key = slot => GB.texKey(theme, slot);

      this.base = theme.images.heroBase
        ? scene.add.image(hero.x, hero.y + 18, this.key('heroBase')).setDisplaySize(art.baseSize, art.baseSize)
        : null;
      this.shadow = this.base ? null : new GB.HeroShadow(scene, theme, hero.x);

      if (this.anim) {
        const k = GB.heroAnimKey(theme);
        this.sprite = scene.add.sprite(hero.x, hero.y, k).setScale(this.anim.displaySize / this.anim.frameWidth);
        this.animator = new GB.HeroAnimator(scene, this.sprite, hero, theme);
      } else {
        this.sprite = scene.add.image(hero.x, hero.y, this.key('hero'));
        if (theme.images.hero) {
          // Keep the picture's proportions: the largest side becomes heroSize.
          this.sprite.setScale(art.heroSize / Math.max(this.sprite.width || 1, this.sprite.height || 1));
        }
      }
      this.lift = this.base ? 12 : 0;
      this.lastX = hero.x;
    }

    /** The pieces on screen (for a fade): the sprite, the base or shadow. */
    parts() { return [this.sprite, this.base, this.shadow && this.shadow.sprite].filter(Boolean); }

    /** Where collected things fly to: her raised hand while reaching, otherwise her body. Returns {x, y}. */
    catchPoint() { return this.animator ? this.animator.catchPoint() : this.sprite; }

    /** Call once per frame with the blended x position. */
    update(x, world) {
      this.sprite.x = x;
      this.sprite.y = this.hero.y - this.lift + (this.anim ? this.anim.yOffset || 0 : 0);
      if (this.shadow) this.shadow.follow(x);
      if (this.base) {
        this.base.x = x;
        this.base.rotation += (x - this.lastX) / (GB.CONFIG.art.baseSize / 2);   // the turntable rolls as it travels
      }
      this.lastX = x;
      if (this.animator) this.animator.update(world);
    }

    destroy() {
      [this.sprite, this.base].forEach(o => o && o.destroy());
      if (this.shadow) this.shadow.destroy();
    }
  }

  GB.HeroView = HeroView;
})(globalThis.GBlinko = globalThis.GBlinko || {});
