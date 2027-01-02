/**
 * Main menu with character select. The portrait can be swiped to move between characters (a finger shows how, once); each character is a theme, so the whole scene behind
 * the menu changes colour with it. The scene forwards pointer events to swipeStart/swipeEnd.
 */
(function (GB) {
  'use strict';

  const SPIN_ROOM = '\u2007\u2007\u2007';   // three figure spaces: the room "0/8" takes, kept while the CARDS button's arrows spin there

  const HINT_KEY = 'giddys-blinko-swipe-hint';   // set once the player has been shown the swipe, or has swiped
  const PRICE_Y = 396;   // the locked character's price pill, just under the name (388 while the word LOCKED sat under it)
  const TAP_PX = 10;   // a touch that moves less than TAP_PX (screen pixels) is a tap; a swipe never counts as one

  class MenuOverlay {
    /** themes = list of theme objects, index = first one shown, onStart(), onChange(theme). */
    constructor(scene, { themes, index, onStart, onChange, onCards, profile, onProfile, onLeaderboard, onSettings, onHelp, onThemes, onBuilder, onSyncInfo }) {
      this.scene = scene;
      this.themes = themes;
      this.index = index;
      this.onChange = onChange;
      this.onSyncInfo = onSyncInfo;
      this.swipe = new GB.Swipe();
      const theme = themes[index];
      const style = { color: '#ffffff', align: 'center' };
      this.text = (x, y, msg, extra) => GB.ui.text(scene, x, y, msg, { ...style, ...extra }).setOrigin(0.5);   // centred, white by default

      this.dim = GB.ui.coverRect(scene, theme.colors.menuDim, 0.66);
      const logo = GB.CONFIG.art.titleLogo;
      if (logo && scene.textures.exists(logo.path)) {
        // The logo picture takes the title's place; the same spot, so it lifts and hugs the edges like the text did.
        this.title = scene.add.image(GB.CONFIG.width / 2, 78, logo.path);
        this.title.noLift = true;   // the picture stays where it sits in a browser tab: full screen does not lift it
        this.title.setScale(logo.width / this.title.width);
      } else {
        this.title = this.text(GB.CONFIG.width / 2, 78, theme.title, { fontSize: '36px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      }
      this.buildPortrait(theme);
      this.buildButtons(theme, onStart, onCards);
      this.buildBest();
      this.buildGain();
      this.topBar = new GB.MenuTopBar(scene, { profile, onProfile, onLeaderboard, onSettings, onHelp, onThemes, onBuilder, avoid: this.title });

      const parts = [
        this.dim,
        this.title,
        this.avatar,
        this.ring,
        this.lockBadge,
        this.lockIcon,
        this.name,
        this.blurb,
        this.price,
        ...this.startButton.parts,
        ...this.cardsButtonUi.parts,
        ...this.gain.parts,
        this.bestTimeLabel,
        this.bestTime,
        this.recordLabel,
        this.recordValue,
        this.bestScoreLabel,
        this.bestScore,
        this.noteText,
        ...this.noteInfo.parts,
        this.hintText,
        ...this.topBar.parts,
      ];
      if (themes.length > 1) parts.push(...this.dots.parts);
      this.container = scene.add.container(0, 0, parts).setDepth(10);
      this.refreshText();
    }

    /** The character portrait with its ring and padlock, the name and blurb, and the page dots. */
    buildPortrait(theme) {
      const scene = this.scene, { width } = GB.CONFIG;
      this.avatar = scene.add.image(width / 2, 215, this.avatarKey(theme)).setDisplaySize(160, 160);
      this.ring = scene.add.image(width / 2, 215, 'ui/ring').setDisplaySize(184, 184).setTint(this.accent(theme));
      // A locked character (theme.locked) shows dimmed with a padlock on it and, under its name, what it costs in points; START and a tap on it shake it.
      this.lockBadge = scene.add.image(width / 2, 215, 'ui/icon-bg').setDisplaySize(76, 76).setVisible(false);
      this.lockIcon = scene.add.image(width / 2, 215, 'ui/lock').setDisplaySize(50, 50).setVisible(false);
      // The portrait reacts to a TAP only (down and up in the same place, on the same character): a swipe that starts on it just scrolls.
      // Locked: shake (always, with its sound), then the host may offer to unlock. Open: the START button pulses, pointing the way.
      this.avatar.setInteractive({ useHandCursor: true })
        .on('pointerdown', p => { this.tapFrom = { x: p ? p.x : 0, y: p ? p.y : 0, index: this.index }; })
        .on('pointerup', p => {
          const from = this.tapFrom;
          this.tapFrom = null;
          if (!from || from.index !== this.index) return;   // no matching touch start, or the character changed meanwhile
          if (p && Math.hypot(p.x - from.x, p.y - from.y) > TAP_PX * (GB.RES || 1)) return;   // it moved: a swipe, not a tap
          if (this.theme.locked) this.rejectLocked(); else { this.pulseStart(); this.showCharStats(); }
        })
        .on('pointerupoutside', () => { this.tapFrom = null; });
      this.name = this.text(width / 2, 364, theme.character ? theme.character.name : '', { fontSize: '32px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      this.blurb = this.text(width / 2, 402, theme.character ? theme.character.blurb : '', { fontSize: '15px', wordWrap: { width: 260 } });
      // What a locked character costs, under the name: a small pill in Blinko's gold (the look of Trip Sheet's badges). Shown only when the host named a price. A locked character has no word
      // under the name: the dimmed portrait with its padlock already says so (Tokin, Dec 22), and a tap pops this pill as it shakes the portrait.
      this.priceBg = scene.add.graphics();
      this.priceText = GB.ui.text(scene, 0, 0, '', { fontSize: '12px', fontStyle: 'bold', color: '#ffd34d' }).setOrigin(0.5);
      this.price = scene.add.container(width / 2, PRICE_Y, [this.priceBg, this.priceText]).setVisible(false);
      this.dots = GB.ui.dots(scene, width / 2, 328, this.themes.length);   // drawn pictures, so they look the same on iPhone and Android
    }

    /** START (shakes instead of starting on a locked character) and CARDS. Equal 17-unit gaps from the blurb down: START (52 high), CARDS (50), the best block (38) and the hint. */
    buildButtons(theme, onStart, onCards) {
      const scene = this.scene, { width } = GB.CONFIG;
      this.startButton = new GB.Button(scene, {
        x: width / 2,
        y: 455,
        label: 'START',
        variant: 'primary',
        tint: theme.colors.menuButton,
        onClick: () => (this.theme.locked ? this.rejectLocked(true) : onStart()),
      });
      this.cardsButtonUi = new GB.SlideButton(scene, { x: width / 2, y: 523, label: 'CARDS', icon: 'ui/cardicon', onClick: () => onCards && onCards() });
      this.button = this.startButton.label;
      this.cardsButton = this.cardsButtonUi.label;
    }

    /** The little badge on the CARDS button after a round: "NEW!" (only when a card was added that the player did not have) and "+N" for the cards collected. Hidden until flashCards(). */
    buildGain() {
      const scene = this.scene, y = 500;
      const bg = scene.add.image(0, y, 'ui/pill-dark').setVisible(false);
      const newText = this.text(0, y, 'NEW!', { fontSize: '14px', fontStyle: 'bold', color: '#ff6ad5', stroke: '#2a0030', strokeThickness: 3 }).setVisible(false);
      const numText = this.text(0, y, '+1', { fontSize: '16px', fontStyle: 'bold', color: '#ffd34d', stroke: '#3a1d00', strokeThickness: 3 }).setVisible(false);
      this.gain = { bg, newText, numText, parts: [bg, newText, numText] };
      this.cardsBase = this.cardsButtonUi.parts.map(o => ({ o, sx: o.scaleX, sy: o.scaleY }));   // the CARDS button's resting sizes
    }

    /**
     * The home screen is a door hinged on its left edge. captureDoor(cb) takes one picture of the whole home screen as it is now (scenery, characters and
     * all) and hands cb its texture key (or null when the screen cannot be photographed, in which case there is no door and things just switch).
     * swingOpen(key, done) squeezes that picture towards the left edge and so uncovers what is under it; swingShut(key, done) is the exact reverse. The picture
     * never changes while it swings. A thin lip in the character's own ground colour (deep purple for Giddy) shows the door's thickness; it blends in and is gone when the door is shut. With Motion effects off, both are instant.
     */
    captureDoor(cb) {
      const scene = this.scene, r = scene.renderer;
      if (!GB.Motion.on(scene) || !r || !r.snapshot || !scene.textures || !scene.textures.addImage) { cb(null); return; }
      let done = false;
      const finish = key => { if (done) return; done = true; cb(key); };
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(500, () => finish(null));   // never leave the player waiting on a picture
      r.snapshot(img => {
        const key = `door/${this.doorSerial = (this.doorSerial || 0) + 1}`;
        if (this.doorKey && scene.textures.exists(this.doorKey)) scene.textures.remove(this.doorKey);
        scene.textures.addImage(key, img);
        this.doorKey = key;
        finish(done ? null : key);
      });
    }

    swingOpen(key, done) { this.swing(key, 1, 0, 'Cubic.easeIn', 380, done); }
    swingShut(key, done) { this.swing(key, 0, 1, 'Cubic.easeOut', 340, done); }
    swing(key, from, to, ease, ms, done) {
      const scene = this.scene, main = scene.cameras && scene.cameras.main;
      if (!key || !GB.Motion.on(scene) || !scene.tweens || !scene.textures.exists(key) || !main || !main.worldView) { if (done) done(); return; }
      const wv = main.worldView;
      const face = scene.add.image(wv.x, wv.y, key).setOrigin(0, 0).setDisplaySize(wv.width, wv.height).setDepth(13);
      const base = face.scaleX;
      const edge = scene.add.rectangle(0, wv.y + wv.height / 2, 4, wv.height, this.theme.colors.ground).setDepth(14);
      const state = { s: from };
      const place = () => {
        const s = Math.max(state.s, 0.001); face.setScale(base * s, face.scaleY); edge.x = wv.x + wv.width * s; edge.setVisible(s > 0.002).setAlpha(GB.clamp((1 - s) * 8, 0, 1));
      };
      scene.doorMoving = true;   // the live pull tabs step aside: the swinging picture has them in it
      const end = () => { scene.doorMoving = false; face.destroy(); edge.destroy(); if (scene.drawers) scene.drawers.update(); if (done) done(); };
      if (scene.drawers) scene.drawers.update();
      place();
      scene.tweens.add({ targets: state, s: to, duration: ms, ease, onUpdate: place, onComplete: end });
    }

    clearGain() {
      const g = this.gain;
      if (this.gainTimer && this.gainTimer.remove) this.gainTimer.remove();
      this.gainTimer = null;
      g.parts.forEach(o => { this.scene.tweens.killTweensOf(o); o.setVisible(false).setScale(1); });
      (this.cardsBase || []).forEach(({ o, sx, sy }) => { this.scene.tweens.killTweensOf(o); o.setScale(sx, sy); });   // back to the button's own size (the icon is small, so never plain 1)
    }

    /**
     * After a round that collected cards: the CARDS button pulses with a sound and a badge pops on its corner, "NEW! +1" when one of them is
     * a card the player did not have before, otherwise just "+2" and so on (count = how many were collected in that game). The badge stays
     * until the player leaves the home screen.
     */
    flashCards({ count, isNew }) {
      if (!(count > 0)) return;
      const scene = this.scene, g = this.gain, btn = this.cardsButtonUi;
      const go = () => {
        if (!this.container.visible) return;
        const showNew = !!isNew;
        g.numText.setText(`+${count}`);
        const gap = 6, w = (showNew ? g.newText.width + gap : 0) + g.numText.width, pad = 22, cx = 276, left = cx - w / 2;
        g.bg.setPosition(cx, 500).setDisplaySize(w + pad, 28);
        g.newText.setVisible(showNew).setPosition(left + g.newText.width / 2, 500);
        g.numText.setPosition(left + (showNew ? g.newText.width + gap : 0) + g.numText.width / 2, 500);
        g.parts.forEach(o => o.setVisible(true));
        g.newText.setVisible(showNew);
        if (scene.sfx) { if (scene.sfx.card) scene.sfx.card(); if (scene.sfx.affirm) scene.sfx.affirm(); }
        if (!scene.tweens || !GB.Motion.on(scene)) return;
        btn.parts.forEach(o => {
          const sx = o.scaleX,
            sy = o.scaleY;
          scene.tweens.add({
            targets: o,
            scaleX: sx * 1.12,
            scaleY: sy * 1.12,
            duration: 150,
            yoyo: true,
            repeat: 1,
            ease: 'Sine.easeInOut',
            onComplete: () => o.setScale(sx, sy),
          });
        });
        [g.bg, g.newText, g.numText].forEach(o => {
          const sx = o.scaleX,
            sy = o.scaleY;
          o.setScale(0);
          scene.tweens.add({ targets: o, scaleX: sx, scaleY: sy, duration: 320, ease: 'Back.easeOut' });
        });
      };
      if (scene.time && scene.time.delayedCall && GB.Motion.on(scene)) this.gainTimer = scene.time.delayedCall(450, go); else go();
    }

    /** Best time and best score: two columns, a small label over a bigger gold number that glows softly, and the hint line under them. */
    buildBest() {
      const label = (x, s) => this.text(x, 569, s, { fontSize: '12px', color: '#c9bdf0' });
      const value = x => this.text(x, 589, '', { fontSize: '24px', fontStyle: 'bold', color: GB.CONFIG.menu.bestColor, stroke: '#3a1d00', strokeThickness: 4 });
      // Three columns: best time, the win / loss record, best score.
      this.bestTimeLabel = label(62, 'BEST TIME'); this.bestTime = value(62);
      this.recordLabel = label(180, 'RECORD'); this.recordValue = value(180);
      this.bestScoreLabel = label(298, 'BEST SCORE'); this.bestScore = value(298);
      // The sync note under them (core/syncNote.js): whose numbers these are, in the labels' style, with the shared "?" beside it.
      this.noteText = label(GB.CONFIG.width / 2, '');
      this.noteInfo = GB.ui.infoButton(this.scene, GB.CONFIG.width / 2, 610, { size: 18, onClick: () => { if (this.note && this.onSyncInfo) this.onSyncInfo(this.note); } });
      this.noteText.setY(610);
      this.hintText = this.text(GB.CONFIG.width / 2, 626, this.themes.length > 1 ? 'Swipe to choose a character' : '', { fontSize: '13px' });
    }

    // ---- the one-time swipe hint: a finger slides across the portrait twice, then goes and does not come back ---------------------------------------

    /** Has the player already been shown the swipe (or used it)? Remembered on this device; where storage is blocked it simply shows again. */
    swipeHintSeen() { try { return globalThis.localStorage.getItem(HINT_KEY) === '1'; } catch (e) { return false; } }
    markSwipeHintSeen() { try { globalThis.localStorage.setItem(HINT_KEY, '1'); } catch (e) { /* storage blocked: it may show again */ } }

    swipeHint() {
      const scene = this.scene, key = GB.Hand && GB.Hand.texture(scene);
      if (this.hintRun || !key || this.themes.length < 2 || this.swipeHintSeen() || !GB.Motion.on(scene) || !scene.tweens) return;
      const cx = GB.CONFIG.width / 2, y = 262;
      const hand = scene.add.image(0, 0, key).setDisplaySize(34, 34).setFlipX(true).setAngle(45).setAlpha(0);   // the same hand as the card collection's hints
      const ring = scene.add.circle(0, 0, 9).setFillStyle(0x000000, 0).setStrokeStyle(2, 0xffffff, 0.95).setAlpha(0);
      this.container.add([ring, hand]);
      const run = this.hintRun = { t: 0, hand, ring };
      const tip = (x, a) => { hand.setPosition(x - 9.8, y + 7.4).setAlpha(a); ring.setPosition(x, y).setAlpha(a * 0.9); };
      tip(cx + 52, 0);
      scene.tweens.add({ targets: run, t: 1, duration: 1400, delay: 900, repeat: 1, ease: 'Linear',
        onUpdate: () => { const e = GB.clamp((run.t - 0.15) / 0.7, 0, 1), k = e * e * (3 - 2 * e), fade = Math.min(1, run.t * 8, (1 - run.t) * 8); tip(cx + 52 - 104 * k, fade); },
        onComplete: () => this.endSwipeHint(true) });
    }

    /** Take the hint away (it finished, the player swiped, or left the home screen). `mark`: it counts as seen. */
    endSwipeHint(mark = false) {
      const run = this.hintRun;
      if (!run) return;
      this.hintRun = null;
      if (this.scene.tweens) this.scene.tweens.killTweensOf(run);
      [run.hand, run.ring].forEach(o => { if (o && o.scene) o.destroy(); });
      if (mark) this.markSwipeHintSeen();
    }

    get theme() { return this.themes[this.index]; }

    avatarKey(theme) { return GB.texKey(theme, theme.images.avatar ? 'avatar' : 'hero'); }
    accent(theme) { return Number.isFinite(theme.colors.skyZone) ? theme.colors.skyZone : 0xffffff; }

    /** The portrait's own state: dimmed and tinted with the padlock on a locked character. It changes together with the picture, never before it. `alpha: false` leaves the opacity to a fade the caller runs. */
    paintPortrait(theme, alpha = true) {
      if (alpha) this.avatar.setAlpha(theme.locked ? 0.5 : 1);
      if (theme.locked) this.avatar.setTint(0x9a90bd); else this.avatar.clearTint();
      this.lockBadge.setVisible(!!theme.locked); this.lockIcon.setVisible(!!theme.locked);
    }

    /** The points a locked character costs, in a gold pill under the name. Hidden when it is open or the host gave no price. */
    paintPrice(theme) {
      const cost = theme.locked && this.scene.bridge && this.scene.bridge.characterPrice ? this.scene.bridge.characterPrice(theme.id) : null;
      this.price.setVisible(!!cost);
      if (!cost) return;
      this.priceText.setText(`${cost.toLocaleString('en-US')} pts`);
      const w = Math.max(64, Math.ceil(this.priceText.width) + 22), h = 20;
      this.priceBg.clear().fillStyle(0x0b0618, 0.55).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);   // a soft dark backing only so it reads on the busy picture; the text matches the theme store's price
    }

    /** The name, blurb, buttons and dots for the current character. `portrait: false` leaves the picture (and its padlock) alone: a slide to another character changes it when the new picture arrives. */
    refreshText(portrait = true) {
      const theme = this.theme;
      this.name.setText(theme.character ? theme.character.name : '');
      this.blurb.setText(theme.locked ? '' : theme.character ? theme.character.blurb : '');   // a locked character shows its padlock and price, no word
      this.paintPrice(theme);
      if (portrait) this.paintPortrait(theme);
      this.startButton.parts.forEach(o => o.setAlpha(theme.locked ? 0.5 : 1));
      this.dots.set(this.index);
      this.dim.setFillStyle(theme.colors.menuDim, 0.66);
      this.startButton.setTint(theme.colors.menuButton);
      this.ring.setTint(this.accent(theme));
    }

    /** Show this character at once (chosen in the Account drawer), as if the player had swiped to it; the home screen is behind the drawer, so no slide is needed. */
    select(theme) {
      const i = this.themes.indexOf(theme);
      if (i < 0 || i === this.index) return;
      this.endCharStats();
      this.index = i;
      this.refreshText(false);
      this.avatar.setTexture(this.avatarKey(theme)).setDisplaySize(160, 160);
      this.paintPortrait(theme);
      this.onChange(theme);
    }

    /** Move to the next (dir 1) or previous (dir -1) character with a short slide. */
    step(dir) {
      const n = this.themes.length;
      if (n < 2) return;
      this.endCharStats();   // another character: the all-time numbers come back
      this.endSwipeHint(true);   // they know how now
      if (this.scene.sfx) this.scene.sfx.swipe();
      this.index = (this.index + dir + n) % n;
      const theme = this.theme, cx = GB.CONFIG.width / 2;

      this.refreshText(false);   // the picture on screen keeps its own look (dim, padlock) until it has slid away
      this.onChange(theme);

      this.stopShake();
      const pair = [this.avatar, this.ring, this.lockBadge, this.lockIcon];
      this.scene.tweens.add({
        targets: pair, x: cx - dir * 110, alpha: 0, duration: 110,
        onComplete: () => {
          this.avatar.setTexture(this.avatarKey(theme)).setDisplaySize(160, 160);
          this.paintPortrait(theme, false);   // the new picture arrives with its own look: tint and padlock now, opacity in the fade below
          pair.forEach(o => { o.x = cx + dir * 110; });
          this.scene.tweens.add({ targets: pair, x: cx, duration: 140, ease: 'Quad.easeOut' });
          this.scene.tweens.add({ targets: [this.ring, this.lockBadge, this.lockIcon], alpha: 1, duration: 140 });
          this.scene.tweens.add({ targets: this.avatar, alpha: theme.locked ? 0.5 : 1, duration: 140 });   // a locked portrait stays dim
        },
      });
    }

    /**
     * A locked character was tapped (or START on it): the portrait and padlock shake side to side the way Trip Sheet's locked themes do
     * (left 7, right 6, left 4, right 3, back, over 0.4 s) with the rattle sound, and the price pill pops. `button` also shakes the START button.
     * This always happens first, whatever the host does: the host is told afterwards (a moment later, once the shake is seen) and may then offer to unlock.
     */
    rejectLocked(button = false) {
      const scene = this.scene, id = this.theme.id;
      if (scene.sfx && scene.sfx.rattle) scene.sfx.rattle(0.35);
      this.shake([this.avatar, this.ring, this.lockBadge, this.lockIcon, ...(button ? this.startButton.parts : [])]);
      scene.tweens.killTweensOf(this.price);
      this.price.setScale(1.25);
      scene.tweens.add({ targets: this.price, scale: 1, duration: 300, ease: 'Back.easeOut' });   // the price pops as the word LOCKED used to
      const ask = () => { if (scene.bridge && scene.bridge.action) scene.bridge.action('unlock-character', { id }); };
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, ask); else ask();
    }

    /**
     * The host has just unlocked the character on screen, the one the player asked for: the padlock pops off the portrait, and the portrait comes up
     * toward the player and slams back down with a shake and sparks (GB.UnlockFx, the same unlock every collectable plays). False when another character is showing.
     */
    celebrate(id) {
      const theme = this.theme;
      if (!theme || theme.id !== id || theme.locked) return false;
      this.stopShake();
      this.avatar.setAlpha(1).clearTint();
      this.lockBadge.setVisible(true); this.lockIcon.setVisible(true);   // the padlock is still on for the pop; it ends hidden, as an open character has none
      const r = this.ring.displayWidth || 184;
      GB.UnlockFx.play(this.scene, {
        items: [this.avatar, this.ring],
        lock: [this.lockBadge, this.lockIcon],
        spark: {
          parent: this.avatar.parentContainer || null,
          x: this.avatar.x,
          y: this.avatar.y,
          w: r,
          h: r,
          depth: (this.avatar.depth || 0) + 1,
        },
        onDone: () => this.paintPortrait(this.theme),
      });
      return true;
    }

    /** The START button swells and settles twice (a gentle nudge to press it). Does nothing with Motion effects off. */
    pulseStart() {
      const scene = this.scene, parts = this.startButton.parts;
      if (scene.sfx && scene.sfx.affirm) scene.sfx.affirm();
      if (!scene.tweens || !GB.Motion.on(scene)) return;
      this.stopPulse();
      this.pulsing = parts.map(o => ({ o, sx: o.scaleX, sy: o.scaleY }));
      this.pulsing.forEach(({ o, sx, sy }) => {
        scene.tweens.add({ targets: o, scaleX: sx * 1.14, scaleY: sy * 1.14, duration: 150, yoyo: true, repeat: 1, ease: 'Sine.easeInOut',
          onComplete: () => { o.setScale(sx, sy); } });
      });
    }

    /** Cancel a pulse part way and put the button back at its normal size. */
    stopPulse() {
      if (!this.pulsing) return;
      this.pulsing.forEach(({ o, sx, sy }) => { this.scene.tweens.killTweensOf(o); o.setScale(sx, sy); });
      this.pulsing = null;
    }

    shake(targets) {
      this.stopShake();
      const scene = this.scene, base = targets.map(t => t.x), kf = [0, -7, 6, -4, 3, 0];
      if (!scene.tweens.addCounter) return;   // (no animation engine: nothing to show)
      this.shaking = { targets, base };
      this.shakeTween = scene.tweens.addCounter({
        from: 0, to: 1, duration: 400,
        onUpdate: tw => {
          const i = tw.getValue() * (kf.length - 1), a = Math.min(kf.length - 2, Math.floor(i)), off = kf[a] + (kf[a + 1] - kf[a]) * (i - a);
          targets.forEach((t, n) => { t.x = base[n] + off; });
        },
        onComplete: () => this.stopShake(),
      });
    }

    /** End a shake and put everything back where it belongs. */
    stopShake() {
      if (this.shakeTween && this.shakeTween.stop) this.shakeTween.stop();
      this.shakeTween = null;
      if (this.shaking) { this.shaking.targets.forEach((t, n) => { t.x = this.shaking.base[n]; }); this.shaking = null; }
    }

    swipeStart(x, y) {
      this.swipeOff = y !== undefined && this.cardsButtonUi.covers(x, y);   // a touch that starts on the CARDS slider never swipes the character
      if (!this.swipeOff) this.swipe.start(x);
    }

    /** A swipe left shows the next character, right the previous one. */
    swipeEnd(x) { if (this.swipeOff) { this.swipeOff = false; return; } const dir = this.swipe.end(x); if (dir) this.step(dir); }

    /** The colour of the three numbers: gold for the all-time records, the character's own colour while a tapped character's records show. */
    statColor() { return this.charStats ? this.charStats.color : GB.CONFIG.menu.bestColor; }

    /** The win / loss record, e.g. "12-8" under RECORD, with the win percentage in the label once enough rounds are played ("RECORD  60%"). */
    setRecord(rec) {
      this.allTime = Object.assign(this.allTime || {}, { rec });
      if (!this.charStats) this.paintRecord(rec);
    }

    paintRecord(rec) {
      const s = GB.recordSummary(rec, GB.CONFIG.menu.recordMinRounds), color = this.statColor();
      this.recordLabel.setText(s.percent === null ? 'RECORD' : `RECORD \u00b7 ${s.percent}%`);
      this.recordValue.setText(s.played ? `${s.wins}\u2013${s.losses}` : '\u2014');
      this.recordValue.setColor(s.played ? color : '#8f84b5');
      if (this.recordValue.setShadow) this.recordValue.setShadow(0, 0, color, s.played ? 8 : 0, false, s.played);
    }

    /** New all-time best time and score while the home screen is showing (the account's figures arrived, or went back to this phone's). */
    setBest(bestTime, bestScore) {
      this.allTime = Object.assign(this.allTime || {}, { bestTime, bestScore });
      if (!this.charStats) this.paintBest(bestTime, bestScore);
    }

    /** Whose numbers these are: `stats` from bridge.homeStats(). A tapped character's records are always this phone's, so they show the phone note. */
    setSyncNote(stats) {
      this.allTime = Object.assign(this.allTime || {}, { note: GB.SyncNote.describe(stats) });
      this.paintNote(this.charStats ? this.charNote() : this.allTime.note);
    }

    charNote() { return GB.SyncNote.describe({ source: 'phone', hasAccounts: !!(this.scene.bridge && this.scene.bridge.hasAccounts) }); }

    /** The label centred with its "?" just after it; nothing at all when there is nothing to say. The "?" takes the menu look's colours. */
    paintNote(note) {
      this.note = note || null;
      const on = !!(note && note.label);
      this.noteText.setText(on ? note.label : '').setVisible(on);
      this.noteInfo.setVisible(on);
      if (!on) return;
      const size = 18, gap = 6, cx = GB.CONFIG.width / 2, room = GB.CONFIG.width - 24 - gap - size;   // a long note ("Last synced Dec 18, 4:20 PM · 1,240 points pending") shrinks to fit the screen
      const raw = typeof this.noteText.width === 'number' ? this.noteText.width : 0;   // Phaser's width is before any scale
      if (this.noteText.setScale) this.noteText.setScale(raw > room ? room / raw : 1);
      const w = raw > room ? room : raw;
      this.noteText.setX(cx - (w + gap + size) / 2 + w / 2);
      this.noteInfo.setPosition(cx + (w + gap + size) / 2 - size / 2, this.noteText.y);
      this.noteInfo.paint(this.noteTokens());
    }

    /** Dark tokens of the chosen card back theme (the home screen is always dark), or Blinko Legacy's when that menu look is on. */
    noteTokens() {
      const scene = this.scene, b = scene.bridge;
      if (GB.Tokens.menuTheme(scene) === 'legacy') return GB.Tokens.legacy(this.theme.colors.menuButton);
      return GB.Tokens.resolve({ dark: true, themeId: b && b.selectedTheme ? b.selectedTheme() : '' });
    }

    /**
     * Shows how many different cards the player has, e.g. CARDS 2/3. syncing: the account's cards are still on their way (bridge.syncing), so the
     * count would read 0/8 for a moment; the shared refresh arrows (GB.ui.refreshArrows, the footer card's update icon) spin in its place instead,
     * and the real count fades in once the cards are here (Tokin, Dec 23: "should we make that a spinning loading icon instead so it doesn't scare people").
     */
    setCardCount(have, total, syncing = false) {
      const words = `CARDS  ${have}/${total}`;
      if (syncing) { this.cardSpinner(true); return; }
      if (this.spin && this.spin.on) { this.cardSpinner(false, words); return; }
      this.cardsButtonUi.setLabel(words);
    }

    /**
     * The CARDS button's loading look, on the shared Liquidity loading module (src/liquidity/loading.js, a plug-in): the shared refresh arrows
     * (GB.ui.refreshArrows, the footer card's update icon) turn where the count sits, in the label's own colours (its cream fill over its dark
     * outline, so they match the button in every theme). on: the count gives way to the arrows; off: the arrows give way to `words`. The words
     * change half way through the shared crossover (TIMING.swapMs), the same both ways. Without the module: the count shows at once.
     */
    cardSpinner(on, words) {
      const L = globalThis.LiquidityLoading, scene = this.scene, label = this.cardsButtonUi.label, s = GB.UI.buttons.secondary;
      if (!L) { if (!on) label.setText(words); return; }
      const SIZE = 22, k = SIZE / 24, n = c => GB.Tokens.num(c), motion = () => GB.Motion.on(scene);
      if (!this.spin) {
        this.spin = L.phaser.create('spinner', scene, { parent: this.container, motion,
          draws: [g => GB.ui.refreshArrows(g, n(s.stroke), k, 5), g => GB.ui.refreshArrows(g, n(s.color), k, 2.4)] });
      }
      const sp = this.spin;
      const spinText = () => {   // CARDS and the room the count takes, so the label stays centred as the count would be; the arrows sit in that room
        const w = t => { label.setText(t); return typeof label.width === 'number' ? label.width : 0; };
        const lead = w('CARDS  '), wide = w(`CARDS  ${SPIN_ROOM}`), room = Math.max(1, wide - lead);
        sp.place(label.x + wide / 2 - room / 2, label.y);
      };
      const fadeLabel = m => label.setAlpha(m.swapped ? m.in : m.out);   // the words fade out and back in across the change
      if (on) { sp.show(true, spinText); L.phaser.crossover(scene, { motion: motion(), apply: fadeLabel }); return; }
      sp.show(false, () => label.setText(words));
      L.phaser.crossover(scene, { motion: motion(), apply: fadeLabel });
    }

    show(bestTime, bestScore) {
      this.clearGain();
      this.cardsButtonUi.reset();
      this.endCharStats(true);
      this.allTime = Object.assign(this.allTime || {}, { bestTime, bestScore });
      this.paintBest(bestTime, bestScore);
      this.fit();
      this.container.setVisible(true);
      this.swipeHint();
    }

    paintBest(bestTime, bestScore) {
      const color = this.statColor();
      const style = (t, has) => { t.setColor(has ? color : '#8f84b5'); if (t.setShadow) t.setShadow(0, 0, color, has ? 8 : 0, false, has); };
      this.bestTime.setText(bestTime ? `${bestTime.toFixed(2)}s` : '\u2014'); style(this.bestTime, !!bestTime);
      this.bestScore.setText(bestScore ? String(bestScore) : '\u2014'); style(this.bestScore, !!bestScore);
      this.pulse([this.bestTime, bestTime], [this.bestScore, bestScore]);
    }

    /**
     * A tap on an open character's portrait: the three numbers at the bottom swap to THAT character's own records (best time, wins-losses, best score)
     * in the character's colour, then go back to the all-time ones after CONFIG.menu.charStatsMs (or at once when another character is chosen).
     */
    showCharStats() {
      const scene = this.scene, bridge = scene.bridge;
      if (!bridge || !bridge.getCharRecord || !this.allTime) return;
      this.endCharStats(true);
      const c = bridge.getCharRecord(this.theme.id), color = this.theme.colors.menuButton;
      this.charStats = { color, clock: { t: 0 } };
      [this.bestTimeLabel, this.recordLabel, this.bestScoreLabel].forEach(l => l.setColor(color));
      this.paintBest(c.bestTime, c.bestScore);
      this.paintRecord({ wins: c.wins, losses: c.losses });
      this.paintNote(this.charNote());
      if (scene.tweens && scene.tweens.add) {
        const clock = this.charStats.clock;
        scene.tweens.add({ targets: clock, t: 1, duration: GB.CONFIG.menu.charStatsMs, onComplete: () => { if (this.charStats && this.charStats.clock === clock) this.endCharStats(); } });
      }
    }

    /** Put the all-time records back (`quiet`: the caller is about to repaint, so only the state is cleared). */
    endCharStats(quiet = false) {
      if (!this.charStats) return;
      if (this.scene.tweens) this.scene.tweens.killTweensOf(this.charStats.clock);
      this.charStats = null;
      [this.bestTimeLabel, this.recordLabel, this.bestScoreLabel].forEach(l => l.setColor('#c9bdf0'));
      if (quiet || !this.allTime) return;
      const t = this.allTime;
      this.paintBest(t.bestTime, t.bestScore);
      if (t.rec) this.paintRecord(t.rec);
      if ('note' in t) this.paintNote(t.note);
    }

    /** A slow, soft glow breathing on the best numbers (only the ones that have a value; off when motion is off). */
    pulse(...pairs) {
      const scene = this.scene;
      if (this.glow && this.glow.stop) this.glow.stop();
      this.glow = null;
      const lit = pairs.filter(p => p[1]).map(p => p[0]), color = this.statColor();
      if (!lit.length || !scene.tweens.addCounter || !GB.Motion.on(scene)) return;
      this.glow = scene.tweens.addCounter({ from: 0, to: 1, duration: GB.CONFIG.menu.pulseMs, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        onUpdate: tw => lit.forEach(t => t.scene && t.setShadow(0, 0, color, 4 + tw.getValue() * 12, false, true)) });
    }

    /** Lift the menu to the middle of a tall picture (the dimmer behind it reaches past both edges). */
    fit() {
      this.container.setY(GB.View.shift());
      // The top strip hugs the real top of the screen (below a notch), and the best-score block and hint line stay anchored to the bottom (the hint under the
      // ground line), instead of floating with the centred menu: in a full-screen or installed app there are no browser bars to leave room for.
      const top = GB.View.topEdgeShift(), bottom = GB.View.bottomEdgeShift();
      if (!Number.isFinite(this.title.baseY)) this.title.baseY = this.title.y;
      this.title.setY(this.title.baseY + (this.title.noLift ? 0 : GB.View.titleLift()));
      this.topBar.parts.forEach(o => { if (!Number.isFinite(o.baseY)) o.baseY = o.y; o.setY(o.baseY + top); });
      [this.bestTimeLabel, this.bestTime, this.recordLabel, this.recordValue, this.bestScoreLabel, this.bestScore, this.noteText].forEach(
        o => {
          if (!Number.isFinite(o.baseY)) o.baseY = o.y;
          o.setY(o.baseY + bottom);
        }
      );
      if (!Number.isFinite(this.hintText.baseY)) this.hintText.baseY = this.hintText.y;
      this.hintText.setY(this.hintText.baseY + bottom + GB.View.hintLift());   // under the ground line, above the home indicator
      this.centre();
      this.topBar.paintName();   // after the logo has its place: the name beside the picture runs only as far as there is room
      this.noteInfo.setPosition(this.noteInfo.x, this.noteText.y);   // the "?" stays on the note's line
    }

    /**
     * Two small touches that depend on how the game is shown (the same menu is placed by two rules, see GB.View):
     *  - In a browser tab (no notch, no home indicator) the logo sits in the strip between the top bar and the sky line. On a short window that strip is
     *    the same height as ever but the logo is placed for a taller screen, so it rides high: it is lowered to the middle of the strip (never raised).
     *  - In a full-screen or installed app the menu is lifted to the middle of a taller picture while the best-score block stays anchored to the ground,
     *    which leaves a bigger gap above it: the block is raised to the middle of the space between the CARDS button and the hint line under the ground (never lowered).
     */
    centre() {
      const sh = GB.View.shift(), installed = GB.View.inset > 0 || GB.View.insetBottom > 0;
      const span = o => ({ top: o.y - o.displayHeight * o.originY, bottom: o.y + o.displayHeight * (1 - o.originY) });
      if (!installed) {
        const barBottom = Math.max(...this.topBar.rowParts.map(o => span(o).bottom)) + sh, t = span(this.title);
        const want = (barBottom + (GB.CONFIG.menu.logoZone - GB.View.extra)) / 2, now = (t.top + t.bottom) / 2 + sh;
        this.title.setY(this.title.y + GB.clamp((want - now) / 2, 0, 20));   // halfway: centring it fully looked a touch low in Chrome
        return;
      }
      const block = [this.bestTimeLabel, this.bestTime, this.recordLabel, this.recordValue, this.bestScoreLabel, this.bestScore].map(span);
      const top = Math.min(...block.map(b => b.top)), bot = Math.max(...block.map(b => b.bottom));
      const gapTop = 523 + 25 + sh, gapBottom = span(this.hintText).top + sh;   // from under the CARDS button (its middle 523, 50 tall) to the top of the hint line ("Swipe to choose a character")
      const lift = GB.clamp((top + bot) / 2 + sh - (gapTop + gapBottom) / 2, 0, 60);
      [this.bestTimeLabel, this.bestTime, this.recordLabel, this.recordValue, this.bestScoreLabel, this.bestScore, this.noteText].forEach(o => o.setY(o.y - lift));
    }

    /** The four top buttons pop (see MenuTopBar.pop). */
    popIcons() { this.topBar.pop(this.scene, this.container); }

    hide() { this.clearGain(); this.endSwipeHint(true); this.container.setVisible(false); if (this.glow && this.glow.stop) this.glow.stop(); this.glow = null; }
  }

  GB.MenuOverlay = MenuOverlay;
})(globalThis.GBlinko = globalThis.GBlinko || {});
