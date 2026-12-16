/**
 * Main menu with character select. The portrait can be swiped (or the arrows tapped)
 * to move between characters; each character is a theme, so the whole scene behind
 * the menu changes colour with it. The scene forwards pointer events to swipeStart/swipeEnd.
 */
(function (GB) {
  'use strict';

  const SWIPE_PX = 40;

  class MenuOverlay {
    /** themes = list of theme objects, index = first one shown, onStart(), onChange(theme). */
    constructor(scene, { themes, index, onStart, onChange, onCards, profile, onProfile, onLeaderboard, onSettings }) {
      const { width, height } = GB.CONFIG;
      this.scene = scene;
      this.themes = themes;
      this.index = index;
      this.onChange = onChange;
      const style = { fontFamily: 'sans-serif', color: '#ffffff', align: 'center' };
      const text = (x, y, msg, extra) => GB.ui.text(scene, x, y, msg, { ...style, ...extra }).setOrigin(0.5);
      const theme = themes[index];
      const multi = themes.length > 1;

      this.dim = scene.add.rectangle(width / 2, height / 2, width, height, theme.colors.menuDim, 0.66);
      this.title = text(width / 2, 78, theme.title, { fontSize: '36px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });

      this.avatar = scene.add.image(width / 2, 215, this.avatarKey(theme)).setDisplaySize(160, 160);
      this.ring = scene.add.image(width / 2, 215, 'ui/ring').setDisplaySize(184, 184).setTint(this.accent(theme));
      this.name = text(width / 2, 364, theme.character ? theme.character.name : '', { fontSize: '32px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      this.blurb = text(width / 2, 402, theme.character ? theme.character.blurb : '', { fontSize: '15px', wordWrap: { width: 260 } });
      this.dots = text(width / 2, 328, '', { fontSize: '20px' });

      this.left = text(30, 215, '‹', { fontSize: '64px' }).setInteractive({ useHandCursor: true });
      this.right = text(width - 30, 215, '›', { fontSize: '64px' }).setInteractive({ useHandCursor: true });
      this.left.on('pointerdown', () => this.step(-1));
      this.right.on('pointerdown', () => this.step(1));

      // START and CARDS come from the shared button styles, with a gap between them.
      this.startButton = new GB.Button(scene, { x: width / 2, y: 466, label: 'START', variant: 'primary', tint: theme.colors.menuButton, onClick: onStart });
      this.cardsButtonUi = new GB.Button(scene, { x: width / 2, y: 538, label: 'CARDS', variant: 'secondary', icon: 'ui/cardicon', onClick: () => onCards && onCards() });
      this.button = this.startButton.label;
      this.cardsButton = this.cardsButtonUi.label;
      this.best = text(width / 2, 586, '', { fontSize: '16px' });
      this.hintText = text(width / 2, 616, multi ? 'Swipe to choose a character' : '', { fontSize: '13px' });

      this.topBar = new GB.MenuTopBar(scene, { profile, onProfile, onLeaderboard, onSettings });

      const parts = [this.dim, this.title, this.avatar, this.ring, this.name, this.blurb, ...this.startButton.parts, ...this.cardsButtonUi.parts, this.best, this.hintText, ...this.topBar.parts];
      if (multi) parts.push(this.dots, this.left, this.right);
      this.container = scene.add.container(0, 0, parts).setDepth(10);
      this.refreshText();
    }

    get theme() { return this.themes[this.index]; }

    avatarKey(theme) { return GB.texKey(theme, theme.images.avatar ? 'avatar' : 'hero'); }
    accent(theme) { return Number.isFinite(theme.colors.skyZone) ? theme.colors.skyZone : 0xffffff; }

    refreshText() {
      const theme = this.theme;
      this.name.setText(theme.character ? theme.character.name : '');
      this.blurb.setText(theme.character ? theme.character.blurb : '');
      this.dots.setText(this.themes.map((_, i) => (i === this.index ? '●' : '○')).join('  '));
      this.dim.setFillStyle(theme.colors.menuDim, 0.66);
      this.startButton.setTint(theme.colors.menuButton);
      this.ring.setTint(this.accent(theme));
    }

    /** Move to the next (dir 1) or previous (dir -1) character with a short slide. */
    step(dir) {
      const n = this.themes.length;
      if (n < 2) return;
      if (this.scene.sfx) this.scene.sfx.swipe();
      this.index = (this.index + dir + n) % n;
      const theme = this.theme, cx = GB.CONFIG.width / 2;

      this.refreshText();
      this.onChange(theme);

      const pair = [this.avatar, this.ring];
      this.scene.tweens.add({
        targets: pair, x: cx - dir * 110, alpha: 0, duration: 110,
        onComplete: () => {
          this.avatar.setTexture(this.avatarKey(theme)).setDisplaySize(160, 160);
          pair.forEach(o => { o.x = cx + dir * 110; });
          this.scene.tweens.add({ targets: pair, x: cx, alpha: 1, duration: 140, ease: 'Quad.easeOut' });
        },
      });
    }

    swipeStart(x) { this.startX = x; }

    swipeEnd(x) {
      if (this.startX === undefined) return;
      const dx = x - this.startX;
      this.startX = undefined;
      if (Math.abs(dx) >= SWIPE_PX) this.step(dx < 0 ? 1 : -1);   // swipe left = next
    }

    /** Shows how many different cards the player has, e.g. CARDS 2/3. */
    setCardCount(have, total) { this.cardsButtonUi.setLabel(`CARDS  ${have}/${total}`); }

    show(bestTime) {
      this.best.setText(bestTime ? `Best time: ${bestTime.toFixed(2)}s` : 'No best time yet');
      this.container.setVisible(true);
    }

    hide() { this.container.setVisible(false); }
  }

  GB.MenuOverlay = MenuOverlay;
})(globalThis.GB = globalThis.GB || {});
