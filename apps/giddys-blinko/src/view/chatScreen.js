/**
 * Ask Giddy in the game: the help chat in the left side drawer, in the game's own design (the drawer, its chips and the theme's tokens).
 * What it says and asks comes from the shared core (src/chat/chatCore.js, GiddyChatCore.Conversation), the same one the website draws as a sheet
 * out of its lower nav (the site's own liquidity/chat/site-panel.js). This class only draws: Giddy's lines on the left in a card with the theme's line colour, the
 * player's on the right filled with the accent, each link Giddy sends as a chip under its line, and ASK A QUESTION at the end.
 * Tokin's design (Dec 22): the purple CHAT button takes CLOSE's place (`footer`, the same button as in Help). ASK A QUESTION, or the button itself,
 * turns the button into the text box (GB.ChatInput over Drawer.footRect, with Drawer.setMorph), and the heading the old question box had (Ask Giddy,
 * with a green online dot on its left) pops up as a tab above the footer line over it (Drawer.setHeading), like Trip Sheet's Cabin keypad heading; both
 * go back once the question is sent or put away. While the cursor is in the box, ASK A QUESTION turns into ASKING with three dots jumping in a wave
 * (Trip Sheet's active Ask Claude button), and on an iPhone, whose keyboard lies over the page, the game moves up above it; with nothing said yet,
 * the ASKING button then slides down into view at the top of what can be seen (Drawer.shiftBody), and back when the keyboard goes. The drawer's own title stays in its header. The drawer scrolls to the newest line after each change. A host can pass `prompt`
 * (words -> Promise<string|null>) to ask in its own box instead.
 */
