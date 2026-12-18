/**
 * A simple titled message in the left drawer. Used for the leaderboard and profile until an account system is connected
 * (a host app can handle those taps itself through onAction). The message is a short bold first line, then the detail.
 */
(function (GB) {
  'use strict';

  class NoticeScreen extends GB.OverlayScreen {
    show(theme, { title, message, headline, icon }, opts) {
      this.content = { title, message, headline, icon };
      this.open(theme, opts);
    }

    get title() { return this.content ? this.content.title : ''; }
    get icon() { return (this.content && this.content.icon) || ''; }

    build() {
      const c = this.content, text = String(c.message || ''), cut = text.search(/[.!?\n]\s/);   // without a headline, the first sentence is the bold line
      const first = c.headline || (cut > 0 ? text.slice(0, cut + 1).trim() : text), rest = c.headline ? text : cut > 0 ? text.slice(cut + 1).trim() : '';
      const pad = this.u(12), msg = this.message(pad, pad, first, rest, this.cw - 2 * pad);
      const h = msg.height + 2 * pad;
      this.messageText = msg.parts[0];
      this.contentH = h;
      return [this.card(0, 0, this.cw, h), ...msg.parts];
    }
  }

  GB.NoticeScreen = NoticeScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
