/**
 * The ? help guide: four short pages (How to play, Watch out, Streaks, Points), in the left drawer, opened from the question-mark button on the home screen.
 * Every number comes from CONFIG (balls to win, lives, streak steps, points), so the guide never drifts from the rules.
 * The first page ends with Ask Giddy (when the chat is plugged in) and Quick guides: two buttons that open the One-Minute Card and the Five-Minute Quick Start (CONFIG.guides).
 * Tap the arrows to turn the page (sideways swipes turn pages too; only the header or the pull tab drags the drawer shut). BACK returns to the home screen. With Motion effects off the pages simply appear.
 */
(function (GB) {
  'use strict';

  const GOLD = '#ffe36a', CYAN = '#7df9ff', RED = '#ff8a8a', GREEN = '#7dffa0', SOFT = '#e9e2ff';   // the streak tiles keep their fiery colours; the rows' colours are not used any more (the text follows the tokens)

  class HelpScreen extends GB.OverlayScreen {
    constructor(scene, opts) { super(scene, opts); this.page = 0; this.swipe = new GB.Swipe(); this.swipeToClose = false; }   // sideways swipes turn the pages: only the header or the pull tab drags the drawer shut

    get title() { return 'Help'; }
    get icon() { return 'ui/icon-help'; }

    begin(theme) { this.page = 0; super.begin(theme); }

    motion() { return GB.Motion.on(this.scene); }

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
          { icon: key('ball'), fire: 0, lead: 'Catch fast!', color: GOLD, body: `Catch ${balls} less than ${cfg.streak.gapSeconds} second apart to build a streak.` },
          { icon: key('ball'), fire: 2, lead: 'Balls on fire', color: CYAN, body: `Keep it going: every ${ball} burns brighter and pays more. Your best streak shows at the end.` },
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
      const cw = this.cw,
        u = px => this.u(px),
        tk = this.tk;
      this.data = this.pages(theme);
      this.drawn = false;
      // No arrow buttons: pages turn with a sideways swipe in the body (the dots show where you are).
      this.titleText = this.say(cw / 2, u(18), '', {
        size: 16,
        bold: true,
        upper: false,
        ox: 0.5,
        oy: 0.5,
        align: 'center',
        color: this.tk && this.tk.legacy ? (this.tk.light ? this.tk.line : GOLD) : 'ink',
      }); // the game's gold on the dark Legacy look; the theme's own ink on light ones, where gold would not read);
      this.dots = GB.ui.dots(this.scene, cw / 2, u(50), this.data.length, { radius: u(5), gap: u(16), color: GB.Tokens.num(tk.ink) }); // drawn shapes, so they look the same on iPhone and Android
      this.pageLayer = this.scene.add.container(0, u(70));
      const parts = [this.titleText, ...this.dots.parts, this.pageLayer];
      this.show(this.page, 0);
      this.drawn = true;
      return parts;
    }

    /** Next (dir 1) or previous (dir -1) page, wrapping round. */
    turn(dir) {
      const n = this.data.length;
      if (this.scene.sfx && this.scene.sfx.swipe) this.scene.sfx.swipe();
      this.show((this.page + dir + n) % n, dir);
    }

    swipeStart(x) { this.swipe.start(x); }

    /** A swipe left turns to the next page, right to the previous one. */
    swipeEnd(x) { const dir = this.swipe.end(x); if (dir) this.turn(dir); }

    show(index, dir) {
      const scene = this.scene, page = this.data[index], cw = this.cw, anim = this.motion(), u = px => this.u(px), pad = u(12);
      this.page = index;
      this.titleText.setText(page.title);
      this.dots.set(index);
      this.pageLayer.removeAll(true);
      const pieces = [];   // each thing that glides in, in order
      let y = 0;
      const row = (r, i) => {
        const textX = pad + u(40), wrap = cw - textX - pad;
        const lead = this.say(textX, y + pad, r.lead, { size: 16, bold: true, wrap });
        const lh = typeof lead.height === 'number' ? lead.height : u(20);
        const body = this.say(textX, y + pad + lh + u(2), r.body, { size: 13, color: 'mut', wrap });
        const bh = typeof body.height === 'number' ? body.height : u(34);
        const h = Math.max(pad * 2 + lh + u(2) + bh, pad * 2 + u(36));
        const card = this.card(0, y, cw, h);
        const icon = scene.add.image(pad + u(16), y + pad + u(18), r.icon).setDisplaySize(u(34), u(34));
        const flames = r.fire === undefined ? [] : this.flames(this.pageLayer, icon, r.fire, anim);   // a burning ball, like in the game
        const group = scene.add.container(0, 0);
        group.add([card, ...flames, icon, lead, body]);
        this.pageLayer.add(group);
        pieces.push(group);
        if (anim) scene.tweens.add({ targets: [icon, ...flames], y: icon.y - 3, duration: 900 + i * 120, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });   // a gentle bob
        y += h + u(10);
      };
      page.rows.forEach((r, i) => {
        row(r, i);
        if (page.streak && i === 0) { const ladder = this.streakLadder(page.tiers, anim, y); pieces.push(...ladder); y += u(78) + u(10); }
      });
      if (page.foot) {   // the closing line shares one card with a little podium (1st, 2nd, 3rd), so it is not a lone box
        const tk = this.tk, n0 = GB.Tokens.num, bw = u(46), gap = u(4), base = y + pad + u(60);   // base: the podium's floor
        const blocks = [{ label: '2nd', h: u(30), at: -1 }, { label: '1st', h: u(44), at: 0 }, { label: '3rd', h: u(22), at: 1 }];
        const g = scene.add.graphics(), parts = [];
        blocks.forEach(b => {
          const bx = cw / 2 + b.at * (bw + gap) - bw / 2;
          g.fillStyle(n0(tk.acc), 1).fillRoundedRect(bx, base - b.h, bw, b.h, { tl: u(6), tr: u(6), bl: 0, br: 0 });
          parts.push(this.say(bx + bw / 2, base - b.h + u(4), b.label, { size: 11, bold: true, color: 'accInk', ox: 0.5, align: 'center' }));
        });
        const sx = cw / 2, sy = base - u(44) - u(11), R = u(8), r = u(3.4), pts = [];   // a star over 1st
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R; pts.push({ x: sx + Math.cos(a) * rad, y: sy + Math.sin(a) * rad }); }
        g.fillStyle(n0(tk.legacy ? tk.line : tk.acc), 1).fillPoints(pts, true);
        const foot = this.say(cw / 2, base + u(10), page.foot, { size: 15, bold: true, ox: 0.5, align: 'center', wrap: cw - 4 * pad });
        const fh = typeof foot.height === 'number' ? foot.height : u(20), h = base + u(10) + fh + pad - y;
        const group = scene.add.container(0, 0);
        group.add([this.card(0, y, cw, h), g, ...parts, foot]);
        this.pageLayer.add(group); pieces.push(group);
        y += h;
      }
      if (page.foot) y += u(10);
      // Ask Giddy, when the chat is plugged in: its row on the first page, How to play, only (Tokin, Dec 23); the purple CHAT button is on every page
      const chat = index === 0 && this.scene.chatPanel ? this.scene.chatPanel() : null;
      this.chatRow = null; this.guidesRow = null;   // set again below when this page has them
      // the family version with Ask Giddy switched off by a parent (src/parentControls.js): the row stays and says so, with no CHAT button
      const chatOff = index === 0 && !chat && !!(GB.Parent && GB.Parent.on() && !GB.Parent.allows('ask-giddy') && GB.CONFIG.chat && GB.CONFIG.chat.enabled);
      if (chat || chatOff) { const t = this.chatTile(y, chatOff); pieces.push(t.group); y += t.height + u(10); }
      if (index === 0 && this.hasGuides()) { const t = this.guidesTile(y); pieces.push(t.group); y += t.height + u(10); }
      this.contentH = u(70) + y - u(10);
      if (this.drawn && this.drawer.screen === this) this.drawer.contentChanged();
      if (anim && dir) pieces.forEach((p, i) => {   // glide in one after another, from the side the page is turning
        const x = p.x; p.setAlpha(0).setX(x + dir * 40);
        scene.tweens.add({ targets: p, alpha: 1, x, duration: 260, delay: 60 + i * 80, ease: 'Quad.easeOut' });
      });
    }

    /**
     * "Chat with Giddy": a row like the others (card, picture, bold line, muted line), not a button, like every Help row (Tokin, Dec 22): the chat
     * opens from the purple CHAT button that takes CLOSE's place in Help's footer (`footer`, drawn by the drawer). The picture is the chat icon.
     */
    chatTile(y, off = false) {
      const scene = this.scene, cw = this.cw, u = px => this.u(px), pad = u(12), tk = this.tk, textX = pad + u(40), wrap = cw - textX - pad;
      const lead = this.say(textX, y + pad, 'Chat with Giddy', { size: 16, bold: true, wrap });
      const lh = typeof lead.height === 'number' ? lead.height : u(20);
      const words = off ? `Ask Giddy: ${GB.Parent.WORDS.off}` : 'Stuck? Tap CHAT below to ask about the game, points or your account.';
      const body = this.say(textX, y + pad + lh + u(2), words, { size: 13, color: 'mut', wrap });
      const bh = typeof body.height === 'number' ? body.height : u(34);
      const h = Math.max(pad * 2 + lh + u(2) + bh, pad * 2 + u(36));
      const card = this.card(0, y, cw, h);
      const g = GB.ui.chatIcon(scene.add.graphics(), pad + u(16), y + pad + u(16), u(32), GB.Tokens.num(tk.legacy ? tk.line : tk.acc), GB.Tokens.num(tk.card));
      const group = scene.add.container(0, 0);
      group.add([card, g, lead, body]);
      this.pageLayer.add(group);
      this.chatRow = group;
      return { group, height: h };
    }

    /** True when CONFIG.guides has both addresses (https only), so the Quick guides row has somewhere to go. */
    hasGuides() { const g = GB.CONFIG.guides; return !!(g && /^https:\/\//i.test(g.oneMinute || '') && /^https:\/\//i.test(g.fiveMinute || '')); }

    /**
     * "Quick guides": a row like the others (card, picture, bold line, muted line) with two buttons under the text, side by side at the same size,
     * inset by the card's padding (Madden, Dec 29: careful with small buttons and margins). Each opens a guide outside the game (`follow`).
     */
    guidesTile(y) {
      const scene = this.scene, cw = this.cw, u = px => this.u(px), pad = u(12), textX = pad + u(40), wrap = cw - textX - pad, g = GB.CONFIG.guides;
      const lead = this.say(textX, y + pad, 'Quick guides', { size: 16, bold: true, wrap });
      const lh = typeof lead.height === 'number' ? lead.height : u(20);
      const body = this.say(
        textX,
        y + pad + lh + u(2),
        'The One-Minute Card has every rule on one page. The Five-Minute Quick Start walks you through your first round.',
        { size: 13, color: 'mut', wrap }
      );
      const bh = typeof body.height === 'number' ? body.height : u(34);
      const textBottom = Math.max(y + pad + lh + u(2) + bh, y + pad + u(36));   // under the picture too, so the buttons never crowd it
      const gap = u(8), btnH = u(40), btnW = (cw - 2 * pad - gap) / 2, btnY = textBottom + u(10) + btnH / 2;
      const one = this.chip(pad + btnW / 2, btnY, btnW, btnH, '1 MINUTE', { size: 13, onClick: () => this.follow(g.oneMinute) });
      const five = this.chip(cw - pad - btnW / 2, btnY, btnW, btnH, '5 MINUTES', { size: 13, onClick: () => this.follow(g.fiveMinute) });
      const h = btnY + btnH / 2 + pad - y;
      const card = this.card(0, y, cw, h);
      const icon = scene.add.image(pad + u(16), y + pad + u(18), 'ui/icon-help').setDisplaySize(u(34), u(34));
      const group = scene.add.container(0, 0);
      group.add([card, icon, lead, body, ...one.parts, ...five.parts]);
      this.pageLayer.add(group);
      this.guidesRow = group;
      return { group, height: h };
    }

    /** A guide opens outside the game: a new tab on the web (this one keeps playing), the phone's browser in the store apps. https only. */
    follow(url) {
      if (!/^https:\/\//i.test(url || '')) return;
      if (this.opts && typeof this.opts.open === 'function') { this.opts.open(url); return; }
      try { const w = globalThis.open(url, '_blank', 'noopener'); if (!w && globalThis.location) globalThis.location.assign(url); } catch (e) { /* no window: nothing to open */ }
    }

    /** Help's footer button: with the chat plugged in, the purple CHAT button opens Ask Giddy in this drawer (Help closes with a swipe or a tap outside). */
    get footer() {
      const scene = this.scene;
      return scene.chatPanel && scene.chatPanel() && GB.ChatScreen ? GB.ChatScreen.button(() => scene.openDrawerScreen('chat', { from: 'help', topic: 'giddys' })) : null;
    }

    /** The same two-layer flame a ball gets in a streak (CONFIG.streak.fire): a wide hot halo and a yellow core behind the icon, flickering. */
    flames(row, icon, tier, anim) {
      const scene = this.scene, cf = GB.CONFIG.streak.fire, size = this.u(34);
      GB.Effects.ensureGlow(scene);
      const halo = scene.add.image(icon.x, icon.y, 'fx/glow').setBlendMode('ADD').setTint(cf.colors[Math.min(tier, cf.colors.length - 1)]);
      const core = scene.add.image(icon.x, icon.y, 'fx/glow').setBlendMode('ADD').setTint(cf.core);
      const set = (img, k, a) => img.setScale(size * k / 128).setAlpha(a);
      set(halo, cf.haloScale, cf.haloAlpha); set(core, cf.coreScale, cf.coreAlpha);
      if (anim && scene.tweens.addCounter) {   // flicker: two out-of-step sine waves, as in the game
        scene.tweens.addCounter({ from: 0, to: 1000, duration: 100000, repeat: -1, onUpdate: tw => {
          if (!halo.scene) return;
          const sec = scene.time.now / 1000;   // same speed as in the game (about 10.8 and 27.6 radians a second)
          const flick = 1 + 0.14 * Math.sin(sec * 10.8 + tier) + 0.07 * Math.sin(sec * 27.6);
          set(halo, cf.haloScale * flick, cf.haloAlpha); set(core, cf.coreScale * flick, cf.coreAlpha);
        } });
      }
      return [halo, core];
    }

    /** The streak steps (2x from 8 in a row ...) as hot little tiles that grow, glowing in the fire colours. */
    streakLadder(tiers, anim, top) {
      const scene = this.scene, cw = this.cw, fire = GB.CONFIG.streak.fire.colors, u = px => this.u(px);
      const gap = u(6), w = Math.min(u(74), (cw - gap * (tiers.length - 1)) / tiers.length), x0 = (cw - (tiers.length * w + (tiers.length - 1) * gap)) / 2, y = top, out = [], h = u(78);
      GB.Effects.ensureGlow(scene);
      tiers.forEach((t, i) => {
        const cx = x0 + i * (w + gap) + w / 2, color = fire[Math.min(i, fire.length - 1)];
        const tile = scene.add.container(cx, y + h / 2);
        const glow = scene.add.image(0, 0, 'fx/glow').setBlendMode('ADD').setTint(color).setDisplaySize(w * 1.9, h * 1.5).setAlpha(0.5);
        const box = scene.add.graphics().fillStyle(0x1a0f33, 0.92).fillRoundedRect(-w / 2, -h / 2, w, h, 14).lineStyle(3, color, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
        const mult = GB.ui.text(scene, 0, -h * 0.1, `${t.x}x`, { fontSize: u(22 + i * 3) + 'px', fontStyle: 'bold', color: CYAN, stroke: '#00364d', strokeThickness: 4 }).setOrigin(0.5);
        const from = GB.ui.text(scene, 0, h * 0.3, `${t.from} in a row`, { fontSize: u(11) + 'px', color: GOLD, stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5);
        tile.add([glow, box, mult, from]);
        this.pageLayer.add(tile);
        out.push(tile);
        if (anim) scene.tweens.add({ targets: glow, alpha: 0.22, duration: 520 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });   // flickering flames
      });
      return out;
    }
  }

  GB.HelpScreen = HelpScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
