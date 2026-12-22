/**
 * Ask Giddy in the game: the help chat in the left side drawer, in the game's own design (the drawer, its chips and the theme's tokens).
 * What it says and asks comes from the shared core (src/chat/chatCore.js, GiddyChatCore.Conversation), the same one the website draws as a sheet
 * out of its lower nav (the site's own liquidity/chat/site-panel.js). This class only draws: Giddy's lines on the left in a card with the theme's line colour, the
 * player's on the right filled with the accent, each link Giddy sends as a chip under its line, and ASK A QUESTION at the end.
 * Madden's design (Dec 22): the purple CHAT button takes CLOSE's place (`footer`, the same button as in Help). ASK A QUESTION, or the button itself,
 * turns the button into the text box (GB.ChatInput over Drawer.footRect, with Drawer.setMorph), and the heading the old question box had (ASK GIDDY)
 * pops up as a tab above the footer line over it (Drawer.setHeading), like Trip Sheet's Cabin keypad heading; both go back once the question is sent
 * or put away. The drawer's own title stays in its header. The drawer scrolls to the newest line after each change. A host can pass `prompt`
 * (words -> Promise<string|null>) to ask in its own box instead.
 */
(function (GB) {
  'use strict';

  const BUBBLE_FRACTION = 0.84;   // a line is at most this much of the drawer's width, so who said it shows by its side
  const PAD_X = 12, PAD_Y = 8, GAP = 8, RADIUS = 14, TAIL = 4, LINK_H = 36, ASK_H = 44;

  class ChatScreen extends GB.OverlayScreen {
    /** opts: onClose; prompt(words) -> Promise<string|null> (the question box); url, enabled, fetch, storage (for the core); open(url) for a link. */
    constructor(scene, opts = {}) {
      super(scene, { onClose: opts.onClose });
      this.opts = opts;
      const Core = globalThis.GiddyChatCore;
      this.talk = new Core.Conversation({ url: opts.url, enabled: opts.enabled, fetch: opts.fetch, storage: opts.storage, rand: opts.rand,
        onChange: () => { if (this.isOpen) { this.render(); this.toEnd(); } } });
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
      // the question box: one tap, the game's own themed box with ENTER (nothing to type in the drawer itself)
      this.askChip = this.chip(this.cw / 2, y + u(4) + u(ASK_H) / 2, this.cw, u(ASK_H), this.words.ask, { on: !this.talk.busy, size: 13, onClick: () => this.ask() });
      parts.push(...this.askChip.parts);
      this.contentH = y + u(4) + u(ASK_H);
      return parts;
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
      drawer.setHeading(String(this.words.title).toUpperCase());   // the old question box's heading, now a tab over the text box
      this.box = GB.ChatInput.open({ scene: this.scene, rect: () => drawer.footRect(), placeholder: this.words.placeholder, max: globalThis.GiddyChatCore.MAX_CHARS, send: this.words.send,
        colours: { ink: tk.ink, acc: f.fill, onAcc: f.ink },
        onSend: text => { this.talk.send(text); },
        onClose: () => { this.box = null; drawer.setMorph(0); drawer.setHeading(''); } });
      if (!this.box) { drawer.setMorph(0, false); drawer.setHeading('', false); }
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
