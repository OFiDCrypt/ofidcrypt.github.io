/**
 * A menu screen that lives in a side drawer (settings on the right; help, theme store, leaderboard and profile on the left).
 * The drawer (drawer.js) is the shared window: header, scrolling body, footer, sliding, shade, swipe to close. A subclass only fills in the body:
 * build() returns the pieces, placed from (0, 0) at the top-left of the body (this.cw units wide) using the Liquidity UI tokens in this.tk.
 * This class owns opening and closing, drawing again when something changes (render), the small drawing helpers every screen shares
 * (say, card, chip), and the glide the things on a page make when it turns (sweep()).
 */
(function (GB) {
  'use strict';

  const TAP_SLOP = 10;   // how far (screen pixels) a finger may wander and still be a tap

  // The glide each piece makes when a page turns: 40 units in 260 ms, the next one 80 ms later.
  const GLIDE_MS = 260, GLIDE_PX = 40, FIRST_MS = 60, GAP_MS = 80;
  const { clamp01, easeOut: quadOut } = GB;

  class OverlayScreen {
    /** side: 'left' (the default) or 'right'. */
    constructor(scene, { onClose, side = 'left' }) {
      this.scene = scene;
      this.onClose = onClose;
      this.side = side;
      this.isOpen = false;
      this.drawer = scene.drawers[side];
      this.layer = scene.add.container(0, 0);   // the pieces of this screen; the drawer puts it in its scrolling body
    }

    /** The title in the drawer's header. */
    get title() { return ''; }
    /** The picture beside the title in the drawer's header: the same round icon as the home screen button that opens it ('' for none). */
    get icon() { return ''; }
    /** CSS pixels -> game units. */
    u(px) { return px * (this.unit || 1); }

    /** Subclasses return the pieces to show in the body. */
    build(_theme) { return []; }

    /** Open it: slides in from its edge (or, with slide false, waits at the edge for a finger to pull it). */
    open(theme, { slide = true } = {}) {
      this.begin(theme);
      if (slide) this.drawer.present();
    }

    /** Fill the drawer with this screen and mark it open, without moving it. */
    begin(theme) {
      this.theme = theme;
      this.stopSweep();
      this.scene.drawers.closeOthers(this.drawer);
      this.drawer.attach(this);
      this.drawer.isOpen = true;
      this.isOpen = true;
      this.back = this.drawer.backLabel;
      this.render();
    }

    /** Draw the pieces again (the data changed, a tab was chosen) without moving the drawer; the scroll position stays. */
    render() {
      this.stopSweep();
      this.layer.removeAll(true);
      this.build(this.theme).forEach(p => this.layer.add(p));
      this.drawer.contentChanged();
    }

    /** The drawer is away: drop the pieces (a closed drawer costs nothing; it is built again when opened). */
    release() { this.stopSweep(); if (!this.isOpen) this.layer.removeAll(true); }

    close() { if (this.isOpen) this.drawer.close(); }

    /** How tall the pieces are (so the body knows how far it scrolls). A screen that knows sets this.contentH. */
    contentHeight() {
      if (typeof this.contentH === 'number') return this.contentH;
      let bottom = 0;
      const list = Array.isArray(this.layer.list) ? this.layer.list : [];
      list.forEach(o => {
        const h = typeof o.displayHeight === 'number' ? o.displayHeight : typeof o.height === 'number' ? o.height : 0;
        const oy = typeof o.originY === 'number' ? o.originY : 0.5;
        if (typeof o.y === 'number') bottom = Math.max(bottom, o.y + h * (1 - oy));
      });
      return bottom;
    }

    // ---- drawing helpers (everything follows the tokens, so a theme change recolours it) -------------------------------------------------------------

    /** Text in the core font. o: size (CSS px), bold, color (a token name or a '#rrggbb'), wrap (units), align, ox/oy (origin), upper, spacing (extra line space, px). */
    say(x, y, message, o = {}) {
      const tk = this.tk || {};
      const t = GB.ui.text(this.scene, x, y, o.upper ? String(message).toUpperCase() : message, {
        fontFamily: GB.Drawer.FONT, fontSize: this.u(o.size || 16) + 'px', fontStyle: o.bold ? 'bold' : '', color: tk[o.color || 'ink'] || o.color || '#000000',
        align: o.align || 'left', lineSpacing: this.u(o.spacing === undefined ? 3 : o.spacing), wordWrap: o.wrap ? { width: o.wrap } : undefined,
      });
      return t.setOrigin(o.ox === undefined ? 0 : o.ox, o.oy === undefined ? 0 : o.oy);
    }

    /**
     * How tall a piece of text drew (a wrapped line counts all its lines), at least `min`. Every box that puts something under text places it by this,
     * never at a fixed distance, so a line that wraps on a narrow screen pushes what follows down and the box (block()) grows with it.
     */
    textH(t, min = 0) { return Math.max(min, t && typeof t.height === 'number' ? t.height : min); }

    /** A section label: 11 px, weight 800, upper case, --mut. */
    label(x, y, message) { return this.say(x, y, message, { size: 11, bold: true, color: 'mut', upper: true }); }

    /** A card: --card with a 2 px --line border, radius 12. Returns the graphics (add it to the screen before the things that sit on it). */
    card(x, y, w, h, fill) { return GB.Drawer.drawCard(this.scene, this.scene.add.graphics(), this.tk, px => this.u(px), x, y, w, h, fill); }

    /** A message longer than a line or two: a short bold first line, then the detail in regular text. Returns { parts, height }. */
    message(x, y, first, rest, width) {
      const head = this.say(x, y, first, { size: 16, bold: true, wrap: width });
      const hh = typeof head.height === 'number' ? head.height : this.u(20);
      const parts = [head];
      let bottom = y + hh;
      if (rest) {
        const body = this.say(x, bottom + this.u(4), rest, { size: 15, color: 'ink', wrap: width, spacing: 4 });
        parts.push(body);
        bottom += this.u(4) + (typeof body.height === 'number' ? body.height : this.u(40));
      }
      return { parts, height: bottom - y };
    }

    /**
     * A small button drawn from the tokens: on = filled with --acc (text --accInk), off = --tan with a 2 px --line border (text --ink).
     * Returns { parts, label, hit, setLabel(text), setOn(bool) }; the label and the touch area both react to a tap.
     */
    chip(x, y, w, h, text, { on = false, onClick, silent = false, size = 14, radius } = {}) {
      const scene = this.scene, g = scene.add.graphics(), u = px => this.u(px), r = radius === undefined ? u(10) : radius;
      const hit = scene.add.rectangle(x, y, w, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      const label = this.say(x, y, text, { size, bold: true, align: 'center', ox: 0.5, oy: 0.5, color: on ? 'accInk' : 'ink' }).setInteractive({ useHandCursor: true });
      const self = { parts: [g, hit, label], label, hit, on };
      const paint = () => {
        const tk = this.tk;
        g.clear();
        const rr = tk.legacy ? h / 2 : r;   // Blinko Legacy: round pill buttons with a gold edge
        if (tk.legacy) {
          g.fillStyle(GB.Tokens.num(self.on ? tk.acc : tk.card), self.on ? 1 : 0.9).fillRoundedRect(x - w / 2, y - h / 2, w, h, rr);
          g.lineStyle(u(2.5), GB.Tokens.num(tk.line), 1).strokeRoundedRect(x - w / 2 + u(1), y - h / 2 + u(1), w - u(2), h - u(2), rr);
        } else if (self.on) g.fillStyle(GB.Tokens.num(tk.acc), 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
        else {
          g.fillStyle(GB.Tokens.num(tk.tan), 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
          g.lineStyle(u(2), GB.Tokens.num(tk.line), 1).strokeRoundedRect(x - w / 2 + u(1), y - h / 2 + u(1), w - u(2), h - u(2), r);
        }
        label.setColor(self.on ? tk.accInk : tk.ink);
      };
      const room = w - 2 * u(14);   // a label wider than the button scrolls inside it, a little in from each edge (small screens)
      self.setLabel = t => { label.setText(t); GB.ui.fit(scene, label, room, { mode: 'scroll' }); return self; };
      GB.ui.fit(scene, label, room, { mode: 'scroll' });
      self.setOn = v => { self.on = !!v; paint(); return self; };
      self.setTint = () => self;
      const tap = () => { if (scene.sfx && !silent) scene.sfx.click(); if (onClick) onClick(); };
      this.onTap([hit, label], tap);
      paint();
      return self;
    }

    /**
     * Run `fn` when a touch on one of `objs` ends as a tap. A control acts on release, not on touch-down, and only if the finger has stayed put
     * (within TAP_SLOP screen pixels): a touch that starts on a tile or button and drags is a scroll of the drawer, never a press. The drawer starts
     * that scroll itself (see Drawer.down).
     */
    onTap(objs, fn) {
      objs.forEach(o => {
        o.on('pointerdown', p => { o.tapFrom = p ? { x: p.x, y: p.y } : null; o.tapLive = true; });
        o.on('pointerup', p => {
          if (!o.tapLive) return;
          o.tapLive = false;
          const s = o.tapFrom;
          if (s && p && Math.hypot(p.x - s.x, p.y - s.y) > TAP_SLOP) return;
          fn(p);
        });
        o.on('pointerupoutside', () => { o.tapLive = false; });
      });
    }

    // ---- the glide a page makes when it turns -------------------------------------------------------------------------------------------------------

    /**
     * Each of `groups` (a list of pieces that move together, like a row) glides in from the right (dir 1) or the left (dir -1), one after another.
     * `gap` = ms between one group and the next. With Motion effects off everything is simply there.
     */
    sweep({ groups = [], dir = 1, gap = GAP_MS, from = Date.now() } = {}) {
      const scene = this.scene;
      this.stopSweep();
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const run = this.sweeping = { t: 0, items: [] };
      groups.forEach((g, i) => g.filter(Boolean).forEach(o => run.items.push({ o, x: o.x, alpha: o.alpha, at: from + FIRST_MS + i * gap })));
      run.pose = now => run.items.forEach(({ o, x, alpha, at }) => { if (o.scene) { const k = quadOut(clamp01((now - at) / GLIDE_MS)); o.x = x + dir * GLIDE_PX * (1 - k); o.setAlpha(alpha * k); } });
      const now = Date.now(), end = Math.max(...run.items.map(i => i.at + GLIDE_MS), now);
      if (end <= now) { this.stopSweep(); return; }
      run.pose(now);
      scene.tweens.add({
        targets: run,
        t: 1,
        duration: end - now + 20,
        onUpdate: () => {
          if (this.sweeping === run) run.pose(Date.now());
        },
        onComplete: () => {
          if (this.sweeping === run) this.stopSweep();
        },
      });
    }

    /** Put everything in its place at once (the glide has ended, or something is about to happen to the pieces). */
    stopSweep() {
      const run = this.sweeping;
      if (!run) return;
      this.sweeping = null;
      if (this.scene.tweens) this.scene.tweens.killTweensOf(run);
      run.pose && run.pose(Infinity);
    }
  }

  GB.OverlayScreen = OverlayScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
