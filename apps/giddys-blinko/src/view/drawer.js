/**
 * DRAWERS: the one shared side window every menu of the game opens in (Liquidity UI core note, section 7).
 *
 *   right drawer = Settings only.   left drawer = everything else (Help, Theme store, Leaderboard, Profile).
 *   One drawer per side, one open at a time. A 7 x 150 px pull tab in --gz sits on each drawer's inner edge (tap or drag it to open).
 *
 * A drawer is a window with three parts, top to bottom: a header (the screen's icon and title), a scroll body and a footer (the CLOSE button). A menu screen
 * (GB.OverlayScreen) only fills in the body: it builds its pieces into `screen.layer` and the drawer does the rest (sliding, the shade behind, swipe to close,
 * scrolling, safe areas, colours from the Liquidity UI tokens).
 *
 * Motion (all on cubic-bezier(.2, .8, .2, 1)): the drawer slides 0.4 s, left from -100 %, right from +100 %, and closes the same way back. The shade
 * (black at 55 %) fades 0.34 s on `ease` and follows a drag. A closed drawer is hidden, so it cannot be tapped while away. Swipe to close: the drawer follows the
 * finger toward its own edge; on release it closes past min(120 px, 25 % of its width) or on a flick of more than 30 px at over 0.5 px per ms, otherwise it
 * springs back on the same curve. Up-and-down scrolling never starts a swipe. With Motion effects off every open and close is instant.
 *
 * Sizes in the spec are CSS pixels; the game draws in game units (360 wide), so `u(px)` converts: a pixel is `360 / screen width` units.
 */
