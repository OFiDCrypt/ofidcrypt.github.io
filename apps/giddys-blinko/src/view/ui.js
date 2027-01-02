/**
 * Shared interface pieces: sharp text, the predetermined button styles and the Button class.
 * Every screen (menu, card collection, ...) builds its buttons from here so they always match.
 */
(function (GB) {
  'use strict';

  /** The predetermined styles. Change a look here and every button follows. */
  GB.UI = {
    buttons: {
      // Filled in the character's colour (START, BACK).
      primary: { w: 190, h: 52, font: '28px', color: '#ffffff', stroke: '#000000', strokeWidth: 3, texture: 'ui/pill-solid', tinted: true },
      // Dark with a gold edge (CARDS).
      // Small, for rows inside screens (ON / OFF switches).
      small: { w: 76, h: 36, font: '16px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      // Tabs and filter chips (leaderboard).
      tab: { w: 150, h: 34, font: '15px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      chip: { w: 96, h: 28, font: '13px', color: '#ffffff', stroke: '#000000', strokeWidth: 2, texture: 'ui/pill-solid', tinted: true },
      secondary: { w: 230, h: 50, font: '21px', color: '#ffe9a8', stroke: '#2a1a00', strokeWidth: 3, texture: 'ui/pill-dark', tinted: false },
    },
    iconSize: { w: 24, h: 32 },
  };

  /**
   * A rectangle that covers the whole visible picture however tall the screen is (the playfield plus any extra height above it), even when the panel it belongs to is lifted to the middle of a tall picture.
   * Use it for dimmers and full-screen panels instead of a 360 x 640 rectangle.
   */
  function coverRect(scene, color, alpha) {
    const { width, height, view } = GB.CONFIG;
    return scene.add.rectangle(width / 2, height / 2, width, height + 2 * view.maxExtra, color, alpha);   // reaches past the top and bottom, so a panel lifted by GB.View.shift() still covers the picture
  }

  const FIT_MIN_SCALE = 0.72;   // a button label shrinks at most to this fraction of its size before it is cut

  /**
   * Keep one line of text inside `maxW` (the text's own units), on any screen width. Does nothing when it already fits.
   *   mode 'cut':    shortened with an ellipsis (lists, such as leaderboard names);
   *   mode 'scroll': (button labels) shrinks to fit, down to FIT_MIN_SCALE of its size, and is cut with an ellipsis only if still too long.
   *                  With Motion effects off it is cut instead. The text keeps its origin: a centred label scrolls in the same centred space.
   * Call again after setText. Returns the text.
   */
  function fit(scene, t, maxW, { mode = 'cut' } = {}) {
    if (!t || typeof t.width !== 'number' || !(maxW > 0)) return t;
    if (t._fit) { t._fit.stop(); t._fit = null; if (t.setCrop) t.setCrop(); t.x = t._fitX; }
    if (mode === 'scroll') t.setScale(GB.clamp(maxW / t.width, FIT_MIN_SCALE, 1));   // measured again each time, so a shorter label grows back (a label that slid under a crop came out huge and clipped on sharp phone screens)
    const sc = mode === 'scroll' ? t.scaleX : 1;
    if (t.width * sc <= maxW) return t;
    const limit = maxW / sc;   // the cut works in the text's own units
    const full = String(t.text);
    let lo = 0, hi = full.length;
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); t.setText(full.slice(0, mid).trimEnd() + '\u2026'); if (t.width <= limit) lo = mid; else hi = mid - 1; }
    t.setText(full.slice(0, lo).trimEnd() + '\u2026');
    return t;
  }

  /** Copy text to the clipboard: resolves once copied, rejects where the browser refuses (no clipboard, not a secure page, no tap). */
  function copyText(text) {
    const nav = globalThis.navigator;
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      try { return Promise.resolve(nav.clipboard.writeText(String(text))); } catch (e) { return Promise.reject(e); }   // called straight from the tap, so the browser allows it
    }
    return Promise.reject(new Error('no clipboard'));
  }

  GB.ui = {
    coverRect,
    fit,
    copyText,
    /** Text that stays sharp when the canvas is drawn at a higher resolution than the game's own units. Sans-serif unless the style says otherwise. */
    text(scene, x, y, message, style) {
      const say = GB.say;   // on a computer (src/desktopPlay.js): touch words read as computer words ("Tap the sky" -> "Click the sky"); phones: none
      const t = scene.add.text(x, y, say ? say(message) : message, Object.assign({ resolution: GB.RES || 1, fontFamily: 'sans-serif' }, style));
      if (say && t && typeof t.setText === 'function') { const set = t.setText.bind(t); t.setText = v => set(say(v)); }   // and every later change
      return t;
    },

    /**
     * Page dots drawn as shapes, not as the text characters (the filled and hollow dot characters come from different fonts on iPhone and
     * Android and end up different sizes). The chosen page is a solid dot, the others are rings, all the same size on every device.
     * Returns { parts, set(index) }: add `parts` to a container, call set() when the page changes.
     */
    dots(scene, x, y, count, { radius = 6, gap = 20, color = 0xffffff } = {}) {
      // Pictures of a dot and a ring drawn big (128 px) and shrunk, like the portrait ring, so the edges stay smooth and sharp on any screen.
      const parts = [];
      for (let i = 0; i < count; i++) {
        parts.push(scene.add.image(x + (i - (count - 1) / 2) * gap, y, 'ui/dot-ring').setDisplaySize(radius * 2, radius * 2).setTint(color));
      }
      const set = index => parts.forEach((d, i) => d.setTexture(i === index ? 'ui/dot-solid' : 'ui/dot-ring'));
      set(0);
      return { parts, set };
    },

    /**
     * The small round "?" that explains the line beside it: the look of Trip Sheet's `.rvq` button (a 26 px ring, 2 px --line border, no fill, a
     * heavy 13 px "?" in --ink), drawn at `size` and coloured from the Liquidity tokens passed to paint() (the chosen theme or menu look), not
     * Trip Sheet's own colours. Shared: any screen or partner app can use it. Returns { parts, paint(tokens), setPosition(x, y), setVisible(on) }.
     */
    infoButton(scene, x, y, { size = 26, onClick } = {}) {
      const ring = scene.add.graphics(), k = size / 26;
      const mark = GB.ui.text(scene, x, y, '?', { fontSize: `${Math.round(13 * k)}px`, fontStyle: '900', color: '#ffffff', align: 'center' }).setOrigin(0.5);
      const hit = scene.add.rectangle(x, y, Math.max(size, 32), Math.max(size, 32), 0xffffff, 0.001).setInteractive({ useHandCursor: true });   // a finger-sized touch area round the small ring
      const self = { parts: [ring, mark, hit], x, y, tokens: null };
      const draw = () => {
        const tk = self.tokens || { line: '#c9bdf0', ink: '#ffffff' };
        ring.clear();
        ring.lineStyle(Math.max(1.5, 2 * k), GB.Tokens.num(tk.line), 1).strokeCircle(self.x, self.y, size / 2 - k);
        mark.setColor(tk.ink);
      };
      self.paint = tokens => { self.tokens = tokens; draw(); return self; };
      self.setPosition = (nx, ny) => { self.x = nx; self.y = ny; mark.setPosition(nx, ny); hit.setPosition(nx, ny); draw(); return self; };
      self.setVisible = on => { self.parts.forEach(o => o.setVisible(on)); return self; };
      hit.on('pointerdown', () => { if (!mark.visible || mark.alpha < 0.1) return; if (scene.sfx) scene.sfx.click(); if (onClick) onClick(); });   // a faded or hidden ? doesn't answer
      draw();
      return self;
    },

    /** '#d81b9a' -> 0xd81b9a */
    /**
     * Ask Giddy's chat icon, a speech bubble with the three dots of someone typing, drawn into graphics `g` around (cx, cy) and `size` wide:
     * the Help menu's Chat with Giddy tile and the drawer's purple CHAT button share it. fill / dots: colours (numbers).
     */
    /**
     * Trip Sheet's two-arrow refresh icon into g (a 24-unit drawing: two arcs round the middle, each ending in an arrowhead), at scale k, centred on
     * (0, 0) so it can turn on the spot. One drawing for every place that shows it: the footer card's update arrows and the CARDS button's loading spinner.
     */
    refreshArrows(g, color, k, stroke) {
      const p = (x, y) => [(x - 12) * k, (y - 12) * k], line = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(...p(x, y)) : g.moveTo(...p(x, y)))); g.strokePath(); };
      const deg = d => (d * Math.PI) / 180;
      g.clear().lineStyle(stroke, color, 1);
      line([[23, 4], [23, 10], [17, 10]]);
      line([[1, 20], [1, 14], [7, 14]]);
      g.beginPath(); g.arc(0, 0, 9 * k, deg(199.5), deg(315), false); g.strokePath();
      line([[18.36, 5.64], [23, 10]]);
      g.beginPath(); g.arc(0, 0, 9 * k, deg(135), deg(19.5), true); g.strokePath();
      line([[1, 14], [5.64, 18.36]]);
      return g;
    },

    chatIcon(g, cx, cy, size, fill, dots) {
      const k = size / 32;
      g.fillStyle(fill, 1).fillRoundedRect(cx - 16 * k, cy - 12 * k, 32 * k, 22 * k, 8 * k);
      g.fillTriangle(cx - 9 * k, cy + 9 * k, cx - 1 * k, cy + 9 * k, cx - 11 * k, cy + 17 * k);   // the tail
      g.fillStyle(dots, 1);
      [-7, 0, 7].forEach(dx => g.fillCircle(cx + dx * k, cy - k, 2.4 * k));
      return g;
    },

    hex(color) { return typeof color === 'number' ? color : parseInt(String(color).replace('#', '').slice(0, 6), 16); },

    /** Draw the shared interface textures once (pills, card icon, portrait ring). */
    ensureTextures(scene) {
      if (scene.textures.exists('ui/pill-solid')) return;
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      g.lineStyle(8, 0xffffff, 1).strokeCircle(100, 100, 94);
      g.generateTexture('ui/ring', 200, 200);
      g.clear();
      // Pills are 460 x 100 so they stay sharp when shrunk. One flat colour: no darker lower half (no two-tone buttons).
      g.fillStyle(0xffffff, 1).fillRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(5, 0xffffff, 0.6).strokeRoundedRect(4, 4, 452, 92, 46);
      g.generateTexture('ui/pill-solid', 460, 100);
      g.clear();
      g.fillStyle(0x1a0f33, 0.82).fillRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(6, 0xf5c542, 1).strokeRoundedRect(4, 4, 452, 92, 46);
      g.lineStyle(2, 0xffffff, 0.25).strokeRoundedRect(12, 12, 436, 76, 38);
      g.generateTexture('ui/pill-dark', 460, 100);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(2, 2, 60, 84, 10);
      g.fillStyle(0x3a1f6e, 1).fillRoundedRect(10, 10, 44, 68, 6);
      g.fillStyle(0xf5c542, 1).fillCircle(32, 44, 12);
      g.generateTexture('ui/cardicon', 64, 88);
      g.clear();
      // Round icon buttons and their pictures (96 px, drawn big so they stay sharp)
      g.fillStyle(0x1a0f33, 0.82).fillCircle(48, 48, 44);
      g.lineStyle(5, 0xf5c542, 1).strokeCircle(48, 48, 44);
      g.generateTexture('ui/icon-bg', 96, 96);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillCircle(48, 48, 22);                       // gear: body, teeth, hole
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        g.fillCircle(48 + Math.cos(a) * 28, 48 + Math.sin(a) * 28, 8);
      }
      g.fillStyle(0x1a0f33, 1).fillCircle(48, 48, 10);
      g.generateTexture('ui/icon-gear', 96, 96);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(30, 22, 36, 34, { tl: 4, tr: 4, bl: 18, br: 18 });   // trophy: cup, handles, stem, base
      g.lineStyle(6, 0xf5c542, 1).strokeCircle(26, 34, 8).strokeCircle(70, 34, 8);
      g.fillRect(44, 54, 8, 14).fillRoundedRect(32, 68, 32, 8, 3);
      g.generateTexture('ui/icon-trophy', 96, 96);
      g.clear();
      g.fillStyle(0xf5c542, 1).fillCircle(48, 32, 17);                        // person: a head and rounded shoulders (the Account drawer's icon)
      g.fillRoundedRect(20, 56, 56, 30, { tl: 26, tr: 26, bl: 5, br: 5 });
      g.generateTexture('ui/icon-person', 96, 96);
      g.clear();
      // Padlock, the same outline style as Trip Sheet's locked colour themes: a cream (#f6e7a8) rounded body and an arched shackle, plus a keyhole dot.
      g.lineStyle(8, 0xf6e7a8, 1).strokeRoundedRect(20, 44, 56, 40, 8);
      g.beginPath(); g.moveTo(32, 44); g.lineTo(32, 30); g.arc(48, 30, 16, Math.PI, 0, false); g.lineTo(64, 44); g.strokePath();
      g.fillStyle(0xf6e7a8, 1).fillCircle(48, 64, 5);
      g.generateTexture('ui/lock', 96, 96);
      g.clear();
      // Easel for the theme store button: an A-frame with a canvas, a tray and a bright brush stroke
      g.lineStyle(7, 0xf5c542, 1);
      g.beginPath(); g.moveTo(48, 12); g.lineTo(26, 86); g.moveTo(48, 12); g.lineTo(70, 86); g.moveTo(48, 12); g.lineTo(48, 24); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(20, 24, 56, 40, 5);
      g.fillStyle(0x1a0f33, 1).fillRoundedRect(26, 30, 44, 28, 3);
      g.lineStyle(5, 0xff6aa8, 1).beginPath(); g.moveTo(31, 52); g.lineTo(44, 38); g.strokePath();
      g.lineStyle(5, 0x5dd8ff, 1).beginPath(); g.moveTo(42, 53); g.lineTo(56, 37); g.strokePath();
      g.lineStyle(5, 0x7dff9a, 1).beginPath(); g.moveTo(53, 53); g.lineTo(65, 40); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillRoundedRect(30, 66, 36, 6, 3);
      g.generateTexture('ui/icon-easel', 96, 96);
      g.clear();
      // Crane for the world builder button (Dec 29, the mock-up Madden approved): a lattice mast, the jib across the top with its peak, a hook on its cable
      g.lineStyle(5, 0xf5c542, 1);
      g.beginPath(); g.moveTo(32, 28); g.lineTo(32, 80); g.moveTo(44, 28); g.lineTo(44, 80); g.strokePath();                         // the mast's two legs
      g.lineStyle(3, 0xf5c542, 1);
      g.beginPath(); g.moveTo(32, 36); g.lineTo(44, 48); g.lineTo(32, 60); g.lineTo(44, 72); g.strokePath();                          // its cross braces
      g.fillStyle(0xf5c542, 1).fillRoundedRect(16, 24, 64, 7, 3);                                                                      // the jib
      g.lineStyle(4, 0xf5c542, 1).beginPath(); g.moveTo(22, 25); g.lineTo(38, 12); g.lineTo(74, 25); g.strokePath();                // the peak and its ties
      g.fillRoundedRect(24, 79, 28, 7, 2);                                                                                             // the base
      g.lineStyle(3, 0xf5c542, 1).beginPath(); g.moveTo(68, 31); g.lineTo(68, 54); g.strokePath();                                    // the cable
      g.beginPath(); g.arc(64, 56, 5, 0, Math.PI * 0.95, false); g.strokePath();                                                       // the hook
      g.generateTexture('ui/icon-crane', 96, 96);
      g.clear();
      // Question mark for the help button
      g.lineStyle(10, 0xf5c542, 1);
      g.beginPath(); g.arc(48, 36, 15, Math.PI, Math.PI * 0.22, false); g.lineTo(48, 56); g.lineTo(48, 60); g.strokePath();
      g.fillStyle(0xf5c542, 1).fillCircle(48, 76, 6);
      g.generateTexture('ui/icon-help', 96, 96);
      g.clear();
      g.fillStyle(0xffffff, 1).fillCircle(64, 64, 56);                        // page dots: a solid one and a ring
      g.generateTexture('ui/dot-solid', 128, 128);
      g.clear();
      g.lineStyle(12, 0xffffff, 1).strokeCircle(64, 64, 52);
      g.generateTexture('ui/dot-ring', 128, 128);
      g.clear();
      g.fillStyle(0x3a2a66, 1).fillCircle(48, 48, 46);                       // guest portrait: head and shoulders
      g.fillStyle(0xb9a9e8, 1).fillCircle(48, 38, 16).fillEllipse(48, 88, 56, 40);
      g.generateTexture('ui/avatar-guest', 96, 96);
      g.clear();
      // The slide knob: a solid purple disc with a complete gold ring and a faint inner ring, like the pill's own edge.
      g.fillStyle(0x2d1b5a, 1).fillCircle(48, 48, 44);
      g.lineStyle(6, 0xf5c542, 1).strokeCircle(48, 48, 43);
      g.lineStyle(2, 0xffffff, 0.25).strokeCircle(48, 48, 36);
      g.generateTexture('ui/knob', 96, 96);
      g.destroy();
    },
  };

  /** A rounded pill button: background, optional icon, label. Tapping the pill or the label calls onClick. */
  class Button {
    /** variant: 'primary' | 'secondary' (see GB.UI.buttons). tint: character colour for primary buttons. size: { w, h } in place of the
     *  variant's own (a button laid exactly over another of another variant, as SWAP over the collection's BACK). */
    constructor(scene, { x, y, label, variant = 'primary', tint, icon, onClick, silent = false, size = null }) {
      const s = size ? { ...GB.UI.buttons[variant], w: size.w, h: size.h } : GB.UI.buttons[variant];
      this.style = s;
      this.pill = scene.add.image(x, y, s.texture).setDisplaySize(s.w, s.h).setInteractive({ useHandCursor: true });
      if (s.tinted && tint !== undefined) this.pill.setTint(GB.ui.hex(tint));
      this.icon = icon ? scene.add.image(x - s.w / 2 + 30, y, icon).setDisplaySize(GB.UI.iconSize.w, GB.UI.iconSize.h).setAngle(-8) : null;
      this.label = GB.ui.text(scene, x + (icon ? 14 : 0), y, label, {
        fontSize: s.font, fontStyle: 'bold', color: s.color, stroke: s.stroke, strokeThickness: s.strokeWidth,
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const tap = () => { if (scene.sfx && !silent) scene.sfx.click(); if (onClick) onClick(); };   // silent: the caller decides whether a click is heard
      this.pill.on('pointerdown', tap);
      this.label.on('pointerdown', tap);
    }

    /** The pieces to add to a container, back to front. */
    get parts() { return [this.pill, this.icon, this.label].filter(Boolean); }

    setLabel(text) { this.label.setText(text); return this; }
    setTint(color) { if (this.style.tinted) this.pill.setTint(GB.ui.hex(color)); return this; }
  }

  /**
   * A round button with a picture inside (settings gear, leaderboard trophy).
   * onRelease: true acts when the finger lifts over the button (a press that began on it), not on touch-down. For a button that opens a new
   * page (the world builder's crane): Phaser runs touch-down inside the browser's touchstart, and iPhone (Safari, its in-app views, the iOS
   * web view) only lets a page open a new window from a finished tap, so it dropped the crane's new tab (Madden, Dec 30). The click sound
   * still plays on touch-down.
   */
  class IconButton {
    constructor(scene, { x, y, icon, size = 36, onClick, onRelease = false }) {
      this.bg = scene.add.image(x, y, 'ui/icon-bg').setDisplaySize(size, size).setInteractive({ useHandCursor: true });
      this.icon = scene.add.image(x, y, icon).setDisplaySize(size, size);
      let pressed = false;
      this.bg.on('pointerdown', () => { if (scene.sfx) scene.sfx.click(); if (!onRelease) { if (onClick) onClick(); return; } pressed = true; });
      if (onRelease) {
        this.bg.on('pointerup', () => { if (!pressed) return; pressed = false; if (onClick) onClick(); });
        this.bg.on('pointerupoutside', () => { pressed = false; });   // slid off before lifting: nothing opens
      }
    }

    get parts() { return [this.bg, this.icon]; }
  }

  /**
   * A "slide to open" button: a dark gold-edged track with a round knob (a pin in a slot) at its left end carrying a picture. Drag the knob to the right end to
   * trigger onClick; let go early and it springs back. The picture rolls as the knob travels and the words slide away under the button's edge. A tap anywhere on the
   * button does the same: the knob slides to the end by itself, then it opens (build 51: many players could not reach or did not like dragging it). A soft light
   * pass (the same slow diagonal glint as the card backs, drawn on the knob only) shows the button is live. slideOpen() does what a full slide does.
   */
  const TAP_PX = 10, TAP_SLIDE_MS = 260;   // a touch that moves less than TAP_PX screen pixels is a tap; the knob's run to the end on a tap
  class SlideButton {
    constructor(scene, { x, y, label, icon, onClick }) {
      const s = GB.UI.buttons.secondary, d = 40, inset = 25;
      this.scene = scene; this.onClick = onClick;
      this.x0 = x - s.w / 2 + inset; this.x1 = x + s.w / 2 - inset; this.y = y;
      this.pill = scene.add.image(x, y, s.texture).setDisplaySize(s.w, s.h).setInteractive({ useHandCursor: true });
      this.label = GB.ui
        .text(scene, x + 14, y, label, {
          fontSize: s.font,
          fontStyle: 'bold',
          color: s.color,
          stroke: s.stroke,
          strokeThickness: s.strokeWidth,
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      this.labelX = x + 14;
      this.knob = scene.add.image(this.x0, y, 'ui/knob').setDisplaySize(d, d).setInteractive({ useHandCursor: true, draggable: true });
      this.icon = icon ? scene.add.image(this.x0, y, icon).setDisplaySize(15, 20).setAngle(-8) : null;
      this.sheen = this.makeSheen(d);
      this.clipLabel(x, y, s);
      this.pressBase = [this.knob, this.icon, this.sheen].filter(Boolean).map(o => ({ o, sx: o.scaleX, sy: o.scaleY }));
      // A tap anywhere on the button (the track, the words or the knob) opens it: the knob runs to the end on its own, the same slide as a drag.
      // It acts on release, and only if the finger stayed put (TAP_PX), so a touch that slides off it never opens it. Dragging the knob still works.
      const down = (o, p) => { o.tapFrom = p ? { x: p.x, y: p.y } : null; this.tick(); };
      const up = (o, p) => { const f = o.tapFrom; o.tapFrom = null; if (f && p && Math.hypot(p.x - f.x, p.y - f.y) > TAP_PX * (GB.RES || 1)) return; this.tapOpen(); };
      [this.pill, this.label].forEach(o => { o.on('pointerdown', p => down(o, p)); o.on('pointerup', p => up(o, p)); });
      this.knob.on('pointerdown', p => { this.dragged = false; this.knob.tapFrom = p ? { x: p.x, y: p.y } : null; this.tick(); this.press(true); });
      const lift = () => { this.press(false); };
      this.knob.on('pointerup', p => { lift(); if (!this.dragged) up(this.knob, p); });
      this.knob.on('pointerupoutside', lift);
      if (scene.input && scene.input.setDraggable) scene.input.setDraggable(this.knob);
      this.knob.on('drag', (pointer, dragX) => { this.dragged = true; if (!this.opening) this.moveTo(Math.min(this.x1, Math.max(this.x0, dragX))); });
      this.knob.on('dragend', () => { lift(); if (this.dragged) this.release(); });
    }

    /**
     * The words are clipped to the inside of the button's gold edge, so as they are pushed to the right they go under the rim like a panel sliding behind a frame.
     * The clip is a rounded rectangle that is kept on top of the button wherever its container is (the home screen is lifted on tall screens and squeezes while the door swings).
     */
    clipLabel(x, y, s) {
      const scene = this.scene;
      if (!scene.make || !scene.make.graphics || !this.label.setMask) return;
      const g = scene.make.graphics({ x: 0, y: 0, add: false });
      g.fillStyle(0xffffff, 1).fillRoundedRect(x - s.w / 2 + 4, y - s.h / 2 + 4, s.w - 8, s.h - 8, (s.h - 8) / 2);
      this.clip = g;
      this.label.setMask(g.createGeometryMask());
      this.followClip = () => {
        const p = this.pill.parentContainer;
        if (!this.clip || !this.clip.scene) return;
        if (p && p.getWorldTransformMatrix) { const m = p.getWorldTransformMatrix(); this.clip.setPosition(m.tx, m.ty).setScale(m.scaleX, m.scaleY); } else this.clip.setPosition(0, 0).setScale(1, 1);
      };
      if (scene.events && scene.events.on) { scene.events.on('postupdate', this.followClip); scene.events.once('shutdown', () => scene.events.off('postupdate', this.followClip)); }
    }

    get parts() { return [this.pill, this.label, this.knob, this.sheen, this.icon].filter(Boolean); }
    setLabel(text) { this.label.setText(text); return this; }

    moveTo(px) {
      const dx = px - this.x0, p = dx / (this.x1 - this.x0);
      this.knob.x = px;
      if (this.icon) { this.icon.x = px; this.icon.setAngle(-8 + dx / 20 * 57.2958); }   // the picture rolls like a wheel: the knob is 20 units in radius, so it turns exactly as far as it travels
      if (this.sheen) this.sheen.x = px;
      this.label.x = this.labelX + dx;                                                  // the words are pushed along by the knob and slide out of sight under the button's edge
    }

    /** Let go: past four fifths of the way it opens, otherwise it springs back to the left. */
    release() {
      const done = (this.knob.x - this.x0) / (this.x1 - this.x0) >= 0.8;
      if (done) this.slideOpen(); else this.springBack();
    }

    /** The knob runs to the end, the click sounds and the action runs. If the action opens a screen it calls lock(), and the knob stays at the end until unlock(); otherwise it goes back by itself. */
    slideOpen() {
      if (this.opening) return;
      this.opening = true;
      const scene = this.scene;
      this.moveTo(this.x1);
      if (scene.sfx) { if (scene.sfx.latch) scene.sfx.latch(); else if (scene.sfx.click) scene.sfx.click(); }
      if (this.onClick) this.onClick();
      const back = () => { if (this.locked) return; this.opening = false; this.moveTo(this.x0); };
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, back); else back();
    }

    /** Keep the knob locked at the right end (the screen it opened is showing). */
    lock() { this.locked = this.opening = true; this.moveTo(this.x1); }

    /** The screen has closed: after a short beat the knob slides back to the start. */
    unlock() {
      const scene = this.scene;
      if (!this.locked) return;
      this.locked = false;
      const rest = () => { if (this.locked) return; this.opening = false; this.moveTo(this.x0); };
      if (!GB.Motion.on(scene) || !scene.tweens.addCounter) { rest(); return; }
      const from = this.knob.x;
      scene.tweens.addCounter({
        from: 0,
        to: 1,
        delay: 110,
        duration: 420,
        ease: 'Cubic.easeInOut',
        onUpdate: tw => {
          if (this.opening && !this.locked) this.moveTo(from + (this.x0 - from) * tw.getValue());
        },
        onComplete: rest,
      });
    }

    springBack() {
      const scene = this.scene, from = this.knob.x;
      if (!GB.Motion.on(scene) || !scene.tweens.addCounter) { this.moveTo(this.x0); return; }
      scene.tweens.addCounter({ from: 0, to: 1, duration: 260, ease: 'Back.easeOut', onUpdate: tw => this.moveTo(from + (this.x0 - from) * tw.getValue()), onComplete: () => this.moveTo(this.x0) });
    }

    /** A faint tap sound for a touch on the button, so it feels like it answers. */
    tick() { const sfx = this.scene.sfx; if (sfx && sfx.click) sfx.click(0.5); }

    /** The knob dips a little under a finger and springs back when it is let go. */
    press(down) {
      const scene = this.scene;
      this.pressBase.forEach(({ o, sx, sy }) => {
        if (scene.tweens) scene.tweens.killTweensOf(o);
        if (!GB.Motion.on(scene) || !scene.tweens) { o.setScale(down ? sx * 0.9 : sx, down ? sy * 0.9 : sy); return; }
        scene.tweens.add({ targets: o, scaleX: down ? sx * 0.9 : sx, scaleY: down ? sy * 0.9 : sy, duration: down ? 70 : 150, ease: down ? 'Sine.easeOut' : 'Back.easeOut' });
      });
    }

    /** True when the point (in game units, on screen) is anywhere on the button, knob included: a swipe that starts here must not change the character. */
    covers(x, y) {
      if (!this.pill.getBounds) return false;
      const b = this.pill.getBounds(), m = 6;
      return x >= b.x - m && x <= b.right + m && y >= b.y - m && y <= b.bottom + m;
    }

    /** A tap: the knob slides to the end by itself (the same slide a drag makes, wheel roll and words included), then it opens as a full slide does. */
    tapOpen() {
      const scene = this.scene;
      if (this.opening || this.tapping) return;
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.addCounter) { this.slideOpen(); return; }
      this.tapping = true;
      const from = this.knob.x;
      scene.tweens.addCounter({ from: 0, to: 1, duration: TAP_SLIDE_MS, ease: 'Cubic.easeIn', onUpdate: tw => this.moveTo(from + (this.x1 - from) * tw.getValue()),
        onComplete: () => { this.tapping = false; this.slideOpen(); } });
    }

    /** Back at the start without sound or motion (when the home screen is shown again). */
    reset() { this.opening = this.locked = this.tapping = false; if (this.scene.tweens) this.scene.tweens.killTweensOf(this.knob); this.moveTo(this.x0); }

    /** The light pass: a slim diagonal band travelling across the knob, clipped to its circle, resting for a third of each 3.4 s cycle. Needs a canvas. */
    makeSheen(d) {
      const scene = this.scene;
      if (!scene.textures || !scene.textures.createCanvas || typeof document === 'undefined' || !GB.Motion.on(scene) || !scene.tweens.addCounter) return null;
      const N = 96, name = `slidesheen/${SlideButton.serial = (SlideButton.serial || 0) + 1}`;
      const tex = scene.textures.createCanvas(name, N, N), ctx = tex.getContext();
      const draw = f => {
        ctx.clearRect(0, 0, N, N);
        if (f === null) { tex.refresh(); return; }
        ctx.save();
        ctx.beginPath(); ctx.arc(N / 2, N / 2, 42, 0, 6.283); ctx.clip();
        const c = -N * 0.4 + f * N * 1.8;   // the band's centre along the diagonal
        const gr = ctx.createLinearGradient(c - 22, c - 22, c + 22, c + 22);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,248,214,0.38)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gr; ctx.fillRect(0, 0, N, N);
        ctx.restore();
        tex.refresh();
      };
      const img = scene.add.image(this.x0, this.y, name).setDisplaySize(d, d).setBlendMode(1);   // 1 = ADD
      scene.tweens.addCounter({ from: 0, to: 1, duration: 3400, repeat: -1, onUpdate: tw => {
        if (!img.scene) return;
        const p = img.parentContainer;
        if (p && !p.visible) return;
        const v = tw.getValue();
        draw(v < 0.66 ? v / 0.66 : null);
      } });
      return img;
    }
  }

  GB.Button = Button;
  GB.SlideButton = SlideButton;
  GB.IconButton = IconButton;
})(globalThis.GBlinko = globalThis.GBlinko || {});
