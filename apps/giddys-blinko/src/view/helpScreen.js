/**
 * The ? help guide: four short swipeable pages (How to play, Watch out, Streaks, Points), opened from the question-mark button on the home screen.
 * Every number comes from CONFIG (balls to win, lives, streak steps, points), so the guide never drifts from the rules.
 * Swipe or tap the arrows to turn the page; BACK (from OverlayScreen) returns to the home screen. With Motion effects off the pages simply appear.
 */
(function (GB) {
  'use strict';

  const GOLD = '#ffe36a', CYAN = '#7df9ff', RED = '#ff8a8a', GREEN = '#7dffa0', SOFT = '#e9e2ff';
  const SWIPE_PX = 40, ROW_H = 98, TOP = 118;

  class HelpScreen extends GB.OverlayScreen {
    constructor(scene, opts) { super(scene, opts); this.page = 0; }

    motion() { return GB.Motion.enabled(this.scene.settings || {}); }

    /** The pages for a character's world (what the dropping item is called, and its pictures). */
    pages(theme) {
      const cfg = GB.CONFIG, key = slot => GB.texKey(theme, slot), ball = theme.ballName || 'ball', balls = ball + 's';
      const who = (theme.character && theme.character.name) || 'your hero', tiers = cfg.streak.tiers, sc = cfg.scoring;
      const gold = cfg.coin.kinds.find(k => k.rare), silver = cfg.coin.kinds.find(k => !k.rare);
      const topCard = Math.max(...cfg.card.kinds.map(k => k.points));
      return [
        { title: 'HOW TO PLAY', rows: [
          { icon: key('ball'), lead: 'Tap the sky!', color: GOLD, body: `Drop a ${ball} from the top of the screen. ${who} slides along the ground to catch it.` },
          { icon: key('bar'), lead: 'Bounce it down', color: CYAN, body: `Spinning bars and shelves send your ${balls} flying. Aim for ${who}!` },
          { icon: key('ball'), lead: `Catch ${cfg.rules.ballsToWin} to WIN`, color: GREEN, body: `Be quick: a faster win earns a time bonus.` },
          { icon: key('spike'), lead: `Lose ${cfg.rules.maxLost} and it's over`, color: RED, body: `Every popped ${ball} costs a life.` },
        ] },
        { title: 'WATCH OUT', rows: [
          { icon: key('spike'), lead: `Spikes pop ${balls}`, color: RED, body: `Spikes and the Armoured Bahbreh burst a ${ball} in a red flash: a life gone!` },
          { icon: key('sheep'), lead: 'Sheep make it harder', color: GOLD, body: `Touch a Bahbreh and you need more ${balls} to win with fewer lives. Tap one to hear it baa!` },
          { icon: key('chest'), lead: 'Hit the crates!', color: GREEN, body: `Crates burst with ${balls}, coins and cards. Good ones give an extra life and fewer to win. Some hide a sheep!` },
        ] },
        { title: 'STREAKS!', streak: true, tiers, rows: [
          { icon: key('ball'), lead: 'Catch fast!', color: GOLD, body: `Catch ${balls} less than ${cfg.streak.gapSeconds} second apart to build a streak.` },
          { icon: key('ball'), lead: 'Balls on fire', color: CYAN, body: `Keep it going: every ${ball} burns brighter and pays more. Your best streak shows at the end.` },
        ] },
        { title: 'POINTS', rows: [
          { icon: key('ball'), lead: `Each ${ball}: ${sc.ballPoints}`, color: SOFT, body: `Streak ${balls} pay ${tiers[0].x}x up to ${tiers[tiers.length - 1].x}x.` },
          { icon: key(silver.slot), lead: `${silver.name}: ${silver.points}`, color: '#e3ebf5', body: 'Rolls out of crates.' },
          { icon: key(gold.slot), lead: `${gold.name}: ${gold.points}`, color: GOLD, body: 'Rare! The big prize.' },
          { icon: key('cardBahbreh'), lead: `Cards: up to ${topCard}`, color: '#ff9ae6', body: 'Collect them all in CARDS.' },
        ], foot: 'Beat your best time and best score!' },
      ];
    }

    build(theme) {
      const { width } = GB.CONFIG;
      this.data = this.pages(theme);
      this.page = 0;
      this.titleText = this.text(width / 2, 62, '', { fontSize: '34px', fontStyle: 'bold', color: GOLD, stroke: '#3a1d00', strokeThickness: 6 });
      this.pageLayer = this.scene.add.container(0, 0);
      this.dotsText = this.text(width / 2, 566, '', { fontSize: '20px' });
      const arrow = (x, glyph, dir) => this.text(x, 564, glyph, { fontSize: '40px', color: GOLD, stroke: '#000000', strokeThickness: 4 }).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.turn(dir));
      this.left = arrow(width / 2 - 78, '\u2039', -1);
      this.right = arrow(width / 2 + 78, '\u203a', 1);
      this.show(0, 0);
      return [this.titleText, this.pageLayer, this.dotsText, this.left, this.right];
    }

    /** Next (dir 1) or previous (dir -1) page, wrapping round. */
    turn(dir) {
      const n = this.data.length;
      if (this.scene.sfx && this.scene.sfx.swipe) this.scene.sfx.swipe();
      this.show((this.page + dir + n) % n, dir);
    }

    swipeStart(x) { this.startX = x; }

    swipeEnd(x) {
      if (this.startX === undefined) return;
      const dx = x - this.startX;
      this.startX = undefined;
      if (Math.abs(dx) >= SWIPE_PX) this.turn(dx < 0 ? 1 : -1);   // swipe left = next
    }

    show(index, dir) {
      const scene = this.scene, page = this.data[index], { width } = GB.CONFIG, anim = this.motion();
      this.page = index;
      this.titleText.setText(page.title);
      this.dotsText.setText(this.data.map((_, i) => (i === index ? '\u25cf' : '\u25cb')).join('  '));
      scene.tweens.killTweensOf(this.titleText);
      if (anim) { this.titleText.setScale(0.6); scene.tweens.add({ targets: this.titleText, scale: 1, duration: 320, ease: 'Back.easeOut' }); }
      this.pageLayer.removeAll(true);
      const pieces = [];   // each thing that glides in, in order
      let y = TOP;
      page.rows.forEach((row, i) => {
        const r = scene.add.container(0, y + (page.streak && i > 0 ? 182 : 0));
        const icon = scene.add.image(54, ROW_H / 2 - 8, row.icon).setDisplaySize(42, 42);
        const lead = GB.ui.text(scene, 88, 6, row.lead, { fontFamily: 'sans-serif', fontSize: '19px', fontStyle: 'bold', color: row.color, stroke: '#000000', strokeThickness: 3 });
        const body = GB.ui.text(scene, 88, 32, row.body, { fontFamily: 'sans-serif', fontSize: '14px', color: SOFT, wordWrap: { width: width - 88 - 26 }, lineSpacing: 3, stroke: '#000000', strokeThickness: 2 });
        r.add([icon, lead, body]);
        this.pageLayer.add(r);
        pieces.push(r);
        if (anim) scene.tweens.add({ targets: icon, y: icon.y - 4, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });   // a gentle bob
        y += page.streak ? 0 : ROW_H + (body.height > 40 ? body.height - 40 : 0);
      });
      if (page.streak) pieces.push(...this.streakLadder(page.tiers, anim));
      if (page.foot) {
        const foot = this.text(width / 2, 520, page.foot, { fontSize: '17px', fontStyle: 'bold', color: GOLD, stroke: '#000000', strokeThickness: 3 });
        this.pageLayer.add(foot); pieces.push(foot);
      }
      if (anim) pieces.forEach((p, i) => {   // glide in one after another, from the side the page is turning
        const x = p.x; p.setAlpha(0).setX(x + (dir || 1) * 40);
        scene.tweens.add({ targets: p, alpha: 1, x, duration: 260, delay: 60 + i * 80, ease: 'Quad.easeOut' });
      });
    }

    /** The streak steps (2x from 8 in a row ...) as hot little tiles that grow, glowing in the fire colours. */
    streakLadder(tiers, anim) {
      const scene = this.scene, { width } = GB.CONFIG, fire = GB.CONFIG.streak.fire.colors;
      const w = 74, gap = 8, x0 = (width - (tiers.length * w + (tiers.length - 1) * gap)) / 2, y = TOP + 82, out = [];
      GB.Effects.ensureGlow(scene);
      tiers.forEach((t, i) => {
        const cx = x0 + i * (w + gap) + w / 2, color = fire[Math.min(i, fire.length - 1)];
        const tile = scene.add.container(cx, y + 40);
        const glow = scene.add.image(0, 0, 'fx/glow').setBlendMode('ADD').setTint(color).setDisplaySize(w * 1.9, 120).setAlpha(0.5);
        const box = scene.add.graphics().fillStyle(0x1a0f33, 0.92).fillRoundedRect(-w / 2, -40, w, 80, 14).lineStyle(3, color, 1).strokeRoundedRect(-w / 2, -40, w, 80, 14);
        const mult = GB.ui.text(scene, 0, -8, `${t.x}x`, { fontFamily: 'sans-serif', fontSize: (26 + i * 4) + 'px', fontStyle: 'bold', color: CYAN, stroke: '#00364d', strokeThickness: 4 }).setOrigin(0.5);
        const from = GB.ui.text(scene, 0, 24, `${t.from} in a row`, { fontFamily: 'sans-serif', fontSize: '12px', color: GOLD, stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5);
        tile.add([glow, box, mult, from]);
        this.pageLayer.add(tile);
        out.push(tile);
        if (anim) scene.tweens.add({ targets: glow, alpha: 0.22, duration: 520 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });   // flickering flames
      });
      return out;
    }
  }

  GB.HelpScreen = HelpScreen;
})(globalThis.GB = globalThis.GB || {});
