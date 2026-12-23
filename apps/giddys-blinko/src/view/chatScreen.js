/**
 * Ask Giddy in the game: the help chat in the left side drawer, in the game's own design (the drawer, its chips and the theme's tokens).
 * What it says and asks comes from the shared core (src/chat/chatCore.js, GiddyChatCore.Conversation), the same one the website draws as a sheet
 * out of its lower nav (the site's own liquidity/chat/site-panel.js). This class only draws: Giddy's lines on the left in a card with the theme's line colour, the
 * player's on the right filled with the accent, each link Giddy sends as a chip under its line, and ASK A QUESTION at the end.
 * Madden's design (Dec 22): the purple CHAT button takes CLOSE's place (`footer`, the same button as in Help). ASK A QUESTION, or the button itself,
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
  // Asking... (Madden, Dec 23: Trip Sheet's active Ask Claude button): while the cursor is in the text box, ASK A QUESTION fades out (0.7 s, ease) and
  // ASKING with three dots fades in (0.7 s, 0.2 s later), the dots jumping one after another in a wave, then a rest, over and over. Back the same way.
  const ASKING_FADE_MS = 700, ASKING_DELAY_MS = 200, DOT_PX = 4, DOT_GAP_PX = 4, DOT_JUMP_PX = 5, DOT_UP_MS = 240, DOT_STEP_MS = 130, DOT_REST_MS = 520;
  const PIN_MARGIN_PX = 4;   // Asking... pinned this far under the top of the chat that can be seen while a keyboard is up: less than the gap above it, so no line above shows
  const ONLINE = '#34c759', OFF = '#8e8e93';   // the heading's dot: green while the phone is online, grey when it isn't

  class ChatScreen extends GB.OverlayScreen {
    /** opts: onClose; prompt(words) -> Promise<string|null> (the question box); url, enabled, fetch, storage (for the core); open(url) for a link. */
    constructor(scene, opts = {}) {
      super(scene, { onClose: opts.onClose });
      this.opts = opts;
      const Core = globalThis.GiddyChatCore;
      this.talk = new Core.Conversation({ url: opts.url, enabled: opts.enabled, fetch: opts.fetch, storage: opts.storage, rand: opts.rand,
        onChange: () => { if (this.isOpen) { this.render(); this.toEnd(); this.pin(); } } });
      this.words = this.talk.words;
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
    open(theme, o = {}) { this.topic = o.topic || 'giddys'; super.open(theme, o); this.toEnd(); }

    toEnd() { if (this.drawer && this.drawer.scrollTo) this.drawer.scrollTo(this.drawer.maxScroll || 0); }

    build() {
      const u = n => this.u(n), tk = this.tk || {}, parts = [], maxW = this.cw * BUBBLE_FRACTION;
      let y = 0;
      this.bubbles = [];
      this.linkChips = [];
      this.talk.items.forEach(item => {
        const me = item.who === 'me', wrap = maxW - 2 * u(PAD_X);
        const t = this.say(0, 0, item.text, { size: 15, wrap, color: me ? 'accInk' : item.note ? 'mut' : 'ink', spacing: 3 });
        const tw = Math.min(wrap, typeof t.width === 'number' && t.width > 0 ? t.width : wrap), th = this.textH(t, u(20));
        const w = tw + 2 * u(PAD_X), h = th + 2 * u(PAD_Y), x = me ? this.cw - w : 0;
        const g = this.scene.add.graphics(), r = u(RADIUS), tail = u(TAIL);
        if (me) g.fillStyle(GB.Tokens.num(tk.acc || '#f5c542'), 1).fillRoundedRect(x, y, w, h, { tl: r, tr: r, bl: r, br: tail });
        else {
          g.fillStyle(GB.Tokens.num(tk.card || '#1a0f33'), 1).fillRoundedRect(x, y, w, h, { tl: r, tr: r, bl: tail, br: r });
          g.lineStyle(u(1.5), GB.Tokens.num(tk.line || '#f5c542'), 1).strokeRoundedRect(x, y, w, h, { tl: r, tr: r, bl: tail, br: r });
        }
        t.setPosition(x + u(PAD_X), y + u(PAD_Y));
        parts.push(g, t);
        this.bubbles.push({ item, text: t, me });
        y += h;
        (item.links || []).forEach(l => {   // each link Giddy sends: an outlined chip under its line
          const chip = this.chip(maxW / 2, y + u(6) + u(LINK_H) / 2, maxW, u(LINK_H), l.label, { size: 13, onClick: () => this.follow(l.url) });
          parts.push(...chip.parts);
          this.linkChips.push(chip);
          y += u(6) + u(LINK_H);
        });
        y += u(GAP);
      });
      // ASK A QUESTION: a tap turns the footer button into the text box; while the cursor is in it, the chip says ASKING with its jumping dots
      this.askChip = this.chip(this.cw / 2, y + u(4) + u(ASK_H) / 2, this.cw, u(ASK_H), this.words.ask, { on: !this.talk.busy, size: 13, onClick: () => this.ask() });
      this.askTop = y + u(4);
      parts.push(...this.askChip.parts, ...this.askingParts(this.askChip));
      this.contentH = y + u(4) + u(ASK_H);
      return parts;
    }

    /** ASKING and its three dots, centred where the ask button's label is, shown in place of it while the cursor is in the text box (setAsking). */
    askingParts(chip) {
      const u = n => this.u(n), x = chip.label.x, y = chip.label.y, col = chip.on ? 'accInk' : 'ink';
      if (this.dotRun && this.scene.tweens && this.scene.tweens.killTweensOf) this.scene.tweens.killTweensOf(this.dotRun);
      const word = this.say(0, y, this.words.asking || 'ASKING', { size: 13, bold: true, ox: 0, oy: 0.5, color: col });
      const r = u(DOT_PX) / 2, gap = u(DOT_GAP_PX), ink = GB.Tokens.num((this.tk || {})[col] || '#ffffff');
      const dots = [0, 1, 2].map(() => { const d = this.scene.add.graphics(); d.fillStyle(ink, 1).fillCircle(0, 0, r); return d; });
      const ww = typeof word.width === 'number' ? word.width : u(56), left = x - (ww + gap + 3 * 2 * r + 2 * gap) / 2, base = y + u(3);   // the dots sit on the word's baseline
      word.setPosition(left, y);
      dots.forEach((d, i) => d.setPosition(left + ww + gap + r + i * (2 * r + gap), base));
      this.askingRow = { word, dots, y: base, all: [word, ...dots] };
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

    /** The three dots jumping one after another (a wave), then a rest, over and over; still with Motion effects off. */
    wave(on) {
      const scene = this.scene, a = this.askingRow;
      if (this.dotRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.dotRun);
      this.dotRun = null;
      if (!a) return;
      const lift = this.u(DOT_JUMP_PX), cycle = 2 * DOT_STEP_MS + 2 * DOT_UP_MS + DOT_REST_MS;
      const pose = ms => a.dots.forEach((d, i) => {
        const v = (ms - i * DOT_STEP_MS) / (2 * DOT_UP_MS);   // 0..1 while this dot is up and back
        d.y = a.y - (v > 0 && v < 1 ? lift * Math.sin(Math.PI * v) : 0);
      });
      pose(-1);
      if (!on || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const run = this.dotRun = { ms: 0 };
      scene.tweens.add({ targets: run, ms: cycle, duration: cycle, ease: 'Linear', repeat: -1, onUpdate: () => pose(run.ms) });
    }

    /**
     * The keyboard changed: the game moved up by `px` page pixels (an iPhone; 0 on Android), view = { seenTop (game units), open }. With a keyboard up
     * and nothing said yet, the ASKING button would be cut off at the top of the screen, so the drawer's body slides down until it sits just under the
     * top of what can be seen; once there are lines in the chat, or the keyboard goes, it slides back.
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
      const empty = !this.talk.said.length;
      if (!v.open || !empty || this.askTop === undefined) { if (drawer.shift) drawer.shiftBody(0); return; }
      // the top of the chat that can be seen: the header line, or the top of the screen once the header has moved up out of sight
      const g = drawer.g || {}, top = Math.max(Number(v.seenTop) || 0, drawer.viewTop ? drawer.viewTop() : 0);
      const chipTop = (drawer.panel ? drawer.panel.y : 0) + (g.headH || 0) + (g.pad || 0) - (drawer.scroll || 0) + this.askTop;
      drawer.shiftBody(Math.max(0, Math.round(top + this.u(PIN_MARGIN_PX) - chipTop)));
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
      if (this.talk.busy || this.asking || this.box) return null;
      if (typeof this.opts.prompt === 'function') {   // a host's own question box
        this.asking = true;
        let text = null;
        try { text = await this.opts.prompt(this.words); } finally { this.asking = false; }
        if (!text || !String(text).trim()) return null;
        return this.talk.send(text);
      }
      return this.type();
    }

    /** The footer button becomes the text box; it turns back once the question is sent or put away. null without a page (no box to show). */
    type() {
      const drawer = this.drawer, tk = this.tk || {}, f = ChatScreen.button();
      if (!GB.ChatInput || !drawer || !drawer.footRect) return null;
      drawer.setMorph(1);
      const online = !(globalThis.navigator && globalThis.navigator.onLine === false);
      drawer.setHeading(this.words.title, true, { dot: online ? ONLINE : OFF });   // the old question box's heading (Ask Giddy), now a tab over the text box
      this.box = GB.ChatInput.open({ scene: this.scene, rect: () => drawer.footRect(), placeholder: this.words.placeholder, max: globalThis.GiddyChatCore.MAX_CHARS, send: this.words.send, value: this.draft || '',
        colours: { ink: tk.ink, acc: f.fill, onAcc: f.ink },
        onSend: text => { this.draft = ''; this.talk.send(text); },
        onFocus: on => this.setAsking(on),
        onLift: (px, view) => this.lifted(px, view),
        rest: () => drawer.cardTop(),   // the footer card's top border sits right on the keyboard (the card fades out), so the box keeps the card's gap under it
        onClose: left => {
          this.box = null; this.draft = left || '';
          drawer.footWatch = null;
          this.watchTaps(false);
          this.setAsking(false); drawer.setMorph(0); drawer.setHeading(''); drawer.setCompact(false);
        } });
      if (!this.box) { drawer.setMorph(0, false); drawer.setHeading('', false); return null; }
      drawer.footWatch = () => { if (this.box && this.box.refresh) this.box.refresh(); };   // the box stays on the button while the drawer slides or its footer moves
      this.watchTaps(true);
      return null;
    }

    /** The drawer is away or shows another screen: put the text box away with it. */
    release() { if (this.box) this.box.close(); super.release(); }
    close() { if (this.box) this.box.close(); super.close(); }

    /** A link from Giddy (always https; the core drops anything else) opens in a new tab. */
    follow(url) {
      if (!/^https:\/\//i.test(url)) return;
      if (typeof this.opts.open === 'function') { this.opts.open(url); return; }
      try { globalThis.open(url, '_blank', 'noopener'); } catch (e) { /* no window: nothing to open */ }
    }
  }

  GB.ChatScreen = ChatScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
