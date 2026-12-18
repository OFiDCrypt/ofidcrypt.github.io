/**
 * NEW CARD! STRIP: the first time a card is caught, the words NEW CARD! are spelled out on letter tiles that sit in a slim foam strip (the same
 * navy foam and cut-outs as the card tray). The strip turns in edge-on, then the tiles turn over one after another from left to right; the
 * space between the two words stays an empty cut-out. Later the tiles turn back, then the strip turns out again.
 *   new GB.NewCardStrip(scene, x, y, { depth, motion })   a strip centred on x, y
 *   .play(done)    turn it in and spell the words; `done` runs when the last tile has landed
 *   .leave(done)   turn the tiles back, turn the strip out and remove it; `done` runs after that
 *   .root          the container (so the showcase can keep track of it and tidy it away)
 */
(function (GB) {
  'use strict';

  const WORD = 'NEW CARD!';
  const SLOT_W = 28, SLOT_H = 38, GAP = 3, PAD = 5;
  const STAGGER = 60, FLIP_MS = 170, STRIP_MS = 190, BACK_STAGGER = 24, BACK_MS = 110;

  class NewCardStrip {
    constructor(scene, x, y, { depth = 31, motion = true } = {}) {
      this.scene = scene; this.motion = motion; this.gone = false;
      const G = GB.CardTray.geom(WORD.length, SLOT_W, SLOT_H, GAP, PAD);
      this.G = G;
      this.root = scene.add.container(x, y).setDepth(depth);
      this.root.add(scene.add.image(0, 0, GB.CardTray.ensure(scene, G)).setScale(1 / GB.CardTray.SCALE));
      this.tiles = [];
      const left = -G.w / 2 + PAD;
      for (let i = 0; i < WORD.length; i++) {
        const letter = WORD[i];
        if (letter === ' ') continue;
        const cx = left + SLOT_W / 2 + i * (SLOT_W + GAP);
        const tile = scene.add.container(cx, 0);
        const g = scene.add.graphics();
        g.fillStyle(0x16203a, 1).fillRoundedRect(-SLOT_W / 2 + 1, -SLOT_H / 2 + 1, SLOT_W - 2, SLOT_H - 2, 4);
        g.lineStyle(1.6, 0xf5c542, 1).strokeRoundedRect(-SLOT_W / 2 + 1, -SLOT_H / 2 + 1, SLOT_W - 2, SLOT_H - 2, 4);
        g.lineStyle(1, 0xffffff, 0.22).strokeRoundedRect(-SLOT_W / 2 + 3, -SLOT_H / 2 + 3, SLOT_W - 6, SLOT_H - 6, 3);
        const t = GB.ui.text(scene, 0, 1, letter, { fontSize: '25px', fontStyle: 'bold', color: '#ffe36a', stroke: '#7a1d00', strokeThickness: 4 }).setOrigin(0.5);
        tile.add([g, t]);
        this.root.add(tile);
        this.tiles.push(tile);
      }
      if (motion) { this.root.setScale(0, 1); this.tiles.forEach(t => t.setScale(0, 1)); }
    }

    alive() { return !this.gone && this.root && this.root.scene; }

    play(done) {
      const s = this.scene;
      if (!this.motion) { if (done) done(); return; }
      s.tweens.add({ targets: this.root, scaleX: 1, duration: STRIP_MS, ease: 'Sine.easeOut', onComplete: () => {
        if (!this.alive()) return;
        let left = this.tiles.length;
        this.tiles.forEach((tile, i) => s.tweens.add({ targets: tile, scaleX: 1, delay: i * STAGGER, duration: FLIP_MS, ease: 'Back.easeOut',
          onStart: () => { if (s.sfx && s.sfx.flip && i % 3 === 0) s.sfx.flip(); },
          onComplete: () => { if (--left === 0 && done) done(); } }));
      } });
    }

    leave(done) {
      if (!this.alive()) { if (done) done(); return; }
      const s = this.scene, finish = () => { this.destroy(); if (done) done(); };
      if (!this.motion) { finish(); return; }
      let left = this.tiles.length;
      this.tiles.forEach((tile, i) => s.tweens.add({ targets: tile, scaleX: 0, delay: i * BACK_STAGGER, duration: BACK_MS, ease: 'Sine.easeIn',
        onComplete: () => {
          if (--left > 0 || !this.alive()) return;
          s.tweens.add({ targets: this.root, scaleX: 0, duration: STRIP_MS * 0.8, ease: 'Sine.easeIn', onComplete: finish });
        } }));
    }

    destroy() {
      if (this.gone) return;
      this.gone = true;
      const s = this.scene;
      if (s && s.tweens && s.tweens.killTweensOf) { s.tweens.killTweensOf(this.root); this.tiles.forEach(t => s.tweens.killTweensOf(t)); }
      if (this.root && this.root.scene) this.root.destroy();
    }
  }

  NewCardStrip.WORD = WORD;
  GB.NewCardStrip = NewCardStrip;
})(globalThis.GBlinko = globalThis.GBlinko || {});