(function (GB) {
  'use strict';

  // ---- the numbers from the core note ---------------------------------------------------------------------------------------------------------------
  const OPEN_MS = 400, SHADE_MS = 340, SHADE_ALPHA = 0.55, MIN_FRACTION = 0.15;
  const MAX_PX = 420, WIDTH_FRACTION = 0.88, BORDER_PX = 2, PAD_PX = 12;
  const TAB_REST_ALPHA = 0.45, TAB_FADE_MS = 300, TAB_RADIUS_PX = 6, TAB_RING_ALPHA = 0.55;   // a closed drawer's pull tab is 45% opaque and fades to/from solid over 0.3 s (core note)
  const TAB_MAX_FRACTION = 0.2;
  const TAB_W_PX = 7, TAB_H_PX = 150, TAB_HIT_PX = 30, TAB_HIT_H_PX = 190;
  const CLOSE_PX = 120, CLOSE_FRACTION = 0.25, FLICK_PX = 30, FLICK_PX_PER_MS = 0.5, START_PX = 8, TAP_PX = 6;
  // Scrolling inside a drawer keeps going after the finger lifts and slows down the way a phone's own list does (Trip Sheet's drawers scroll natively):
  // the speed of the last FLING_WINDOW_MS of the drag, multiplied by FLING_DECAY every millisecond (iOS's normal rate), until under FLING_STOP px/ms.
  const FLING_WINDOW_MS = 100, FLING_DECAY = 0.998, FLING_STOP = 0.02;
  const FOOT_PX = 70, STAMP_PX = 22, CARD_GAP_PX = 12, BUTTON_PX = 44, TITLE_PX = 17;   // the footer: the CLOSE button, then the footer card (view/footerCard.js: LQ badge, name, version and build, update arrows), then the studio stamp
  // The header holds the screen's round icon (the same 36-unit button as on the home screen, whose top edge sits 8 units from the top of the page) to the left of the title,
  // with the same 8 units below it as above, so it is 52 units deep. Game units, not screen pixels, so it matches the home screen exactly.
  const ICON_U = 36, ICON_MARGIN_U = 8, ICON_GAP_U = 10, HEAD_U = ICON_U + 2 * ICON_MARGIN_U;
  const FONT = 'Arial, Helvetica, sans-serif';
  const STAMP_TOP_PX = 5;   // the stamp's centre is this far below the top of its capital letters
  const UP_PX = 24;   // the header's back arrow (shown only when a screen was opened from another screen of the same drawer)
  const DEPTH = 13, TAB_DEPTH = 14;
  // A screen may put its own button in CLOSE's place (`screen.footer`: Help's and Ask Giddy's purple CHAT) and show a heading tab that pops up above the
  // footer line over it (setHeading: "Ask Giddy" with its green online dot while the player types a question), as Trip Sheet's Cabin keypad heading does: 15 px Arial at weight 800, 9 / 22 / 12 px padding, top corners 16,
  // a 2 px line border with no bottom edge, sliding up from behind the footer in 0.38 s on the core curve and back down the same way.
  const HEADING_PX = 15, HEADING_WEIGHT = '800', HEADING_PAD = { x: 22, top: 9, bottom: 12 }, HEADING_RADIUS_PX = 16, HEADING_MS = 380, HEADING_SWAP_MS = 240;   // swap: the words fade out, change, fade back in (half each way)
  const DOT_PX = 8, DOT_GAP_PX = 7;   // a heading's dot (Ask Giddy's green online dot), on the left of its text
  const SHIFT_MS = 320;   // the body sliding a piece into view (Ask Giddy's Asking... above an iPhone keyboard) and back
  const MORPH_MS = 220;   // the footer button turning into the text box (Ask Giddy) and back
  const FOOT_ICON_PX = 22, FOOT_ICON_GAP_PX = 8;

  /** CSS cubic-bezier(x1, y1, x2, y2) as an easing function (progress 0..1 in, eased 0..1 out). */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) { const e = X(t) - x; if (Math.abs(e) < 1e-5) break; const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
      return Y(Math.min(1, Math.max(0, t)));
    };
  }
  const PANEL_EASE = bezier(0.2, 0.8, 0.2, 1);    // the core curve, for everything that slides
  const SHADE_EASE = bezier(0.25, 0.1, 0.25, 1);  // CSS `ease`, for the shade
  const { clamp } = GB;
  const hexNum = GB.Tokens.num;

  class Drawer {
    constructor(scene, side, manager) {
      this.scene = scene;
      this.side = side;
      this.manager = manager;
      this.isOpen = false; // true from the moment it starts to open until it starts to close
      this.p = 0;
      this.sp = 0; // how far the panel / the shade have come (0 = away, 1 = open)
      this.screen = null;
      this.scroll = 0;
      this.scrolls = new Map();
      this.contentH = 0;
      this.touch = null;
      this.dragging = false;
      this.g = { W: 0, H: 0 };
      const add = scene.add,
        left = side === 'left';

      this.root = add.container(0, 0).setDepth(DEPTH).setVisible(false);
      this.shade = add
        .rectangle(
          GB.CONFIG.width / 2,
          GB.CONFIG.height / 2,
          GB.CONFIG.width * 4,
          GB.CONFIG.height + 2 * GB.CONFIG.view.maxExtra,
          0x000000,
          0
        )
        .setInteractive();
      this.shade.on('pointerdown', () => {
        if (this.isOpen && !this.dragging) this.close();
      });
      this.panel = add.container(0, 0);
      this.root.add([this.shade, this.panel]);

      this.bg = add.rectangle(0, 0, 10, 10, 0xffffff).setOrigin(0, 0).setInteractive(); // swallows taps meant for the screen behind
      this.body = add.container(0, 0);
      this.headBg = add.rectangle(0, 0, 10, 10, 0xffffff).setOrigin(0, 0).setInteractive();
      this.headLine = add.rectangle(0, 0, 10, 2, 0xffffff).setOrigin(0, 0);
      this.title = GB.ui.text(scene, 0, 0, '', { fontFamily: FONT, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0, 0.5);
      this.returnTo = null; // the screen (by name) this one was opened from inside this drawer, or a step back inside the screen (a function): while set, a left arrow in the header goes back
      this.upShape = add.graphics().setVisible(false);
      this.upHit = add.rectangle(0, 0, 10, 10, 0xffffff, 0.001).setInteractive({ useHandCursor: true }).setVisible(false);
      this.iconImg = add.image(0, 0, 'ui/icon-gear').setDisplaySize(ICON_U, ICON_U).setVisible(false);
      this.heading = add.container(0, 0).setVisible(false); // behind the footer, so it slides up from behind its line
      this.headingShape = add.graphics();
      this.headingText = GB.ui.text(scene, 0, 0, '', { fontFamily: FONT, fontStyle: HEADING_WEIGHT, color: '#ffffff' }).setOrigin(0.5, 0);
      this.headingDot = add.graphics();
      this.heading.add([this.headingShape, this.headingDot, this.headingText]);
      this.headingT = 0;
      this.headingSpec = '';
      this.headingDotColor = null;
      this.shift = 0; // extra distance the body is moved down (shiftBody)
      this.footBg = add.rectangle(0, 0, 10, 10, 0xffffff).setOrigin(0, 0).setInteractive();
      this.footLine = add.rectangle(0, 0, 10, 2, 0xffffff).setOrigin(0, 0);
      this.backShape = add.graphics();
      this.fieldShape = add.graphics().setAlpha(0); // the text box look the button turns into while the player types (morph)
      this.footIcon = add.graphics(); // the icon on the left of a screen's own footer label (the chat icon)
      this.foot = null;
      this.morphT = 0;
      this.backHit = add.rectangle(0, 0, 10, 10, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      this.stamp = GB.ui.text(scene, 0, 0, GB.CONFIG.stamp || '', { fontFamily: FONT, color: '#d8d0ee' }).setOrigin(0.5); // the copyright line, regular weight and muted like Trip Sheet's, in every theme
      this.backLabel = GB.ui
        .text(scene, 0, 0, 'CLOSE', { fontFamily: FONT, fontStyle: 'bold', color: '#000000' })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      // The footer card under CLOSE (Trip Sheet's): the LQ badge, the game's name over its version and build, and the arrows that load the newest
      // build. When the update check finds a newer one, the card says so (this replaced the floating NEW VERSION pill). The same in every drawer.
      const b = scene.bridge,
        F = GB.CONFIG.footer || {};
      this.card = new GB.FooterCard(scene, {
        name: F.name,
        version: `v${GB.VERSION} \u00b7 build ${GB.BUILD}`,
        updateText: n => String(F.updateReady || '').replace('{build}', n),
        arrows: !b || !!b.updateAction,
        onRefresh: () => {
          if (b && b.updateAction === 'store') b.openStorePage();
          else if (b && b.reloadGame) b.reloadGame();
        },
      });
      if (b && b.updateReady) this.card.setUpdate(b.updateReady);
      this.edge = add.rectangle(0, 0, 2, 10, 0xffffff).setOrigin(0, 0); // the 2 px line on the inner edge only
      this.panel.add([
        this.bg,
        this.body,
        this.headBg,
        this.headLine,
        this.iconImg,
        this.title,
        this.upShape,
        this.upHit,
        this.heading,
        this.footBg,
        this.footLine,
        this.backShape,
        this.fieldShape,
        this.footIcon,
        this.backHit,
        this.backLabel,
        ...this.card.parts,
        this.stamp,
        this.edge,
      ]);

      const tap = () => {
        if (scene.sfx) scene.sfx.click();
        const f = this.foot;
        if (f && f.onTap) f.onTap();
        else this.close();
      }; // CLOSE, or the screen's own button
      this.upHit.on('pointerdown', () => {
        const to = this.returnTo;
        if (to && this.isOpen) {
          if (scene.sfx) scene.sfx.click();
          if (typeof to === 'function') to();
          else scene.openDrawerScreen(to);
        }
      }); // a screen name, or a step back inside the same screen (the theme store's sections)
      this.backHit.on('pointerdown', tap);
      this.backLabel.on('pointerdown', tap);

      // The scrolling body is clipped to its window. (The mask is kept at the panel's position by setProgress.)
      this.maskShape = scene.make && scene.make.graphics ? scene.make.graphics({ add: false }) : null;
      if (this.maskShape && this.maskShape.createGeometryMask) {
        const mask = this.maskShape.createGeometryMask();
        if (this.body.setMask) this.body.setMask(mask);
      }

      // The pull tab: a 7 x 150 px strip in --gz on the inner edge, with a wider invisible touch area on the screen side of it.
      this.tab = add.graphics().setDepth(TAB_DEPTH).setVisible(false); // drawn by drawTab(): rounded on the two corners away from the screen edge, with a thin ring
      this.tabHit = add
        .rectangle(0, 0, 10, 10, 0xffffff, 0)
        .setDepth(TAB_DEPTH) // fill alpha exactly 0: it takes touches but draws nothing, so there is only ever the one visible strip
        .setInteractive({ useHandCursor: true })
        .setVisible(false);
      this.tabHit.on('pointerdown', p => manager.tabDown(this, p));
      this.layout();
    }

    // ---- sizes ---------------------------------------------------------------------------------------------------------------------------------------

    /** Game units per CSS pixel on this screen. */
    get upp() {
      const size = this.scene.scale && this.scene.scale.displaySize;
      return size && size.width > 0 ? GB.CONFIG.width / size.width : 1;
    }
    u(px) { return px * this.upp; }

    /** Work out every size and place every part (the width, the height of a taller screen, the notch and home indicator). */
    layout() {
      const scene = this.scene, u = px => this.u(px), left = this.side === 'left', view = GB.View, cfg = GB.CONFIG;
      const W = Math.min(u(MAX_PX), cfg.width * WIDTH_FRACTION), H = cfg.height + view.extra, bw = u(BORDER_PX), pad = u(PAD_PX);
      const headH = view.inset + HEAD_U, fullFoot = view.insetBottom + u(FOOT_PX) + u(STAMP_PX) + u(CARD_GAP_PX) + this.card.height(u);
      // with a phone keyboard up (setCompact) the footer keeps only the line, the button and the card's gap under it: the rest slides down out of the way
      const tight = u(BORDER_PX) + u(PAD_PX) + u(BUTTON_PX) + u(CARD_GAP_PX), footH = fullFoot - (fullFoot - tight) * PANEL_EASE(this.compactT || 0);
      const before = this.g.W;
      this.g = { W, H, bw, pad, headH, footH, viewTop: headH, viewH: Math.max(1, H - headH - footH), x0: left ? pad : bw + pad, cw: W - bw - 2 * pad };
      const g = this.g;
      this.panel.y = -view.extra;
      this.bg.setSize(W, H); this.fit(this.bg, W, H);
      this.edge.setSize(bw, H).setPosition(left ? W - bw : 0, 0);
      this.headBg.setSize(W, headH); this.fit(this.headBg, W, headH);
      this.headLine.setSize(W, bw).setPosition(0, headH - bw);
      this.footBg.setSize(W, footH).setPosition(0, H - footH); this.fit(this.footBg, W, footH);
      this.footLine.setSize(W, bw).setPosition(0, H - footH);
      this.body.setPosition(0, headH);
      this.title.setFontSize(this.u(TITLE_PX) + 'px');
      const midY = view.inset + HEAD_U / 2;
      const icon = this.screen && this.screen.icon, textX = (left ? 0 : bw) + u(14);   // icon and title start the same distance in from the screen-side edge on both sides (no close button: BACK, the shade, Escape and dragging close it)
      this.iconImg.setVisible(!!icon);   // the picture alone, without the home screen button's round plate
      if (icon) {
        const ix = textX + ICON_U / 2;
        if (this.iconImg.setTexture) this.iconImg.setTexture(icon);
        this.iconImg.setPosition(ix, midY);
        this.title.setPosition(ix + ICON_U / 2 + ICON_GAP_U, midY);
      } else this.title.setPosition(textX, midY);
      const UP = u(UP_PX), ux = left ? W - bw - u(14) - UP / 2 : bw + u(14) + UP / 2;   // the arrow sits where the header's right end is (the drawer's inner edge)
      this.arrow = { x: ux, y: midY, s: UP };
      this.upHit.setSize(UP + u(16), HEAD_U).setPosition(ux, midY); this.fit(this.upHit, UP + u(16), HEAD_U);
      const btnW = g.cw, btnH = u(BUTTON_PX), btnX = g.x0, btnY = H - footH + bw + u(PAD_PX);   // 12 above the button, the same as the body's padding under the header line
      this.btn = { x: btnX, y: btnY, w: btnW, h: btnH };
      this.backHit.setSize(btnW, btnH).setPosition(btnX + btnW / 2, btnY + btnH / 2); this.fit(this.backHit, btnW, btnH);
      // The footer card, 12 under the button and as wide as it, then the stamp 10 under the card (Trip Sheet's spacing).
      const cardTop = btnY + btnH + u(CARD_GAP_PX);
      this.card.layout(g.x0, cardTop, g.cw, u);
      this.stamp.setFontSize(u(12) + 'px').setPosition(g.x0 + g.cw / 2, cardTop + this.card.height(u) + u(10) + u(STAMP_TOP_PX));   // centred under the card
      this.backLabel.setFontSize(u(16) + 'px').setPosition(btnX + btnW / 2, btnY + btnH / 2);
      this.placeFoot();
      this.placeHeading();
      if (this.maskShape && this.maskShape.clear) { this.maskShape.clear(); this.maskShape.fillStyle(0xffffff, 1); this.maskShape.fillRect(0, g.viewTop, W, g.viewH); }
      this.tabHit.setSize(u(TAB_HIT_PX), u(TAB_HIT_H_PX)); this.fit(this.tabHit, u(TAB_HIT_PX), u(TAB_HIT_H_PX));
      this.paint();
      this.setProgress(this.p, this.sp);
      return before !== W;
    }

    /** Keep an interactive rectangle's touch area the same size as the rectangle. */
    fit(obj, w, h) {
      const area = obj.input && obj.input.hitArea;
      if (area && typeof area.setSize === 'function') area.setSize(w, h);
    }

    /** The colours: the Liquidity UI tokens for this phone's light/dark setting and the card back theme in use. */
    paint() {
      const tk = this.tokens = GB.Tokens.current(this.scene), n = hexNum;
      const g = this.g;
      this.bg.setFillStyle(n(tk.card)); this.headBg.setFillStyle(n(tk.card)); this.footBg.setFillStyle(n(tk.card));
      this.headLine.setFillStyle(n(tk.line)); this.footLine.setFillStyle(n(tk.line)); this.edge.setFillStyle(n(tk.line));
      const f = this.foot;
      this.title.setColor(tk.ink); this.backLabel.setColor(f && f.ink ? f.ink : tk.accInk); this.stamp.setColor(tk.mut);
      this.card.paint(tk);
      this.drawTab();
      this.drawUp();
      if (this.backShape.clear && this.btn) {
        const b = this.btn;
        const r = tk.legacy ? b.h / 2 : this.u(10), fill = f && f.fill ? f.fill : tk.acc;
        this.backShape.clear().fillStyle(n(fill), 1).fillRoundedRect(b.x, b.y, b.w, b.h, r);
        if (tk.legacy && !(f && f.fill)) this.backShape.lineStyle(this.u(3), n(tk.line), 1).strokeRoundedRect(b.x, b.y, b.w, b.h, b.h / 2);
        // the text box it turns into: the page colour inside, a 2 px border in the button's colour, the same corners
        if (this.fieldShape.clear)
          this.fieldShape
            .clear()
            .fillStyle(n(tk.bg), 1)
            .fillRoundedRect(b.x, b.y, b.w, b.h, r)
            .lineStyle(this.u(2), n(fill), 1)
            .strokeRoundedRect(b.x + this.u(1), b.y + this.u(1), b.w - this.u(2), b.h - this.u(2), r);
      }
      this.placeFoot();
      this.drawHeading();
      return g;
    }

    // ---- the footer button and the heading tab a screen can ask for ---------------------------------------------------------------------------------

    /** The screen's own footer button ({ label, icon, fill, ink, onTap }), or null for CLOSE. */
    setFoot(spec) {
      this.foot = spec || null;
      this.backLabel.setText(this.foot && this.foot.label ? this.foot.label : 'CLOSE');
      this.setMorph(0, false);
      this.paint();
    }

    /** The label, with the icon on its left when there is one, centred on the button together. */
    placeFoot() {
      const b = this.btn, f = this.foot, g = this.footIcon;
      if (!b || !g || !g.clear) return;
      g.clear();
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (!f || !f.icon) { this.backLabel.setPosition(cx, cy); return; }
      const s = this.u(FOOT_ICON_PX), gap = this.u(FOOT_ICON_GAP_PX), lw = typeof this.backLabel.width === 'number' ? this.backLabel.width : 0, x0 = cx - (s + gap + lw) / 2;
      const ink = hexNum(f.ink || (this.tokens && this.tokens.accInk) || '#ffffff'), fill = hexNum(f.fill || (this.tokens && this.tokens.acc) || '#000000');
      if (f.icon === 'chat') GB.ui.chatIcon(g, x0 + s / 2, cy, s, ink, fill);
      this.backLabel.setPosition(x0 + s + gap + lw / 2, cy);
    }

    /**
     * Turn the footer button into the text box look (1) or back (0): the label and icon fade out as the box fades in, in MORPH_MS, and back the same
     * way. The text box itself is the page's (GB.ChatInput), laid over footRect(). Instant with Motion effects off.
     */
    setMorph(target, animate = true) {
      const scene = this.scene;
      if (this.morphRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.morphRun);
      this.morphRun = null;
      const pose = t => { this.morphT = t; this.fieldShape.setAlpha(t); this.backLabel.setAlpha(1 - t); this.footIcon.setAlpha(1 - t); };
      const from = this.morphT;
      if (!animate || from === target || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { pose(target); return; }
      const run = this.morphRun = { t: 0 };
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: MORPH_MS,
        ease: 'Linear',
        onUpdate: () => pose(from + (target - from) * PANEL_EASE(run.t)),
        onComplete: () => {
          if (this.morphRun === run) this.morphRun = null;
          pose(target);
        },
      });
    }

    /** Where the footer button is, in the scene's world (for a page element laid over it): { x, y, w, h, r } (r: its corner radius). */
    footRect() {
      const b = this.btn || { x: 0, y: 0, w: 0, h: 0 }, tk = this.tokens || {};
      return { x: this.panel.x + b.x, y: this.panel.y + b.y, w: b.w, h: b.h, r: tk.legacy ? b.h / 2 : this.u(10) };
    }

    /** Where the footer card's top border is (game units, the same space as footRect), 12 under the button. */
    cardTop() {
      const b = this.btn || { y: 0, h: 0 };
      return this.panel.y + b.y + b.h + this.u(CARD_GAP_PX);
    }

    /** Where the body's window starts on screen (game units): the header line's bottom. */
    viewTop() { return this.panel.y + (this.g.headH || 0); }

    /**
     * A phone keyboard is up (true) or gone (false): the footer card and stamp fade out and the footer slides down until only the line, the button and
     * the card's 12 px gap under it are left, so the button (or the text box it became) sits as low as it can; back the same way, in SHIFT_MS on the
     * core curve. The body's window grows with it. footWatch, if set, hears every step.
     */
    setCompact(on, animate = true) {
      const scene = this.scene,
        to = on ? 1 : 0,
        from = this.compactT || 0;
      this.setCardShown(!on, animate);
      if (this.compactRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.compactRun);
      this.compactRun = null;
      const pose = v => {
        this.compactT = v;
        this.layout();
        this.contentChanged();
        if (this.footWatch) this.footWatch();
      };
      if (from === to) return;
      if (!animate || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) {
        pose(to);
        return;
      }
      const run = (this.compactRun = { t: 0 });
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: SHIFT_MS,
        ease: 'Linear',
        onUpdate: () => pose(from + (to - from) * run.t),
        onComplete: () => {
          if (this.compactRun === run) this.compactRun = null;
          pose(to);
        },
      }); // SHIFT_MS, the same as the lift and the slide, so a keyboard moves everything as one
    }

    /**
     * Fade the footer card and the studio stamp out (false) while a phone keyboard is up, and back in (true), in MORPH_MS on the core curve, the
     * same both ways (Ask Giddy, Tokin Dec 23: the text box then sits at the bottom of what can be seen, with the card's gap under it).
     */
    setCardShown(on, animate = true) {
      const scene = this.scene, to = on ? 1 : 0, from = this.cardAlpha === undefined ? 1 : this.cardAlpha;
      if (this.cardRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.cardRun);
      this.cardRun = null;
      const pose = v => {
        this.cardAlpha = v;
        this.card.setShown(v);
        this.stamp.setAlpha(v);
        if (this.stamp.setVisible) this.stamp.setVisible(v > 0);
      };
      if (!animate || from === to || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { pose(to); return; }
      const run = this.cardRun = { t: 0 };
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: MORPH_MS,
        ease: 'Linear',
        onUpdate: () => pose(from + (to - from) * PANEL_EASE(run.t)),
        onComplete: () => {
          if (this.cardRun === run) this.cardRun = null;
          pose(to);
        },
      });
    }

    /** The heading tab over the footer button: `text` slides it up from behind the footer line ('' slides it back down). o.dot: a colour for the dot on its left. */
    setHeading(text, animate = true, o = {}) {
      text = String(text || '');
      if (text) { this.headingSpec = text; this.headingDotColor = o.dot || null; this.headingText.setText(text); this.drawHeading(); }
      const target = text ? 1 : 0, scene = this.scene;
      if (this.headingRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.headingRun);
      this.headingRun = null;
      const from = this.headingT;
      const pose = t => { this.headingT = t; this.heading.setVisible(t > 0); this.placeHeading(); };
      if (!animate || from === target || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { pose(target); return; }
      const run = this.headingRun = { t: 0 };
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: HEADING_MS,
        ease: 'Linear',
        onUpdate: () => pose(from + (target - from) * PANEL_EASE(run.t)),
        onComplete: () => {
          if (this.headingRun === run) this.headingRun = null;
          pose(target);
        },
      });
    }

    /**
     * New words (and dot colour) for the heading tab while it is up, eased: the words and dot fade out, change, and fade back in over
     * HEADING_SWAP_MS, half each way (Ask Giddy's Online / Offline, Tokin Dec 23). Instant while the tab is down or Motion effects are off.
     */
    retitleHeading(text, o = {}) {
      text = String(text || '');
      if (!text || (text === this.headingSpec && (o.dot || null) === this.headingDotColor)) return;
      const scene = this.scene, parts = [this.headingText, this.headingDot].filter(p => p && p.setAlpha);
      const apply = () => { this.headingSpec = text; this.headingDotColor = o.dot || null; this.headingText.setText(text); this.drawHeading(); };
      if (this.retitleRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.retitleRun);
      if (!(this.headingT > 0) || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { this.retitleRun = null; apply(); parts.forEach(p => p.setAlpha(1)); return; }
      const run = this.retitleRun = { t: 0, swapped: false };
      const at = t => { if (t >= 0.5 && !run.swapped) { run.swapped = true; apply(); } const a = PANEL_EASE(t < 0.5 ? 1 - 2 * t : 2 * t - 1); parts.forEach(p => p.setAlpha(a)); };
      scene.tweens.add({ targets: run, t: 1, duration: HEADING_SWAP_MS, ease: 'Linear', onUpdate: () => at(run.t), onComplete: () => { at(1); if (this.retitleRun === run) this.retitleRun = null; } });
    }

    /** The tab's shape around its own top-left corner: its size follows the heading's text. */
    drawHeading() {
      const g = this.headingShape, tk = this.tokens, u = px => this.u(px);
      if (!g || !g.clear || !tk) return;
      this.headingText.setFontSize(u(HEADING_PX) + 'px').setColor(tk.ink);
      const tw = typeof this.headingText.width === 'number' ? this.headingText.width : u(80), th = typeof this.headingText.height === 'number' ? this.headingText.height : u(18);
      // The words sit in the middle of the tab; a dot sits on its own in the left-hand margin, centred there (Tokin, Dec 23: "put the online offline
      // status text in the centre and move the dot over right on the left space"). The margins grow by the dot's room on both sides so the words stay centred.
      const dot = this.headingDotColor, mx = u(HEADING_PAD.x) + (dot ? (u(DOT_PX) + u(DOT_GAP_PX)) / 2 : 0);
      const w = tw + 2 * mx, h = th + u(HEADING_PAD.top) + u(HEADING_PAD.bottom), r = u(HEADING_RADIUS_PX), bw = u(BORDER_PX);
      this.headingSize = { w, h };
      const radius = { tl: r, tr: r, bl: 0, br: 0 };
      g.clear().fillStyle(hexNum(tk.line), 1).fillRoundedRect(-w / 2, 0, w, h + bw, radius);   // the border, as a slightly bigger shape behind
      g.fillStyle(hexNum(tk.card), 1).fillRoundedRect(-w / 2 + bw, bw, w - 2 * bw, h + bw, { tl: Math.max(0, r - bw), tr: Math.max(0, r - bw), bl: 0, br: 0 });
      this.headingText.setPosition(0, u(HEADING_PAD.top));   // the words centred on the tab
      if (this.headingDot.clear) {
        this.headingDot.clear();
        if (dot) this.headingDot.fillStyle(hexNum(dot), 1).fillCircle(-w / 2 + mx / 2, u(HEADING_PAD.top) + th / 2, u(DOT_PX) / 2);   // the middle of the left margin
      }
      this.placeHeading();
    }

    /** Up (headingT 1): its bottom on the footer line, over the button; down (0): all of it behind the footer. */
    placeHeading() {
      const g = this.g, size = this.headingSize;
      if (!size || !this.btn) return;
      const footTop = g.H - g.footH, up = footTop - size.h, down = footTop + this.u(4);
      this.heading.setPosition(this.btn.x + this.btn.w / 2, down + (up - down) * PANEL_EASE(this.headingT));
    }

    /** Say which screen this one was opened from (by name), or a function that steps back inside the screen, or null: the arrow in the header shows only while there is one. */
    setReturn(name) { this.returnTo = name || null; this.drawUp(); }

    /** The header's back arrow, a left-pointing arrow in the theme's accent (gold in Blinko Legacy), or nothing. */
    drawUp() {
      const on = !!this.returnTo, g = this.upShape;
      g.setVisible(on); this.upHit.setVisible(on);
      if (!on || !g.clear || !this.arrow) return;
      const tk = this.tokens || GB.Tokens.current(this.scene), c = hexNum(tk.legacy ? tk.line : tk.acc), { x, y, s } = this.arrow, h = s * 0.42;
      g.clear().lineStyle(this.u(3), c, 1);
      g.beginPath().moveTo(x + s / 2, y).lineTo(x - s / 2, y).strokePath();                                     // the shaft
      g.beginPath().moveTo(x - s / 2 + h, y - h).lineTo(x - s / 2, y).lineTo(x - s / 2 + h, y + h).strokePath(); // the head
    }

    // ---- content -------------------------------------------------------------------------------------------------------------------------------------

    /** Put a screen in this drawer (its pieces go in the scrolling body); the drawer it replaces, if any, is released. */
    attach(screen) {
      if (this.screen && this.screen !== screen) {
        this.scrolls.set(this.screen, this.scroll);
        this.body.remove(this.screen.layer);
        if (this.screen.isOpen) this.screen.isOpen = false;
        this.screen.release();
      }
      if (this.screen !== screen) {
        this.screen = screen;
        this.body.add(screen.layer);
        this.scroll = this.scrolls.get(screen) || 0;
      }
      this.setFoot(screen.footer || null);
      this.shiftBody(0, false);
      this.footWatch = null;
      if (this.compactT) this.setCompact(false, false); else this.setCardShown(true, false);
      this.layout();
      this.root.setVisible(true);
      screen.tk = this.tokens; screen.cw = this.g.cw; screen.unit = this.upp;
      this.title.setText(screen.title || '');
      this.setHeading('', this.isOpen || this.p > 0);   // a heading tab belongs to the screen that raised it: down when another screen takes the drawer
    }

    /** The screen drew itself again (or for the first time): work out how far it scrolls and keep the scroll position inside it. */
    contentChanged() {
      const s = this.screen, g = this.g;
      this.contentH = s ? s.contentHeight() : 0;
      this.maxScroll = Math.max(0, this.contentH + 2 * g.pad - g.viewH);
      this.scrollTo(this.scroll);
      if (s) s.layer.x = g.x0;
    }

    scrollTo(v) {
      this.scroll = clamp(v, 0, this.maxScroll || 0);
      if (this.screen) { this.screen.layer.y = this.g.pad - this.scroll + (this.shift || 0); this.scrolls.set(this.screen, this.scroll); }
    }

    /**
     * Move the body's pieces down by `dy` units on top of the scroll (0 = back where they belong), sliding in SHIFT_MS on the core curve and back the
     * same way; instant with Motion effects off. Ask Giddy uses it to bring Asking... into view above an iPhone's keyboard when the chat is empty.
     */
    shiftBody(dy, animate = true) {
      const scene = this.scene, from = this.shift || 0;
      if (this.shiftRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.shiftRun);
      this.shiftRun = null;
      const pose = v => { this.shift = v; this.scrollTo(this.scroll); };
      if (!animate || from === dy || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { pose(dy); return; }
      const run = this.shiftRun = { t: 0 };
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: SHIFT_MS,
        ease: 'Linear',
        onUpdate: () => pose(from + (dy - from) * PANEL_EASE(run.t)),
        onComplete: () => {
          if (this.shiftRun === run) this.shiftRun = null;
          pose(dy);
        },
      });
    }

    wheel(dy) { if (this.isOpen && this.maxScroll > 0) this.scrollTo(this.scroll + dy); }

    // ---- opening and closing ---------------------------------------------------------------------------------------------------------------------------

    /** Move the panel (and the shade, which follows it unless told otherwise) to these progress values and place everything that depends on them. */
    setProgress(p, sp = p) {
      const W = this.g.W, left = this.side === 'left';
      this.p = p; this.sp = sp;
      this.panel.x = left ? W * (p - 1) : GB.CONFIG.width - W * p;
      this.shade.setFillStyle(0x000000, SHADE_ALPHA * sp);
      if (this.maskShape) this.maskShape.setPosition(this.panel.x, this.panel.y);
      const edge = left ? this.panel.x + W : this.panel.x, tw = this.u(TAB_W_PX), hw = this.u(TAB_HIT_PX), cy = GB.View.centerY();
      this.tab.setPosition(left ? edge + tw / 2 : edge - tw / 2, cy);
      this.tabHit.setPosition(left ? edge + hw / 2 : edge - hw / 2, cy);
      if (this.footWatch) this.footWatch();   // a page element laid over the footer (Ask Giddy's text box) moves with the drawer
    }

    /**
     * The pull tab, as in the core note / Trip Sheet: a 7 x 150 px strip in --gz, rounded 6 px on its two corners away from the screen edge, with a 1 px ring
     * of --gzt (the theme's dark tint) at 55%. Drawn around its own centre; setProgress places it.
     */
    drawTab() {
      const g = this.tab, tk = this.tokens, u = px => this.u(px);
      if (!g || !tk || !g.clear) return;
      const w = u(TAB_W_PX), h = Math.min(u(TAB_H_PX), this.g.H * TAB_MAX_FRACTION), r = u(TAB_RADIUS_PX), left = this.side === 'left';   // never more than a fifth of the screen's height: on a small or zoomed screen 150 px was a huge bar
      const radius = left ? { tl: 0, bl: 0, tr: r, br: r } : { tl: r, bl: r, tr: 0, br: 0 };
      g.clear();
      g.fillStyle(hexNum(tk.gz), 1).fillRoundedRect(-w / 2, -h / 2, w, h, radius);
      g.lineStyle(u(1), hexNum(tk.gzt), TAB_RING_ALPHA).strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    }

    /** Move the tab's opacity to `target` over 0.3 s on the `ease` curve (instant with Motion effects off, or when the tab is not showing). */
    fadeTab(target) {
      const scene = this.scene, tab = this.tab;
      if (this.tabTarget === target) return;
      const from = this.tabTarget === undefined ? target : tab.alpha;
      this.tabTarget = target;
      if (this.tabRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.tabRun);
      this.tabRun = null;
      if (from === target || !tab.visible || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { tab.setAlpha(target); return; }
      const run = this.tabRun = { t: 0 };
      scene.tweens.add({
        targets: run, t: 1, duration: TAB_FADE_MS, ease: 'Linear',
        onUpdate: () => tab.setAlpha(from + (target - from) * SHADE_EASE(run.t)),
        onComplete: () => { if (this.tabRun === run) this.tabRun = null; tab.setAlpha(target); },
      });
    }

    /** Animate to open (1) or away (0) on the core curve; `done` runs on arrival. Instant with Motion effects off. */
    slideTo(target, done) {
      const scene = this.scene;
      if (this.run && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.run);
      this.run = null;
      const p0 = this.p, s0 = this.sp;
      const finish = () => { this.run = null; this.setProgress(target, target); if (target === 0 && !this.isOpen) this.hide(); if (done) done(); };
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add || (p0 === target && s0 === target)) { finish(); return; }
      const dp = OPEN_MS * Math.max(MIN_FRACTION, Math.abs(target - p0)), ds = SHADE_MS * Math.max(MIN_FRACTION, Math.abs(target - s0)), total = Math.max(dp, ds);
      const run = this.run = { t: 0 };
      scene.tweens.add({
        targets: run, t: 1, duration: total, ease: 'Linear',
        onUpdate: () => { const ms = run.t * total; this.setProgress(p0 + (target - p0) * PANEL_EASE(Math.min(1, ms / dp)), s0 + (target - s0) * SHADE_EASE(Math.min(1, ms / ds))); },
        onComplete: () => { if (this.run === run) finish(); },
      });
    }

    /** Called by the screen once it is attached and drawn. Slides in unless a finger is already dragging it. */
    present() { this.root.setVisible(true); this.slideTo(1); }

    close() {
      const s = this.screen;
      if (!this.isOpen && this.p === 0) return;
      this.isOpen = false;
      this.dragging = false; this.touch = null;
      if (s) { s.stopSweep(); if (s.isOpen) { s.isOpen = false; if (s.onClose) s.onClose(); } }
      this.slideTo(0);
    }

    /** Fully away: hide it (so nothing can tap it), and let the screen drop its pieces. */
    hide() {
      this.root.setVisible(false);
      this.setHeading('', false);
      this.setReturn(null);
      if (this.screen) this.screen.release();
    }

    get engaged() { return this.isOpen || this.p > 0 || this.sp > 0; }

    // ---- fingers ------------------------------------------------------------------------------------------------------------------------------------

    down(p) {
      this.touch = null; this.pageTouch = false;
      this.flingV = 0;   // a finger on a scrolling list stops it, as on a phone
      if (!this.isOpen || this.run || this.dragging) return;
      const x = this.scene.toGame(p.x), y = this.scene.toGameY(p.y), g = this.g;
      const inBody = y >= this.panel.y + g.viewTop && y <= this.panel.y + g.viewTop + g.viewH;
      const s = this.screen, own = s && s.swipeToClose === false;   // a screen that turns pages with sideways swipes (Help) keeps them
      if (own && inBody && s.swipeStart) { s.swipeStart(x); this.pageTouch = true; }
      // A control keeps a plain tap (it acts on release, only if the finger stayed put), so a drag may start anywhere, on a control too, as in
      // Trip Sheet: sideways toward the edge closes, up and down scrolls. A screen that turns pages with sideways swipes (Help) keeps them in its body.
      this.touch = { x, y, t: Date.now(), mode: null, noSwipe: own && inBody, inBody, scroll0: this.scroll, samples: [] };
    }

    move(p) {
      const t = this.touch;
      if (!t || !p.isDown) return;
      const x = this.scene.toGame(p.x), y = this.scene.toGameY(p.y), dx = x - t.x, dy = y - t.y, start = this.u(START_PX);
      if (!t.mode) {
        if (Math.abs(dx) < start && Math.abs(dy) < start) return;
        const toward = this.side === 'left' ? dx < 0 : dx > 0;   // toward the drawer's own edge
        if (toward && !t.noSwipe && Math.abs(dx) > Math.abs(dy) * 1.2) { t.mode = 'swipe'; this.dragging = true; if (this.screen) this.screen.stopSweep(); }
        else if (Math.abs(dy) >= Math.abs(dx) && t.inBody && this.maxScroll > 0) t.mode = 'scroll';
        else { t.mode = 'none'; return; }
        t.x = x; t.y = y; t.scroll0 = this.scroll;   // the drag starts from where the finger is now, so nothing jumps by the 8 px it took to tell (as Trip Sheet)
        t.samples = [[Date.now(), t.mode === 'scroll' ? y : x]];
        return;
      }
      const now = Date.now();
      if (t.mode === 'scroll') {
        this.scrollTo(t.scroll0 - (y - t.y));
        t.samples.push([now, y]);
        while (t.samples.length > 2 && now - t.samples[0][0] > FLING_WINDOW_MS) t.samples.shift();
        return;
      }
      if (t.mode !== 'swipe') return;
      const dist = Math.max(0, this.side === 'left' ? -(x - t.x) : x - t.x);
      t.samples.push([now, x]);
      if (t.samples.length > 8) t.samples.shift();
      this.setProgress(clamp(1 - dist / this.g.W, 0, 1));   // follows the finger exactly; the shade fades with it
    }

    /** The list keeps the finger's speed when it lifts (game units per ms, positive = scrolling down the list). */
    fling(samples) {
      const a = samples[0], b = samples[samples.length - 1];
      if (!a || !b || b[0] - a[0] <= 0 || Date.now() - b[0] > FLING_WINDOW_MS) return;   // the finger had stopped before it lifted: the list stays
      this.flingV = -(b[1] - a[1]) / (b[0] - a[0]);
    }

    /** One frame of a fling: move on, slow down, stop at either end or when slow. Called every frame with the time since the last one. */
    stepFling(ms) {
      if (!this.flingV) return;
      if (!this.isOpen || !(ms > 0)) { this.flingV = 0; return; }
      const before = this.scroll;
      this.scrollTo(this.scroll + this.flingV * ms);
      this.flingV *= Math.pow(FLING_DECAY, ms);
      if (this.scroll === before || Math.abs(this.flingV) < this.u(FLING_STOP)) this.flingV = 0;
    }

    up(p) {
      if (this.pageTouch) { this.pageTouch = false; if (this.screen && this.screen.swipeEnd) this.screen.swipeEnd(this.scene.toGame(p.x)); }
      const t = this.touch;
      this.touch = null;
      if (t && t.mode === 'scroll') { this.fling(t.samples); return; }
      if (!t || t.mode !== 'swipe') return;
      this.dragging = false;
      this.finishDrag(0, t.samples);
    }

    /**
     * A drag ended: `want` = 1 if the finger was opening it, 0 if it was closing it (that is where it goes if the drag was far enough or a flick);
     * otherwise it springs back to where it was.
     */
    finishDrag(want, samples, from = want ? 0 : 1) {
      const k = 1 / this.upp, W = this.g.W, moved = Math.abs(this.p - from) * W * k;   // pixels travelled
      const first = samples[0] || [0, 0], last = samples[samples.length - 1] || [0, 0];
      const ms = Math.max(1, last[0] - first[0]), speed = Math.abs(last[1] - first[1]) * k / ms;
      const far = moved > Math.min(CLOSE_PX, W * k * CLOSE_FRACTION), flick = moved > FLICK_PX && speed > FLICK_PX_PER_MS;
      const go = far || flick ? want : from;   // otherwise it springs back
      if (go) { this.isOpen = true; this.slideTo(1); } else this.close();
    }
  }

  // ---- the two drawers and the tabs --------------------------------------------------------------------------------------------------------------------

  class Drawers {
    constructor(scene) {
      this.scene = scene;
      this.left = new Drawer(scene, 'left', this);
      this.right = new Drawer(scene, 'right', this);
      this.tabDrag = null;
      this.consumed = false;
    }

    get list() { return [this.left, this.right]; }
    /** Is any drawer open (or being opened)? */
    get open() { return this.left.isOpen || this.right.isOpen; }
    /** A drawer is open, moving, or a finger is on a pull tab: the game behind pays no attention to touches. */
    get engaged() { return this.left.engaged || this.right.engaged || !!this.tabDrag; }
    other(d) { return d === this.left ? this.right : this.left; }

    /** Opening one closes the other. */
    closeOthers(d) { const o = this.other(d); if (o.engaged) o.close(); }

    /** Tabs show on the home screen (and while paused), never while a round is live or another screen has the stage. */
    tabsAllowed() {
      const s = this.scene;
      // While the home screen swings like a door (card collection) the picture of the home screen that swings already has both tabs in it (they were
      // on screen when it was taken), so the live ones step aside for the swing, with no blink; they are hidden while the collection is open.
      return s.state === 'menu' && !s.doorMoving && !(s.cardBook && s.cardBook.isOpen) && !s.introActive;
    }

    /** Has the player hidden this drawer's pull tab (Settings > Show side tabs: 0 none, the default, 1 left, 2 right, 3 both)? A drawer that is open keeps its tab. */
    tabHidden(d) {
      const s = this.scene.settings, v = s && typeof s.showTabs === 'number' ? s.showTabs : 0;
      return !(v === 3 || (v === 1 && d.side === 'left') || (v === 2 && d.side === 'right'));
    }

    /** Tabs may be touched: shown, and the door is not opening, closing or about to. */
    tabsLive() { const s = this.scene; return this.tabsAllowed() && !s.cardsOpening && !s.doorMoving; }

    /** Every frame (ms = time since the last one): the pull tabs, and a list still scrolling after the finger lifted. */
    update(ms) {
      const sc = this.scene;
      this.list.forEach(d => d.stepFling(ms));
      if (
        sc.pendingIconPop &&
        sc.state === 'menu' &&
        !this.list.some(d => d.engaged) &&
        !sc.doorMoving &&
        !sc.introActive &&
        sc.menu &&
        sc.menu.popIcons
      ) {
        sc.pendingIconPop = false;
        sc.menu.popIcons();
      }
      const allowed = this.tabsAllowed(), live = this.tabsLive(), drag = this.tabDrag && this.tabDrag.drawer;
      this.list.forEach(d => {
        const open = d.isOpen || d.p > 0, show = open ? true : allowed && !this.tabHidden(d);   // the other side's drawer being open does not hide this tab
        const target = open || drag === d ? 1 : TAB_REST_ALPHA;   // solid only while its own drawer is open or being dragged
        d.tab.setVisible(show);
        d.tabHit.setVisible(show && (open || live));
        if (show) d.fadeTab(target);
        else {
          d.tabTarget = target;
          if (d.tabRun && d.scene.tweens && d.scene.tweens.killTweensOf) d.scene.tweens.killTweensOf(d.tabRun);
          d.tabRun = null;
          d.tab.setAlpha(target);
        }
      });
    }

    /** The menu look changed: every drawer takes the new colours, and the screen in an open one draws itself again. */
    recolour() { this.list.forEach(d => { if (!d.g.W) return; d.paint(); if (d.screen) { d.screen.tk = d.tokens; if (d.isOpen) d.screen.render(); } }); }

    relayout() { this.list.forEach(d => { if (d.g.W) { const wider = d.layout(); if (wider && d.isOpen && d.screen) d.screen.render(); } }); }

    // ---- touches (called by the scene) -----------------------------------------------------------------------------------------------------------------

    /** A finger went down. True if the drawers keep it (the game ignores it). */
    pointerDown(p) {
      this.consumed = this.engaged;
      if (!this.consumed) return false;
      this.list.forEach(d => d.down(p));
      return true;
    }

    pointerMove(p) {
      const t = this.tabDrag;
      if (t) {
        const d = t.drawer, x = this.scene.toGame(p.x), inward = (d.side === 'left' ? x - t.x0 : t.x0 - x), W = d.g.W;
        if (!t.moved) {
          if (Math.abs(inward) <= d.u(TAP_PX)) return true;
          t.moved = true; t.x0 = x; t.samples = [[Date.now(), x]];   // from here on, with no jump by the few px it took to tell a drag from a tap
          return true;
        }
        t.samples.push([Date.now(), x]); if (t.samples.length > 8) t.samples.shift();
        d.setProgress(clamp(t.p0 + inward / W, 0, 1));
        return true;
      }
      if (!this.consumed) return false;
      this.list.forEach(d => d.move(p));
      return true;
    }

    pointerUp(p) {
      const t = this.tabDrag;
      if (t) {
        this.tabDrag = null;
        const d = t.drawer;
        d.dragging = false;
        if (!t.moved) { if (t.wasOpen) d.close(); else { d.isOpen = true; d.slideTo(1); } }   // a tap (however long) toggles
        else if (d.p > t.p0) { d.isOpen = true; d.finishDrag(1, t.samples, t.p0); }
        else if (d.p < t.p0) { d.finishDrag(0, t.samples, t.p0); }
        else if (t.p0 === 0) d.close();   // dragged and brought back to the edge: it stays shut
        else d.slideTo(t.p0);
        this.consumed = false;
        return true;
      }
      if (!this.consumed) return false;
      this.consumed = false;
      this.list.forEach(d => d.up(p));
      return true;
    }

    wheel(dy) { this.list.forEach(d => d.wheel(dy)); }
    escape() { this.list.forEach(d => { if (d.isOpen) d.close(); }); }

    /** The tab's own pointer-down: a tap opens/closes it, a drag pulls it. */
    tabDown(d, p) {
      if (this.tabDrag || !(d.isOpen || d.p > 0 || this.tabsLive())) return;   // (pulling the other side's tab closes the open one: opening one closes the other)
      const scene = this.scene, x = scene.toGame(p.x), wasOpen = d.isOpen && d.p >= 0.5;
      if (!d.isOpen && d.p === 0) {
        if (!scene.beginDrawer || !scene.beginDrawer(d.side)) return;   // opens the drawer's content, at rest at the edge (the finger moves it from there)
        d.isOpen = true;
      }
      d.dragging = true;
      if (d.run && scene.tweens && scene.tweens.killTweensOf) { scene.tweens.killTweensOf(d.run); d.run = null; }
      this.tabDrag = { drawer: d, x0: x, p0: d.p, wasOpen, t0: Date.now(), moved: false, samples: [[Date.now(), x]] };
    }

  }

  // ---- small drawing helpers the screens share (cards, chips, messages) -----------------------------------------------------------------------------------

  /** A card (--card fill, 2 px --line border, radius 12) at x, y (top-left) of size w x h, drawn into `g`. */
  function drawCard(scene, g, tk, u, x, y, w, h, fill) {
    g.fillStyle(hexNum(fill || tk.card), 1).fillRoundedRect(x, y, w, h, u(12));
    g.lineStyle(u(2), hexNum(tk.line), 1).strokeRoundedRect(x + u(1), y + u(1), w - u(2), h - u(2), u(12));
    return g;
  }

  GB.Drawer = Drawer;
  GB.Drawers = Drawers;
  GB.Drawer.bezier = bezier;
  GB.Drawer.ease = PANEL_EASE;
  GB.Drawer.drawCard = drawCard;
  GB.Drawer.FONT = FONT;
  GB.Drawer.SPEC = { FLING_DECAY, TAB_REST_ALPHA, OPEN_MS, SHADE_MS, SHADE_ALPHA, MAX_PX, WIDTH_FRACTION, BORDER_PX, PAD_PX, TAB_W_PX, TAB_H_PX, CLOSE_PX, CLOSE_FRACTION, FLICK_PX, FLICK_PX_PER_MS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
