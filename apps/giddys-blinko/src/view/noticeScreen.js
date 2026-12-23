/**
 * A simple titled message in the left drawer. Used for the leaderboard and profile until an account system is connected
 * (a host app can handle those taps itself through onAction). The message is a short bold first line, then the detail.
 */
(function (GB) {
  'use strict';

  class NoticeScreen extends GB.OverlayScreen {
    /** action: { label, onClick } adds one button under a plain message (the sync note's CREATE ACCOUNT OR SIGN IN); actions: more of them, in the quieter style (ASK GIDDY). */
    /** level: a number shows the player's level ribbon on the left of the card, with `headline` as the heading above it and `lead` as the card's bold line. */
    show(theme, { title, message, headline, icon, level, lead, stats, entries, action, actions }, opts) {
      this.content = { title, message, headline, icon, level, lead, stats, entries, action, actions };
      this.open(theme, opts);
    }

    get title() { return this.content ? this.content.title : ''; }
    get icon() { return (this.content && this.content.icon) || ''; }

    build() {
      return this.content.level === undefined ? this.buildPlain() : this.buildLevel();
    }

    /** Heading above (like the Help pages), then one card: the level ribbon on the left, the text on the right (same sizes and colours as a Help row). */
    buildLevel() {
      const c = this.content, tk = this.tk, u = n => this.u(n), pad = u(12), S = u(58);
      const head = this.say(this.cw / 2, u(18), String(c.headline || '').toUpperCase(), { size: 16, bold: true, ox: 0.5, oy: 0.5, align: 'center', color: tk.legacy ? (tk.light ? tk.line : '#ffe36a') : 'ink' });
      const top = u(40), textX = pad + S + u(12), wrap = this.cw - textX - pad;
      const lead = this.say(textX, top + pad, c.lead || '', { size: 16, bold: true, wrap });
      const lh = typeof lead.height === 'number' ? lead.height : u(20);
      const body = this.say(textX, top + pad + lh + u(2), String(c.message || ''), { size: 13, color: 'mut', wrap });
      const bh = typeof body.height === 'number' ? body.height : u(34);
      const h = Math.max(lh + u(2) + bh, S) + 2 * pad;
      const ribbon = this.ribbon(pad, top + (h - S) / 2, S, c.level);
      this.messageText = lead;
      const parts = [head, this.card(0, top, this.cw, h), ...ribbon, lead, body];
      let bottom = top + h;
      (c.entries || []).forEach(e => { bottom = this.entryCard(parts, bottom + u(10), e); });
      if (c.stats && c.stats.length) bottom = this.lifetimeCard(parts, bottom + u(10), c.stats);
      this.contentH = bottom;
      return parts;
    }

    /** A card like the level one above: a picture on the left, a bold line and a muted one on the right. e: { icon, lead, body }. Adds its pieces to `parts`; returns the card's bottom edge. */
    entryCard(parts, y, e) {
      const u = n => this.u(n), pad = u(12), S = u(58), textX = pad + S + u(12), wrap = this.cw - textX - pad;
      const lead = this.say(textX, y + pad, e.lead, { size: 16, bold: true, wrap });
      const lh = typeof lead.height === 'number' ? lead.height : u(20);
      const body = this.say(textX, y + pad + lh + u(2), e.body, { size: 13, color: 'mut', wrap });
      const bh = typeof body.height === 'number' ? body.height : u(34);
      const h = Math.max(lh + u(2) + bh, S) + 2 * pad;
      parts.push(this.card(0, y, this.cw, h), ...this.entryIcon(e.icon, pad + S / 2, y + h / 2, S), lead, body);
      return y + h;
    }

    /** The picture of an entry card, centred on (cx, cy) and about `size` across. 'friends': two people side by side, the back one a little smaller. */
    entryIcon(kind, cx, cy, size) {
      const tk = this.tk, gold = GB.Tokens.num(tk.legacy ? tk.line : tk.acc), g = this.scene.add.graphics(), S = size;
      const person = (px, py, k, alpha) => {   // a head and shoulders; k scales it
        g.fillStyle(gold, alpha);
        g.fillCircle(px, py - S * 0.2 * k, S * 0.15 * k);
        g.fillRoundedRect(px - S * 0.25 * k, py - S * 0.02 * k, S * 0.5 * k, S * 0.34 * k, { tl: S * 0.2 * k, tr: S * 0.2 * k, bl: S * 0.04 * k, br: S * 0.04 * k });
      };
      if (kind === 'friends') { person(cx + S * 0.2, cy - S * 0.02, 0.82, 0.55); person(cx - S * 0.12, cy + S * 0.06, 1, 1); }
      return [g];
    }

    /**
     * The lifetime record, laid out like the Help guide's closing card: a centred title, then three blocks side by side, each with its picture, its
     * number and its name under it. Adds its pieces to `parts`; returns the card's bottom edge.
     */
    lifetimeCard(parts, y, stats) {
      const u = n => this.u(n), pad = u(12), tk = this.tk, n0 = GB.Tokens.num, scene = this.scene;
      const title = this.say(this.cw / 2, y + pad, 'Lifetime record', { size: 16, bold: true, ox: 0.5, align: 'center' });
      const th = typeof title.height === 'number' ? title.height : u(20);
      const gap = u(8), colW = (this.cw - 2 * pad - gap * (stats.length - 1)) / stats.length, top = y + pad + th + u(10), blockH = u(104);
      const g = scene.add.graphics(), pieces = [];
      stats.forEach((s, i) => {
        const x = pad + i * (colW + gap), cx = x + colW / 2;
        g.fillStyle(n0(tk.tan), 1).fillRoundedRect(x, top, colW, blockH, u(10));   // the block, like a step of the podium
        const icon = this.lifetimeIcon(s.icon, cx, top + u(26), u(34));
        pieces.push(...icon);
        pieces.push(this.say(cx, top + u(58), s.value, { size: 18, bold: true, ox: 0.5, oy: 0.5, align: 'center' }));
        pieces.push(this.say(cx, top + u(82), s.label, { size: 11, color: 'mut', ox: 0.5, oy: 0.5, align: 'center', wrap: colW - u(8) }));
      });
      const h = pad + th + u(10) + blockH + pad;
      parts.push(this.card(0, y, this.cw, h), title, g, ...pieces);
      return y + h;
    }

    /** One of the three pictures, centred on (cx, cy) and `size` high: the game's bouncy ball, the silver and gold coins overlapping, each with its edge showing, a card. */
    lifetimeIcon(kind, cx, cy, size) {
      const scene = this.scene, tk = this.tk, n0 = GB.Tokens.num, key = slot => GB.texKey(this.theme, slot), out = [];
      if (kind === 'ball') out.push(scene.add.image(cx, cy, key('ball')).setDisplaySize(size, size));   // the game's own ball, already round and shiny
      else if (kind === 'coin') {   // the silver coin behind and to the left, the gold one in front and to the right, overlapping; each has a darker rim showing
        const d = size * 0.86, coin = (slot, x, y) => {
          const rim = scene.add.image(x + d * 0.08, y + d * 0.1, key(slot)).setDisplaySize(d * 0.94, d).setTint(0x6a6a72);
          return [rim, scene.add.image(x, y, key(slot)).setDisplaySize(d * 0.94, d)];
        };
        out.push(...coin('coinGiddy', cx - size * 0.24, cy - size * 0.04), ...coin('coinCadg', cx + size * 0.24, cy + size * 0.04));
      } else {
        const g = scene.add.graphics(), w = size * 0.66, h = size, x = cx - w / 2, y = cy - h / 2;
        g.fillStyle(n0(tk.legacy ? tk.line : tk.acc), 1).fillRoundedRect(x, y, w, h, size * 0.12);
        g.fillStyle(n0(tk.card), 1).fillRoundedRect(x + size * 0.05, y + size * 0.05, w - size * 0.1, h - size * 0.1, size * 0.08);
        g.fillStyle(n0(tk.legacy ? tk.line : tk.acc), 1).fillRoundedRect(x + size * 0.1, y + h * 0.58, w - size * 0.2, h * 0.24, size * 0.05);   // the holographic strip
        g.fillCircle(cx, y + h * 0.3, size * 0.13);
        out.push(g);
      }
      return out;
    }

    /** The level ribbon of Trip Sheet's profile: a gold rosette with LVL and the number, and two ribbon tails. Drawn as shapes so it stays sharp. (x, y) is its top left corner, size its width and height. */
    ribbon(x, y, size, level) {
      const tk = this.tk, S = size, n = GB.Tokens.num, gold = n(tk.legacy ? tk.line : tk.acc), g = this.scene.add.graphics();
      const cx = x + S / 2, cy = y + S * 0.4, R = S * 0.4;
      g.fillStyle(gold, 1).fillPoints([{ x: x + S * 0.3, y: y + S * 0.6 }, { x: x + S * 0.7, y: y + S * 0.6 }, { x: x + S * 0.86, y: y + S }, { x: x + S * 0.5, y: y + S * 0.8 }, { x: x + S * 0.14, y: y + S }], true);   // the tails, notched in the middle
      g.fillCircle(cx, cy, R);
      g.fillStyle(n(tk.card), 1).fillCircle(cx, cy, R - S * 0.1);   // the ring
      const lvl = this.say(cx, cy - S * 0.14, 'LVL', { size: S * 0.19 / this.u(1), bold: true, color: tk.legacy ? tk.line : tk.acc, ox: 0.5, oy: 0.5, align: 'center' });
      const num = this.say(cx, cy + S * 0.09, String(level), { size: S * 0.34 / this.u(1), bold: true, color: tk.legacy ? tk.line : tk.acc, ox: 0.5, oy: 0.5, align: 'center' });
      return [g, lvl, num];
    }

    buildPlain() {
      const c = this.content, text = String(c.message || ''), cut = text.search(/[.!?\n]\s/);   // without a headline, the first sentence is the bold line
      const first = c.headline || (cut > 0 ? text.slice(0, cut + 1).trim() : text), rest = c.headline ? text : cut > 0 ? text.slice(cut + 1).trim() : '';
      const pad = this.u(12), msg = this.message(pad, pad, first, rest, this.cw - 2 * pad);
      const h = msg.height + 2 * pad;
      this.messageText = msg.parts[0];
      this.contentH = h;
      const parts = [this.card(0, 0, this.cw, h), ...msg.parts];
      // buttons under the card, the drawers' own chips: the main one filled (action), any others outlined (actions)
      const list = [c.action && c.action.label ? Object.assign({ on: true }, c.action) : null, ...(Array.isArray(c.actions) ? c.actions : []).map(a => Object.assign({ on: false }, a))].filter(a => a && a.label);
      const bh = this.u(44);
      this.actionChips = list.map((a, i) => {
        const chip = this.chip(this.cw / 2, h + this.u(12) + bh / 2 + i * (bh + this.u(8)), this.cw, bh, a.label, { on: a.on, size: 13, onClick: a.onClick });
        parts.push(...chip.parts);
        return chip;
      });
      this.actionChip = c.action && c.action.label ? this.actionChips[0] : null;
      if (list.length) this.contentH = h + this.u(12) + list.length * bh + (list.length - 1) * this.u(8);
      return parts;
    }
  }

  GB.NoticeScreen = NoticeScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
