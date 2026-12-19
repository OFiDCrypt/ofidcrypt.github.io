/**
 * FOOTER CARD: the slim card at the foot of every drawer, copied from Trip Sheet's menu footer (build 651 to 659, `.drbl.drblc`):
 * one rounded card with a 1.5 px --line border, 10 px inside; the LQ badge on the left (32 px, dark with a gold edge), the app's name (13 px bold)
 * over its version and build (11 px), both --mut; and on the right the two-arrow button (40 px touch, 20 px arrows in --acc) that loads the
 * newest version (a reload), turning once as it goes. When the update check has found a newer build, the second line says so in the accent colour.
 * Colours come from the Liquidity tokens passed to paint(), so the card follows the chosen theme and menu look. Nothing in it is Blinko-only:
 * name, words and what the arrows do are passed in.
 *
 *   const card = new GB.FooterCard(scene, { name, version, updateText: build => '...', arrows: true, onRefresh })
 *   card.parts            -> add these to a container
 *   card.layout(x, y, w, u) -> place it (u: game units per CSS pixel); card.height(u) is its height
 *   card.paint(tokens)    -> colours; card.setUpdate(build | null)
 */
(function (GB) {
  'use strict';

  const PAD = 10, BADGE = 32, GAP = 8, BORDER = 1.5, RADIUS = 12, BADGE_R = 9, BTN = 40, ICON = 20, SPIN_MS = 600;

  class FooterCard {
    constructor(scene, { name, version, updateText, arrows = true, onRefresh } = {}) {
      const add = scene.add, font = { fontFamily: 'Arial, Helvetica, sans-serif' };   // the drawers' own type
      this.scene = scene;
      this.version = version || '';
      this.updateText = updateText || (b => `New version \u00b7 build ${b}`);
      this.onRefresh = onRefresh;
      this.frame = add.graphics();
      this.badge = add.graphics();
      this.badgeText = GB.ui.text(scene, 0, 0, 'LQ', { ...font, fontStyle: 'bold', color: '#e8c767' }).setOrigin(0.5);
      this.name = GB.ui.text(scene, 0, 0, name || '', { ...font, fontStyle: 'bold', color: '#d8d0ee' }).setOrigin(0, 0.5);
      this.ver = GB.ui.text(scene, 0, 0, this.version, { ...font, color: '#d8d0ee' }).setOrigin(0, 0.5);
      this.arrows = add.graphics().setVisible(arrows);   // drawn round its own centre, so it can turn on the spot
      this.hit = add.rectangle(0, 0, 10, 10, 0xffffff, 0.001).setVisible(arrows);
      if (arrows) this.hit.setInteractive({ useHandCursor: true });
      this.hit.isDrawerSurface = true;
      this.hit.on('pointerdown', () => this.refresh());
      this.parts = [this.frame, this.badge, this.badgeText, this.name, this.ver, this.arrows, this.hit];
      this.latest = null;
      this.box = null;
    }

    height(u) { return u(2 * PAD + BADGE + 2 * BORDER); }

    layout(x, y, w, u) {
      const h = this.height(u), b = u(BADGE), inner = u(PAD + BORDER), midY = y + h / 2, line = u(15);
      this.box = { x, y, w, h, u, b, bx: x + inner, by: midY - b / 2, ax: x + w - inner - u(BTN) / 2 + u(4), ay: midY };
      this.badgeText.setFontSize(u(14.7) + 'px').setPosition(this.box.bx + b / 2, midY + u(0.5));
      const tx = this.box.bx + b + u(GAP);
      this.name.setFontSize(u(13) + 'px').setPosition(tx, midY - line / 2);
      this.ver.setFontSize(u(11) + 'px').setPosition(tx, midY + line / 2);
      this.arrows.setPosition(this.box.ax, this.box.ay);
      this.hit.setSize(u(BTN), u(BTN)).setPosition(this.box.ax, this.box.ay);
      const area = this.hit.input && this.hit.input.hitArea;
      if (area && typeof area.setSize === 'function') area.setSize(u(BTN), u(BTN));
      if (this.tokens) this.paint(this.tokens);
    }

    /** The colours of the menus now (GB.Tokens.current): border --line, words --mut, arrows and the "new version" line --acc (gold in Blinko Legacy). */
    paint(tk) {
      this.tokens = tk;
      const m = this.box, num = GB.Tokens.num, accent = tk.legacy ? tk.line : tk.acc;
      this.name.setColor(tk.mut);
      this.ver.setColor(this.latest ? accent : tk.mut);
      if (!m || !this.frame.clear) return;
      const u = m.u;
      this.frame.clear().lineStyle(u(BORDER), num(tk.line), 1).strokeRoundedRect(m.x + u(BORDER) / 2, m.y + u(BORDER) / 2, m.w - u(BORDER), m.h - u(BORDER), u(RADIUS));
      this.badge.clear().fillStyle(0x2d2a20, 1).fillRoundedRect(m.bx, m.by, m.b, m.b, u(BADGE_R)).lineStyle(u(1.5), 0xc9a24a, 1).strokeRoundedRect(m.bx, m.by, m.b, m.b, u(BADGE_R));
      this.drawArrows(num(accent), u(ICON) / 24, u(2));
    }

    /** Trip Sheet's two-arrow icon (a 24-unit drawing: two arcs round the middle, each ending in an arrowhead), at scale k, centred on (0, 0). */
    drawArrows(color, k, stroke) {
      const g = this.arrows, p = (x, y) => [(x - 12) * k, (y - 12) * k], line = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(...p(x, y)) : g.moveTo(...p(x, y)))); g.strokePath(); };
      const deg = d => (d * Math.PI) / 180;
      g.clear().lineStyle(stroke, color, 1);
      line([[23, 4], [23, 10], [17, 10]]);
      line([[1, 20], [1, 14], [7, 14]]);
      g.beginPath(); g.arc(0, 0, 9 * k, deg(199.5), deg(315), false); g.strokePath();
      line([[18.36, 5.64], [23, 10]]);
      g.beginPath(); g.arc(0, 0, 9 * k, deg(135), deg(19.5), true); g.strokePath();
      line([[1, 14], [5.64, 18.36]]);
    }

    /** A newer build is out (or null): the second line says so in the accent colour, and the arrows load it. */
    setUpdate(build) {
      this.latest = build || null;
      this.ver.setText(this.latest ? this.updateText(this.latest) : this.version);
      if (this.tokens) this.paint(this.tokens);
    }

    /** The arrows: one smooth turn (as Trip Sheet's), then onRefresh. With Motion effects off, at once. */
    refresh() {
      if (this.going) return;
      this.going = true;
      const scene = this.scene, go = () => { this.going = false; if (this.onRefresh) this.onRefresh(); };
      if (scene.sfx) scene.sfx.click();
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { go(); return; }
      this.arrows.setAngle(0);
      scene.tweens.add({ targets: this.arrows, angle: 360, duration: SPIN_MS, ease: 'Cubic.easeInOut', onComplete: () => { this.arrows.setAngle(0); go(); } });
    }
  }

  GB.FooterCard = FooterCard;
})(globalThis.GBlinko = globalThis.GBlinko || {});