(function (GB) {
  'use strict';

  const BUBBLE_FRACTION = 0.84;   // a line is at most this much of the drawer's width, so who said it shows by its side
  const PAD_X = 12, PAD_Y = 8, GAP = 8, RADIUS = 14, TAIL = 4, LINK_H = 36, ASK_H = 44;
  // Asking... (Tokin, Dec 23: Trip Sheet's active Ask Claude button): while the cursor is in the text box, ASK A QUESTION fades out (0.7 s, ease) and
  // ASKING with three dots fades in (0.7 s, 0.2 s later), the dots jumping one after another in a wave, then a rest, over and over. Back the same way.
  const ASKING_FADE_MS = 700, ASKING_DELAY_MS = 200, DOT_PX = 4, DOT_GAP_PX = 4, DOT_JUMP_PX = 5, DOT_UP_MS = 240, DOT_STEP_MS = 130, DOT_REST_MS = 520;
  // Giddy's answer (Tokin, Dec 23): the dots fade, the bubble grows to the answer, the words type themselves out, then any links fade in
  const REVEAL_DOTS_MS = 200, REVEAL_GROW_MS = 320, REVEAL_CHIPS_MS = 220, REVEAL_WITHIN_MS = 10000;
  const OFF_ALPHA = 0.45;   // the ask button greyed out with no signal
  // REPORT under each of Giddy's answers (family version, Dec 30): small text under the bubble, sized to the answer's own text, with a
  // tap area as tall as a finger. It sits REPORT_GAP below the bubble, and the next line keeps the usual GAP below it.
  const REPORT_SIZE = 12, REPORT_GAP = 2, REPORT_TAP_H = 32;
  const ONLINE = '#34c759', OFF = '#8e8e93';   // the heading's dot: green while Giddy's chat service answers, grey when it is off or out of reach

  class ChatScreen extends GB.OverlayScreen {
    /** opts: onClose; prompt(words) -> Promise<string|null> (the question box); url, enabled, place, fetch, storage (for the core); open(url) for a link. */
    constructor(scene, opts = {}) {
      super(scene, { onClose: opts.onClose });
      this.opts = opts;
      const Core = globalThis.GiddyChatCore;
      // The family version (src/familyMode.js): a greeting that asks players not to share personal details, no link chips, and REPORT.
      this.family = !!(GB.Family && GB.Family.on());
      this.talk = new Core.Conversation({ url: opts.url, enabled: opts.enabled, place: opts.place, fetch: opts.fetch, storage: opts.storage, rand: opts.rand, minThinkMs: opts.minThinkMs,
        words: this.family ? { hello: GB.Family.WORDS.chatHello } : undefined,
        onChange: () => { if (this.isOpen) { this.render(); this.pin(); } },
        onService: () => this.showService() });
      this.words = this.talk.words;
      ChatScreen.all.push(this);   // DELETE SOME DATA > MY ASK GIDDY CHAT clears every open conversation (ChatScreen.clearAll)
      // back to the page (another app, another tab) with the chat open: ask the service again
      const doc = globalThis.document;
      if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', () => { if (this.isOpen && doc.visibilityState !== 'hidden') this.talk.checkService(); });
      // the phone loses or gets back its signal with the chat open: the ask button and the heading tab follow at once
      const follow = () => {
        if (!this.isOpen) return;
        if (this.box && ChatScreen.noSignal()) this.box.close();
        this.render();
        this.showService();
        if (!ChatScreen.noSignal()) this.talk.checkService();
      };
      if (typeof globalThis.addEventListener === 'function') { globalThis.addEventListener('online', follow); globalThis.addEventListener('offline', follow); }
    }

    /** True when the phone says it has no signal: a question could not go, so the ask button greys out (CONFIG.chat.offline). */
    static noSignal() { return !!(globalThis.navigator && globalThis.navigator.onLine === false); }

    /** The heading tab's words and dot for Giddy's chat service (Tokin, Dec 23): "Online" with a green dot, "Offline" with a grey one. */
    serviceLabel() {
      const on = this.talk.service === 'online' && !(globalThis.navigator && globalThis.navigator.onLine === false);
      return { text: on ? this.words.online : this.words.offline, dot: on ? ONLINE : OFF };
    }

    /** The service's state changed: the tab, if it is up, eases to the new words. */
    showService() {
      if (!this.box || !this.drawer || !this.drawer.retitleHeading) return;
      const l = this.serviceLabel();
      this.drawer.retitleHeading(l.text, { dot: l.dot });
    }

    get title() { return this.words.title; }
    /** The footer button: the purple CHAT button; here a tap starts a question. */
    get footer() { return ChatScreen.button(() => this.ask()); }

    /** The purple CHAT button with the chat icon (CONFIG.chat.footer), for any drawer screen that offers Ask Giddy: Help and the chat itself. */
    static button(onTap) {
      const f = (GB.CONFIG.chat && GB.CONFIG.chat.footer) || {};
      return { label: f.label || 'CHAT', icon: 'chat', fill: f.fill || '#7b5bd6', ink: f.ink || '#ffffff', onTap };
    }
    get icon() { return 'ui/icon-help'; }

    /**
     * Open it, at the newest line. o.topic says where it was opened from ('sync-note': the small "?" ASK GIDDY; 'giddys': the Help menu's
     * Chat with Giddy tile). Kept as this.topic and not used yet: both open the full Giddy's chat. Later the small "?" can become help for its
     * own section (a topic sent with the question, or its own first line) while the Help tile stays the full chat, without a second drawer.
     */
    open(theme, o = {}) { this.topic = o.topic || 'giddys'; super.open(theme, o); this.toEnd(); this.talk.checkService(); }   // is Giddy's chat service on? (a GET, no question)

    toEnd() { if (this.drawer && this.drawer.scrollTo) this.drawer.scrollTo(this.drawer.maxScroll || 0); }

    build() {
      const u = n => this.u(n), tk = this.tk || {}, parts = [], maxW = this.cw * BUBBLE_FRACTION, scene = this.scene;
      let y = 0, above = 0;
      this.stopReveal();
      if (this.typingRow) this.wave(false, this.typingRow);
      this.typingRow = null;
      this.bubbles = [];
      this.linkChips = [];
      this.groups = [];   // each line and its links, with a key that stays the same from one draw to the next (render moves them smoothly)
      let n = 0;
      this.talk.items.forEach(item => {
        const key = item.thinking ? 'typing' : n++ === 0 && item.text === this.talk.words.hello ? 'hello' : item, from = parts.length;
        const me = item.who === 'me', wrap = maxW - 2 * u(PAD_X), g = scene.add.graphics();
        if (item.thinking) {   // Giddy is answering: a small bubble with the three jumping dots (the same wave as ASKING)
          const s = this.typingSize(), ink = GB.Tokens.num(tk.ink || '#ffffff');
          this.bubble(g, false, 0, y, s.w, s.h);
          const row = this.typingRow = this.dotRow(u(PAD_X), y + s.h / 2, ink);
          parts.push(g, ...row.dots);
          this.wave(true, row);
          this.bubbles.push({ item, me: false, typing: true });
          this.groups.push({ key, parts: parts.slice(from), y });
          y += s.h; above = y + u(2);
          y += u(GAP);
          return;
        }
        const t = this.say(0, 0, item.text, { size: 15, wrap, color: me ? 'accInk' : item.note ? 'mut' : 'ink', spacing: 3 });
        const tw = Math.min(wrap, typeof t.width === 'number' && t.width > 0 ? t.width : wrap), th = this.textH(t, u(20));
        const w = tw + 2 * u(PAD_X), h = th + 2 * u(PAD_Y), x = me ? this.cw - w : 0;
        this.bubble(g, me, x, y, w, h);
        t.setPosition(x + u(PAD_X), y + u(PAD_Y));
        parts.push(g, t);
        const b = { item, text: t, me, g, x, y, w, h, chips: [] };
        this.bubbles.push(b);
        y += h; above = y + u(2);   // a little past the edge, so no sliver of its line shows once it is scrolled up to the top
        // REPORT (family version): under each of Giddy's answers, never under the greeting or Giddy's own notes
        if (this.family && !me && !item.note && key !== 'hello') {
          const words = GB.Family.WORDS, label = item.reported ? 'REPORTED' : item.reportFailed ? 'TRY AGAIN' : words.report;
          const r = this.say(x + u(PAD_X), y + u(REPORT_GAP) + u(REPORT_TAP_H) / 2, label, { size: REPORT_SIZE, bold: true, color: 'mut', oy: 0.5 });
          const rw = (typeof r.width === 'number' && r.width > 0 ? r.width : u(60)) + 2 * u(PAD_X);
          const hit = scene.add.rectangle(x + rw / 2, y + u(REPORT_GAP) + u(REPORT_TAP_H) / 2, rw, u(REPORT_TAP_H), 0xffffff, 0.001);
          parts.push(r, hit);
          if (!item.reported) { hit.setInteractive({ useHandCursor: true }); r.setInteractive({ useHandCursor: true }); this.onTap([hit, r], () => this.report(item)); }
          y += u(REPORT_GAP) + u(REPORT_TAP_H) - u(GAP) / 2; above = y + u(2);   // the tap area already gives it room: half a GAP less below
        }
        (this.family ? [] : item.links || []).forEach(l => {   // each link Giddy sends: an outlined chip under its line (none in the family version)
          const chip = this.chip(maxW / 2, y + u(6) + u(LINK_H) / 2, maxW, u(LINK_H), l.label, { size: 13, onClick: () => this.follow(l.url) });
          parts.push(...chip.parts);
          this.linkChips.push(chip);
          b.chips.push(chip);
          y += u(6) + u(LINK_H); above = y + u(2);
        });
        this.groups.push({ key, parts: parts.slice(from), y: b.y, grows: !me && item.at && !this.revealed.has(item) });
        y += u(GAP);
        if (!me && item.at && !this.revealed.has(item)) { this.revealed.add(item); if (Date.now() - item.at < REVEAL_WITHIN_MS) this.reveal(b); }
      });
      // ASK A QUESTION: a tap turns the footer button into the text box; while the cursor is in it, the chip says ASKING with its jumping dots
      // Offline (no signal): the button greys out and says it needs a connection, and a line under it points to Help, which works offline.
      const off = ChatScreen.noSignal(), offWords = (GB.CONFIG.chat && GB.CONFIG.chat.offline) || {};
      this.askChip = this.chip(
        this.cw / 2,
        y + u(4) + u(ASK_H) / 2,
        this.cw,
        u(ASK_H),
        off ? offWords.ask || this.words.ask : this.words.ask,
        { on: !this.talk.busy && !off, silent: off, size: 13, onClick: () => this.ask() }
      );
      this.askTop = y + u(4);
      this.askAbove = above;   // the underside of whatever sits just above ASK A QUESTION (the newest bubble or link), its line included
      const askFrom = parts.length;
      parts.push(...this.askChip.parts, ...this.askingParts(this.askChip));
      if (off) this.askChip.parts.forEach(o => o.setAlpha && o.setAlpha(OFF_ALPHA));   // after askingParts, which sets the label's own alpha
      let bottom = y + u(4) + u(ASK_H);
      if (off && offWords.hint) {
        const hint = this.say(this.cw / 2, bottom + u(8), offWords.hint, { size: 12, color: 'mut', ox: 0.5, align: 'center', wrap: this.cw - u(24) });
        parts.push(hint); bottom += u(8) + this.textH(hint, u(16));
      }
      this.groups.push({ key: 'ask', parts: parts.slice(askFrom), y: this.askTop });
      this.contentH = bottom;
      return parts;
    }

    /**
     * Draw again after a change, smoothly (Tokin, Dec 23: "the message bubbles need some sort of smooth transition"): every line that was there
     * moves from where it was to its new place, and a new line eases in, fading up from a little below, both on the shared core's timing
     * (GiddyChatCore.MOTION) and the core curve. An answer growing out of Giddy's dots does its own thing. With Motion effects off it simply redraws.
     */
    render() {
      const before = new Map((this.groups || []).map(g => [g.key, g.y - (this.drawer && this.drawer.scroll || 0)]));
      super.render();
      if (!before.size) return;
      this.toEnd();
      this.settle(before);
    }

    settle(before) {
      const scene = this.scene, M = (globalThis.GiddyChatCore && globalThis.GiddyChatCore.MOTION) || { enterMs: 260, risePx: 8, moveMs: 260 };
      if (this.settleRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.settleRun);
      this.settleRun = null;
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const scroll = this.drawer && this.drawer.scroll || 0, ease = GB.Drawer.ease || (v => v), rise = this.u(M.risePx);
      const moves = [];
      this.groups.forEach(g => {
        const was = before.get(g.key);
        if (was !== undefined) { const dy = was - (g.y - scroll); if (Math.abs(dy) > 0.5) moves.push({ g, dy, fade: false }); }
        else if (!g.grows) moves.push({ g, dy: rise, fade: true });   // a new line: up from a little below, fading in (an answer grows out of the dots instead)
      });
      if (!moves.length) return;
      moves.forEach(m => { m.base = new Map(); m.g.parts.forEach(o => m.base.set(o, { y: o.y, a: o.alpha === undefined ? 1 : o.alpha })); });
      const run = this.settleRun = { t: 0 }, ms = Math.max(M.enterMs, M.moveMs);
      const pose = t => moves.forEach(m => m.g.parts.forEach(o => {
        const b = m.base.get(o), k = ease(Math.min(1, t * ms / (m.fade ? M.enterMs : M.moveMs)));
        o.y = b.y + m.dy * (1 - k);
        if (m.fade) o.setAlpha(b.a * k);
      }));
      pose(0);
      scene.tweens.add({ targets: run, t: 1, duration: ms, ease: 'Linear', onUpdate: () => pose(run.t), onComplete: () => { if (this.settleRun === run) this.settleRun = null; pose(1); } });
    }

    get revealed() { return this._revealed || (this._revealed = new WeakSet()); }

    /** A chat bubble into g: Giddy's on the left (the card colour with the theme's line), the player's on the right in the accent, a small tail at the bottom. */
    bubble(g, me, x, y, w, h) {
      const tk = this.tk || {}, r = this.u(RADIUS), tail = this.u(TAIL);
      if (g.clear) g.clear();
      if (me) { g.fillStyle(GB.Tokens.num(tk.acc || '#f5c542'), 1).fillRoundedRect(x, y, w, h, { tl: r, tr: r, bl: r, br: tail }); return g; }
      g.fillStyle(GB.Tokens.num(tk.card || '#1a0f33'), 1).fillRoundedRect(x, y, w, h, { tl: r, tr: r, bl: tail, br: r });
      g.lineStyle(this.u(1.5), GB.Tokens.num(tk.line || '#f5c542'), 1).strokeRoundedRect(x, y, w, h, { tl: r, tr: r, bl: tail, br: r });
      return g;
    }

    /** The small bubble Giddy shows while answering: three dots wide, one line tall. */
    typingSize() {
      const u = n => this.u(n), r = u(DOT_PX) / 2, gap = u(DOT_GAP_PX);
      return { w: 2 * u(PAD_X) + 3 * 2 * r + 2 * gap, h: 2 * u(PAD_Y) + u(20) };
    }

    /** Three dots in a row, the first centred `r` right of `left`, on the line `base` (the same dots as ASKING's). */
    dotRow(left, base, ink) {
      const r = this.u(DOT_PX) / 2, gap = this.u(DOT_GAP_PX);
      const dots = [0, 1, 2].map(i => { const d = this.scene.add.graphics(); d.fillStyle(ink, 1).fillCircle(0, 0, r); d.setPosition(left + r + i * (2 * r + gap), base); return d; });
      return { dots, y: base, all: dots };
    }

    /**
     * Giddy's answer comes in where the dots were: the dots fade out (0.2 s) while the bubble grows from the dots' size to the answer's (0.32 s, the core
     * curve), then the words type themselves out at the shared core's pace (GiddyChatCore.typed), then any link chips fade in. With Motion effects off
     * it is all there at once.
     */
    reveal(b) {
      const scene = this.scene, u = n => this.u(n);
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const Core = globalThis.GiddyChatCore, full = String(b.item.text || ''), s0 = this.typingSize(), ink = GB.Tokens.num((this.tk || {}).ink || '#ffffff');
      const row = this.dotRow(b.x + u(PAD_X), b.y + s0.h / 2, ink);
      row.dots.forEach(d => this.layer.add(d));
      this.wave(true, row);
      b.text.setText('');
      b.chips.forEach(c => c.parts.forEach(o => o.setAlpha(0)));
      // the answer laid out in its final lines first (Tokin, Dec 23: no word running past the border before it jumps to the next line): typing shows
      // a growing piece of the already-wrapped text, so each word starts on the line where it ends up
      const wrapped = typeof b.text.runWordWrap === 'function' ? b.text.runWordWrap(full) : null, lines = typeof wrapped === 'string' ? wrapped : full;
      const ease = GB.Drawer.ease || (v => v), typeMs = Core && Core.typingMs ? Core.typingMs(lines) : 0;
      const run = this.revealRun = { ms: 0, row, b }, total = REVEAL_GROW_MS + typeMs + REVEAL_CHIPS_MS;
      const pose = () => {
        const ms = run.ms, g = ease(Math.min(1, ms / REVEAL_GROW_MS));
        this.bubble(b.g, false, b.x, b.y, s0.w + (b.w - s0.w) * g, s0.h + (b.h - s0.h) * g);
        row.dots.forEach(d => d.setAlpha(Math.max(0, 1 - ms / REVEAL_DOTS_MS)));
        const typed = ms <= REVEAL_GROW_MS ? 0 : Core && Core.typed ? Core.typed(lines, ms - REVEAL_GROW_MS) : lines.length;
        b.text.setText(lines.slice(0, typed));
        const c = Math.max(0, Math.min(1, (ms - REVEAL_GROW_MS - typeMs) / REVEAL_CHIPS_MS));
        b.chips.forEach(ch => ch.parts.forEach(o => o.setAlpha(c)));
      };
      pose();
      scene.tweens.add({ targets: run, ms: total, duration: total, ease: 'Linear', onUpdate: pose, onComplete: () => this.stopReveal() });
    }

    /** Finish an answer that is still typing: everything shown at once (a rebuild, the drawer going, or the end of the reveal). */
    stopReveal() {
      const run = this.revealRun, scene = this.scene;
      if (!run) return;
      this.revealRun = null;
      if (scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(run);
      this.wave(false, run.row);
      run.row.dots.forEach(d => { if (d.destroy) d.destroy(); });
      const b = run.b;
      this.bubble(b.g, false, b.x, b.y, b.w, b.h);
      b.text.setText(String(b.item.text || ''));
      b.chips.forEach(ch => ch.parts.forEach(o => o.setAlpha(1)));
    }

    /** ASKING and its three dots, centred where the ask button's label is, shown in place of it while the cursor is in the text box (setAsking). */
    askingParts(chip) {
      const u = n => this.u(n), x = chip.label.x, y = chip.label.y, col = chip.on ? 'accInk' : 'ink';
      if (this.askingRow) this.wave(false, this.askingRow);
      const word = this.say(0, y, this.words.asking || 'ASKING', { size: 13, bold: true, ox: 0, oy: 0.5, color: col });
      const r = u(DOT_PX) / 2, gap = u(DOT_GAP_PX), ink = GB.Tokens.num((this.tk || {})[col] || '#ffffff');
      const ww = typeof word.width === 'number' ? word.width : u(56), left = x - (ww + gap + 3 * 2 * r + 2 * gap) / 2, base = y + u(3);   // the dots sit on the word's baseline
      word.setPosition(left, y);
      const row = this.dotRow(left + ww + gap, base, ink);
      this.askingRow = { word, dots: row.dots, y: base, all: [word, ...row.dots] };
      const t = this.askingT = this.focused ? 1 : 0;   // a rebuild (a new line came in) keeps where it was, with no fade
      chip.label.setAlpha(1 - t);
      this.askingRow.all.forEach(o => o.setAlpha(t));
      if (t) this.wave(true);
      return this.askingRow.all;
    }

    /**
     * The cursor went into the text box (true) or out of it (false): ASK A QUESTION fades out and ASKING with its dots fades in, 0.2 s later, both over
     * 0.7 s, and back the same way, as Trip Sheet's Ask Claude button does. Instant with Motion effects off.
     */
    setAsking(on) {
      on = !!on;
      if (this.focused === on) return;
      this.focused = on;
      const scene = this.scene, a = this.askingRow, chip = this.askChip;
      if (!a || !chip) return;
      if (on) this.wave(true);
      const pose = () => { chip.label.setAlpha(Math.min(1, Math.max(0, 1 - this.fadeLabel))); a.all.forEach(o => o.setAlpha(Math.min(1, Math.max(0, this.fadeAsking)))); };
      const end = () => { this.fadeLabel = this.fadeAsking = on ? 1 : 0; pose(); if (!on) this.wave(false); };
      if (this.fadeRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.fadeRun);
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { end(); return; }
      const from = { label: chip.label.alpha === undefined ? (on ? 0 : 1) : 1 - chip.label.alpha, asking: a.word.alpha === undefined ? (on ? 0 : 1) : a.word.alpha };
      const run = this.fadeRun = { ms: 0 }, total = ASKING_FADE_MS + ASKING_DELAY_MS, ease = GB.Drawer.ease || (v => v), to = on ? 1 : 0;
      const step = (now, from0, delay) => { const v = Math.min(1, Math.max(0, (now - delay) / ASKING_FADE_MS)); return from0 + (to - from0) * ease(v); };
      scene.tweens.add({ targets: run, ms: total, duration: total, ease: 'Linear',
        onUpdate: () => { this.fadeLabel = step(run.ms, from.label, 0); this.fadeAsking = step(run.ms, from.asking, ASKING_DELAY_MS); pose(); },
        onComplete: () => { if (this.fadeRun === run) this.fadeRun = null; end(); } });
    }

    /** A row of three dots jumping one after another (a wave), then a rest, over and over (ASKING's by default); still with Motion effects off. */
    wave(on, a = this.askingRow) {
      const scene = this.scene;
      if (!a) return;
      if (a.run && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(a.run);
      a.run = null;
      const lift = this.u(DOT_JUMP_PX), cycle = 2 * DOT_STEP_MS + 2 * DOT_UP_MS + DOT_REST_MS;
      const pose = ms => a.dots.forEach((d, i) => {
        const v = (ms - i * DOT_STEP_MS) / (2 * DOT_UP_MS);   // 0..1 while this dot is up and back
        d.y = a.y - (v > 0 && v < 1 ? lift * Math.sin(Math.PI * v) : 0);
      });
      pose(-1);
      if (!on || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const run = a.run = { ms: 0 };
      scene.tweens.add({ targets: run, ms: cycle, duration: cycle, ease: 'Linear', repeat: -1, onUpdate: () => pose(run.ms) });
    }

    /**
     * The keyboard changed: the game moved up by `px` page pixels (where the keyboard lies over the page), view = { seenTop (game units), open }. With a
     * keyboard up, the body slides so ASKING is in full view: at the top under the newest line while the lines leave room, at the bottom under as many
     * lines as fit once they fill the chat (Tokin, Dec 23); when the keyboard goes, it slides back.
     */
    lifted(px, view = {}) {
      this.lift = px;
      this.view = view;
      if (this.drawer && this.drawer.setCompact && !!view.open !== !!this.drawer.compactT) this.drawer.setCompact(!!view.open);   // the footer card goes and the box sits low while a keyboard is up
      this.pin();
    }

    pin() {
      const drawer = this.drawer, v = this.view || {};
      if (!drawer || !drawer.shiftBody) return;
      if (!v.open || this.askAbove === undefined) { if (drawer.shift) drawer.shiftBody(0); return; }
      // What can be seen of the chat with a keyboard up: from the header line (or the top of the screen once the header has moved up out of sight)
      // down to the Ask Giddy tab over the text box.
      const g = drawer.g || {}, u = n => this.u(n), top = Math.max(Number(v.seenTop) || 0, drawer.viewTop ? drawer.viewTop() : 0);
      const tab = drawer.headingSize ? drawer.headingSize.h : 0, bottom = (drawer.panel ? drawer.panel.y : 0) + (g.viewTop || 0) + (g.viewH || 0) - tab - u(8);
      const origin = (drawer.panel ? drawer.panel.y : 0) + (g.headH || 0) + (g.pad || 0) - (drawer.scroll || 0);   // where the pieces' 0 is, unshifted
      const askBottom = this.askTop + u(ASK_H);
      // While the lines above leave room (the first few), the newest line's underside goes right to the top, so ASKING sits there under its own
      // gap with no line showing. Once the lines fill what can be seen, ASKING sits at the bottom of it with as many lines as fit above it.
      const full = askBottom >= bottom - top;
      drawer.shiftBody(Math.round(full ? bottom - (origin + askBottom) : top - (origin + this.askAbove)));
    }

    /**
     * While the text box is up, a tap anywhere in the game but ASK A QUESTION or the button the box sits on puts it away (the keyboard goes down, the
     * button comes back, ASKING turns back), keeping what was typed for next time. Taps on the box itself are the page's, not the game's.
     */
    watchTaps(on) {
      const input = this.scene.input;
      if (!input || !input.on) return;
      if (this.tapOff) { input.off('pointerdown', this.tapOff); this.tapOff = null; }
      if (!on) return;
      this.tapOff = (pointer, over) => {
        const keep = [this.askChip && this.askChip.hit, this.askChip && this.askChip.label, this.drawer && this.drawer.backHit].filter(Boolean);
        if ((over || []).some(o => keep.includes(o))) return;
        if (this.box) this.box.close();
      };
      input.on('pointerdown', this.tapOff);
    }

    /** ASK A QUESTION (or the CHAT button): the footer button turns into the text box; the question goes through the core (one at a time). */
    async ask() {
      if (this.talk.busy || this.asking || this.box || ChatScreen.noSignal()) return null;   // offline: the greyed button already says why
      if (typeof this.opts.prompt === 'function') {   // a host's own question box
        this.asking = true;
        let text = null;
        try { text = await this.opts.prompt(this.words); } finally { this.asking = false; }
        if (!text || !String(text).trim()) return null;
        return this.sendAndCount(text);
      }
      return this.type();
    }

    /** The footer button becomes the text box; it turns back once the question is sent or put away. null without a page (no box to show). */
    type() {
      const drawer = this.drawer, tk = this.tk || {}, f = ChatScreen.button();
      if (!GB.ChatInput || !drawer || !drawer.footRect) return null;
      drawer.setMorph(1);
      const l = this.serviceLabel();
      drawer.setHeading(l.text, true, { dot: l.dot });   // the old question box's heading, now a tab over the text box: Online or Offline (the drawer's own title still says Ask Giddy)
      this.box = GB.ChatInput.open({
        scene: this.scene,
        rect: () => drawer.footRect(),
        placeholder: this.words.placeholder,
        max: globalThis.GiddyChatCore.MAX_CHARS,
        send: this.words.send,
        value: this.draft || '',
        colours: { ink: tk.ink, acc: f.fill, onAcc: f.ink },
        onSend: text => {
          this.draft = '';
          this.sendAndCount(text);
        },
        onFocus: on => this.setAsking(on),
        onLift: (px, view) => this.lifted(px, view),
        rest: () => drawer.cardTop(), // the footer card's top border sits right on the keyboard (the card fades out), so the box keeps the card's gap under it
        onClose: left => {
          this.box = null;
          this.draft = left || '';
          drawer.footWatch = null;
          this.watchTaps(false);
          this.setAsking(false);
          drawer.setMorph(0);
          drawer.setHeading('');
          drawer.setCompact(false);
        },
      });
      if (!this.box) { drawer.setMorph(0, false); drawer.setHeading('', false); return null; }
      drawer.footWatch = () => { if (this.box && this.box.refresh) this.box.refresh(); };   // the box stays on the button while the drawer slides or its footer moves
      this.watchTaps(true);
      return null;
    }

    /** The drawer is away or shows another screen: put the text box away with it. */
    release() { if (this.box) this.box.close(); this.stopReveal(); if (this.typingRow) this.wave(false, this.typingRow); this.groups = null; super.release(); }   // nothing keeps moving behind a closed drawer
    close() { if (this.box) this.box.close(); super.close(); }

    /** A link from Giddy (always https; the core drops anything else) opens in a new tab. */
    /**
     * REPORT (family version): one tap sends that answer and its question (GiddyChatCore report); the label then reads REPORTED, or
     * TRY AGAIN when it could not go. A host may pass opts.confirm(spec) -> Promise<boolean> to ask first (GB.Family.WORDS.reportAsk).
     */
    async report(item) {
      const W = GB.Family && GB.Family.WORDS;
      if (!W || item.reported || this.reporting) return;
      if (this.opts.confirm && (await this.opts.confirm(W.reportAsk)) !== true) return;
      this.reporting = true;
      try { await this.talk.report(item); } finally { this.reporting = false; }
    }

    /** Sends a question; the store apps count that one was asked (src/appReports.js), never what it said. */
    sendAndCount(text) { if (GB.AppReports && String(text || '').trim()) GB.AppReports.count('ask-giddy'); return this.talk.send(text); }

    follow(url) {
      if (!/^https:\/\//i.test(url)) return;
      if (typeof this.opts.open === 'function') { this.opts.open(url); return; }
      try { globalThis.open(url, '_blank', 'noopener'); } catch (e) { /* no window: nothing to open */ }
    }
  }

  /** Every chat drawer made so far (one per game), so DELETE SOME DATA can clear them (src/dataChoices.js). */
  ChatScreen.all = [];
  /** Clears this phone's Ask Giddy conversations: what was asked and answered goes; the greeting stays. */
  ChatScreen.clearAll = () => ChatScreen.all.forEach(c => { c.talk.said = []; c.revealed = new Set(); c.talk.changed(); });

  GB.ChatScreen = ChatScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
