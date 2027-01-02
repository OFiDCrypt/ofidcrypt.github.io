/**
 * Centre-screen win / lose panel. show() takes either a plain string (simple message) or a results object:
 *   { title, subtitle?, records?: [{ text, color }], sections: [{ heading, rows: [{ label, value, color?, icon? }] }], total, prompt? }
 * Results are laid out like the rest of the app: a dark rounded panel with the character's colour on its edge,
 * one heading per category (COINS, CARDS, BONUS), a coin icon in front of each row, and the total underneath.
 */
(function (GB) {
  'use strict';

  const PANEL_W = 316, PAD = 22, ROW_H = 30, HEAD_H = 26, THUMB_W = 34, THUMB_H = 48, THUMBS_H = 80, BOARD_SCALE = 1.5;   // the results' tray is the one by the timer, 1.5 times as big
  const SPACE = 5;

  class Banner {
    constructor(scene) {
      const { width, height } = GB.CONFIG;
      this.scene = scene;
      this.cx = width / 2;
      this.dim = GB.ui.coverRect(scene, 0x000000, 0.45).setDepth(3).setVisible(false);
      this.panel = scene.add.graphics().setDepth(4).setVisible(false);
      // `text` is the title line (the whole message for a plain string).
      this.text = GB.ui.text(scene, this.cx, this.cy, '', {
        fontSize: '30px', fontStyle: 'bold', color: '#ffffff', align: 'center', lineSpacing: 6, stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(5).setVisible(false);
      this.countdown = GB.ui.text(scene, this.cx, this.cy, '', {
        fontSize: '15px', color: '#e9e2ff', align: 'center', stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(5).setVisible(false);
      this.extra = [];   // rows, icons and lines of a results layout
      this.thumbs = [];      // the small cards of a CARDS section: { image, kind, x, y, w, h }
      this.thumbParts = [];  // the tray and the small cards in it (they can be held back while the card tray from the corner glides in)
      this.cardParts = [];   // everything that belongs to the CARDS section (the showcase keeps these while it fades the rest)
      this.cardsLineY = 0;   // where the CARDS heading sits
      this.headings = [];    // the section heading labels (COINS, CARDS ...): the showcase slides them out to the left
      this.frame = null;     // the panel's rectangle and edge colour: { x, y, w, h, accent }, for the glow the showcase draws on its border
      this.panelBottom = this.cy;
    }

    /** The middle of the visible picture (higher up on a tall screen). */
    get cy() { return (GB.CONFIG.height - GB.View.extra) / 2; }

    /** "Back to menu in 8s" under the panel. */
    setCountdown(seconds) {
      this.countdown.setText(`Back to menu in ${seconds}s`).setPosition(this.cx, this.panelBottom + 26).setVisible(true);
    }

    add(obj) { this.extra.push(obj); return obj; }

    label(x, y, msg, style, originX = 0.5) {
      return this.add(GB.ui.text(this.scene, x, y, msg, { stroke: '#000000', strokeThickness: 2, ...style }).setOrigin(originX, 0.5).setDepth(5));
    }

    drawFrame(w, h, accent) {
      this.panel.clear()
        .fillStyle(0x140a28, 0.92).fillRoundedRect(this.cx - w / 2, this.cy - h / 2, w, h, 28)
        .lineStyle(3, accent, 0.95).strokeRoundedRect(this.cx - w / 2, this.cy - h / 2, w, h, 28)
        .setVisible(true);
      this.panelBottom = this.cy + h / 2;
      this.frame = { x: this.cx - w / 2, y: this.cy - h / 2, w, h, accent };
    }

    layoutResults(r) {
      const scene = this.scene, theme = scene.theme;
      const accent = GB.ui.hex((theme && theme.colors && theme.colors.menuButton) || '#f5c542');
      const left = this.cx - PANEL_W / 2 + PAD, right = this.cx + PANEL_W / 2 - PAD;

      // Work out the height first so the panel can be centred on the screen.
      const recs = r.records || [];
      let h = PAD + 40 + (r.subtitle ? 22 : 0) + (recs.length ? 22 : 0);
      r.sections.forEach(s => { h += HEAD_H + (s.thumbs ? THUMBS_H : s.rows.length * ROW_H) + 6; });
      h += 14 + 52 + (r.prompt ? 34 : 0) + PAD - 8;
      let y = this.cy - h / 2 + PAD;

      this.drawFrame(PANEL_W, h, accent);
      this.text.setText(r.title).setPosition(this.cx, y + 20);
      y += 40;
      if (r.subtitle) { this.label(this.cx, y + 8, r.subtitle, { fontSize: '14px', color: '#ffe9a8' }); y += 22; }
      if (recs.length) { this.drawRecords(recs, y + 8); y += 22; }

      r.sections.forEach(s => {
        const head = this.label(left, y + 12, s.heading, { fontSize: '12px', fontStyle: 'bold', color: '#b9a8e8', strokeThickness: 0 }, 0);
        this.headings.push(head);
        // The heading's own value (best streak, card points) sits at the right; the rule runs between the two texts.
        const hv = s.headingValue !== undefined ? this.label(right, y + 12, String(s.headingValue), { fontSize: '14px', fontStyle: 'bold', color: '#ffe9a8' }, 1) : null;
        const ruleL = left + head.width + 10, ruleR = hv ? right - hv.width - 10 : right;
        const rule = this.add(scene.add.rectangle((ruleL + ruleR) / 2, y + 12, Math.max(0, ruleR - ruleL), 1, accent, 0.6).setDepth(5));
        if (hv && s.thumbs) this.cardParts.push(hv);
        if (s.thumbs) {   // small cards: they are what the showcase grows from
          this.cardsLineY = y + 12;
          this.cardParts.push(head, rule);
          y = this.drawThumbs(s.thumbs, y + HEAD_H, left) + THUMBS_H + 6;
          return;
        }
        y = this.drawRows(s.rows, y + HEAD_H, left, right);
        y += 6;
      });

      y += 14;
      this.add(scene.add.rectangle(this.cx, y - 8, PANEL_W - PAD * 2, 2, accent, 0.9).setDepth(5));
      this.label(left, y + 24, 'TOTAL', { fontSize: '16px', fontStyle: 'bold', color: '#b9a8e8', strokeThickness: 0 }, 0);
      this.label(right, y + 24, `${r.total} pts`, { fontSize: '34px', fontStyle: 'bold', color: '#ffe9a8', strokeThickness: 4 }, 1);
      if (r.prompt) this.label(this.cx, y + 66, r.prompt, { fontSize: '14px', color: '#e9e2ff' });
    }

    /** "New: Best time! Best score!" centred on one line: "New:" in white, each record bold in its own colour. */
    drawRecords(recs, y) {
      const parts = [{ text: 'New:', color: '#ffffff' }, ...recs];
      const items = parts.map(p => this.label(0, y, p.text, { fontSize: '15px', fontStyle: 'bold', color: p.color }, 0));
      const total = items.reduce((n, t) => n + t.width, 0) + SPACE * (items.length - 1);
      let x = this.cx - total / 2;
      items.forEach(t => { t.setX(x); x += t.width + SPACE; });
    }

    /** The small card pictures of a results section, side by side from `left` at row `y`. Returns y unchanged: the caller adds the height. */
    drawThumbs(thumbs, y, left) {
      const scene = this.scene, ts = GB.cardSuspense();
      // Suspense: the cards sit in a foam tray like the one by the timer, one cut-out each.
      const g0 = GB.CardTray.GEOM, S = BOARD_SCALE, G = GB.CardTray.geom(Math.max(g0.slots, thumbs.length), g0.slotW * S, g0.slotH * S, g0.gap * S, g0.pad * S);
      if (ts) {
        const tray = this.add(scene.add.image(left + G.w / 2, y + 2 + G.h / 2, GB.CardTray.ensure(scene, G)).setDisplaySize(G.w + G.margin * 2, G.h + G.margin * 2).setDepth(4.5));
        this.cardParts.push(tray); this.thumbParts.push(tray);
        this.tray = tray;
      }
      thumbs.forEach((t, i) => {
        const x = ts ? left + G.pad + G.slotW / 2 + i * (G.slotW + G.gap) : left + THUMB_W / 2 + i * (THUMB_W + 12),
          cy = ts ? y + 2 + G.pad + G.slotH / 2 : y + THUMB_H / 2 + 2;
        const held = !!t.held && !!t.backKey; // a card kept face down until the reveal (suspense mode): its back and a gold-and-pearl edge, like its chip by the timer
        const image = this.add(
          scene.add
            .image(x, cy, held ? t.backKey : t.key)
            .setDisplaySize(THUMB_W, THUMB_H)
            .setDepth(5)
        );
        this.cardParts.push(image);
        this.thumbParts.push(image);
        // Suspense: a face-down card has no frame. Once the cards have been revealed they are slammed back into their cut-outs, one after another, and each
        // gets the frame of its rarity (CONFIG.card.frame) as it lands.
        let edge = null;
        const fr = ts && !held && GB.CONFIG.card.frame[t.rarity];
        if (fr) {
          edge = this.add(scene.add.graphics().setDepth(5.1));
          edge.lineStyle(fr.lw, fr.color, 1).strokeRoundedRect(x - THUMB_W / 2 - 1, cy - THUMB_H / 2 - 1, THUMB_W + 2, THUMB_H + 2, 4);
          this.cardParts.push(edge);
          this.thumbParts.push(edge);
        }
        const rec = { image, edge, held, kind: t.kind, x, y: cy, w: THUMB_W, h: THUMB_H, key: t.key, backKey: t.backKey, count: null };
        this.thumbs.push(rec);
        if (t.count > 1) {
          const n = this.label(
            x + THUMB_W / 2,
            cy + THUMB_H / 2,
            `x${t.count}`,
            { fontSize: '12px', fontStyle: 'bold', color: '#ffe9a8' },
            0.5
          );
          this.cardParts.push(n);
          this.thumbParts.push(n);
          rec.count = n;
        } // the x2 count sits on the card's bottom-right corner
      });
      return y;
    }

    /** The rows of a results section: icon, label (or coloured pieces), an optional quantity and the points. Returns the y below the last row. */
    drawRows(rows, y, left, right) {
      const scene = this.scene;
      rows.forEach(row => {
        const color = row.color || '#ffffff', mid = y + ROW_H / 2;
        let x = left;
        if (row.icon) { this.add(scene.add.image(left + 11, mid, row.icon).setDisplaySize(22, 22).setDepth(5)); x = left + 30; }
        if (row.parts) {   // a label in pieces with their own colours (the streak rows: the multiple in one colour, the words in another)
          row.parts.forEach(p => { const t = this.label(x, mid, p.text, { fontSize: (p.size || 17) + 'px', fontStyle: p.bold ? 'bold' : 'normal', color: p.color }, 0); x += t.width + SPACE; });   // each piece follows the one before it with a regular space
        } else this.label(x, mid, row.label, { fontSize: '17px', color }, 0);
        this.label(right, mid, String(row.value), { fontSize: '17px', fontStyle: 'bold', color }, 1);
        y += ROW_H;
      });
      return y;
    }

    /** options: dim = darken the scene behind the panel; fade = fade the panel in. */
    show(message, { dim = false, fade = false, holdCards = false } = {}) {
      const scene = this.scene;
      this.clearExtra();
      this.text.setVisible(true);
      if (typeof message === 'string') {
        this.text.setText(message).setFontSize(26);
        const maxW = GB.CONFIG.width - 24 - 64, maxH = GB.CONFIG.height - 200;
        this.text.setScale(Math.min(1, maxW / (this.text.width || 1), maxH / (this.text.height || 1)));
        const f = this.text.scaleX || 1;
        this.drawFrame(Math.min(GB.CONFIG.width - 24, (this.text.width || 0) * f + 64), (this.text.height || 0) * f + 48, 0xf5c542);
        this.text.setPosition(this.cx, this.cy);
      } else {
        this.text.setScale(1).setFontSize(34);
        this.layoutResults(message);
      }
      this.dim.setVisible(dim).setAlpha(dim ? 1 : 0);
      const held = holdCards ? this.thumbParts : [];   // the cards wait, unseen, for the tray from the corner (revealCards)
      const fadeTargets = [this.text, this.panel, this.countdown, ...this.extra].filter(o => !held.includes(o));
      held.forEach(o => { scene.tweens.killTweensOf(o); o.setAlpha(0); });
      fadeTargets.forEach(p => scene.tweens.killTweensOf(p));
      this.dim.setAlpha(dim ? 1 : 0);
      if (fade) {
        fadeTargets.forEach(p => p.setAlpha(0));
        scene.tweens.add({ targets: fadeTargets, alpha: 1, duration: 450, ease: 'Quad.easeOut' });
        if (dim) { this.dim.setAlpha(0); scene.tweens.add({ targets: this.dim, alpha: 1, duration: 450 }); }
      } else fadeTargets.forEach(p => p.setAlpha(1));
    }

    /** The held-back tray and cards fade in (the tray from the corner has landed on them). */
    revealCards(ms = 300) {
      const parts = this.thumbParts.filter(o => o.scene);
      if (!parts.length) return;
      if (GB.Motion.on(this.scene) && this.scene.tweens) this.scene.tweens.add({ targets: parts, alpha: 1, duration: ms });
      else parts.forEach(o => o.setAlpha(1));
    }

    /**
     * The second results: the empty tray, which was left at the top of the screen, slams down into its place in the CARDS section, and then the cards
     * turn over in their cut-outs one after another from left to right, each getting the frame of its rarity as it lands. Needs show(..., { holdCards: true }).
     */
    slamCardsIn() {
      const scene = this.scene, tray = this.tray, motion = GB.Motion.on(scene) && scene.tweens;
      const all = this.thumbParts.filter(o => o.scene);
      if (!tray || !motion) { all.forEach(o => o.setAlpha(1)); return; }
      const to = { x: tray.x, y: tray.y }, from = { x: this.cx, y: scene.showcase && scene.showcase.trayY ? scene.showcase.trayY() : GB.View.top() + 100 };   // where the showcase left it
      const cards = this.thumbs.filter(t => t.image.scene);
      all.forEach(o => { if (o !== tray) o.setAlpha(0); });
      tray.setPosition(from.x, from.y).setAlpha(1).setDepth(12);
      scene.tweens.add({ targets: tray, x: to.x, y: to.y, duration: 380, ease: 'Quad.easeIn', onComplete: () => {
        tray.setDepth(4.5);
        if (scene.cameras && scene.cameras.main && scene.cameras.main.shake) scene.cameras.main.shake(110, 0.004);
        if (scene.sfx && scene.sfx.thud) scene.sfx.thud();
        cards.forEach((c, i) => {
          const img = c.image, delay = 160 + i * 190;
          img.setTexture(c.backKey || c.key).setDisplaySize(c.w, c.h).setAlpha(1).setScale(img.scaleX, img.scaleY);   // it lies face down in its cut-out first
          scene.tweens.add({ targets: img, scaleX: 0, delay, duration: 130, ease: 'Sine.easeIn', onComplete: () => {
            if (scene.sfx && scene.sfx.flip) scene.sfx.flip();
            img.setTexture(c.key).setDisplaySize(c.w, c.h); const w = img.scaleX; img.scaleX = 0;
            scene.tweens.add({ targets: img, scaleX: w, duration: 170, ease: 'Sine.easeOut', onComplete: () => {
              const more = [c.edge, c.count].filter(Boolean);
              more.forEach(o => o.setAlpha(0));
              if (more.length) scene.tweens.add({ targets: more, alpha: 1, duration: 220 });
            } });
          } });
        });
      } });
    }

    clearExtra() {
      this.thumbs = []; this.cardParts = []; this.thumbParts = []; this.tray = null; this.headings = [];
      this.extra.forEach(o => { this.scene.tweens.killTweensOf(o); o.destroy(); });
      this.extra = [];
    }

    hide() {
      this.clearExtra();
      this.text.setText('').setVisible(false);
      this.panel.clear().setVisible(false);
      this.dim.setVisible(false);
      this.countdown.setText('').setVisible(false);
    }
  }

  GB.Banner = Banner;
  GB.Banner.BOARD_SCALE = BOARD_SCALE;
})(globalThis.GBlinko = globalThis.GBlinko || {});
