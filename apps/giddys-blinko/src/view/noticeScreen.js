/**
 * A simple titled message with a BACK button. Used for the leaderboard and profile until an account
 * system is connected (a host app can handle those taps itself through onAction).
 */
(function (GB) {
  'use strict';

  class NoticeScreen extends GB.OverlayScreen {
    show(theme, { title, message }) {
      this.content = { title, message };
      this.open(theme);
      this.sweep({ title: this.titleText, groups: [[this.messageText]] });
    }

    build() {
      const { width } = GB.CONFIG, c = this.content;
      this.titleText = this.text(width / 2, 52, c.title, { fontSize: '32px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      this.messageText = this.text(width / 2, 300, c.message, { fontSize: '17px', wordWrap: { width: 270 }, lineSpacing: 6 });
      return [this.titleText, this.messageText];
    }
  }

  GB.NoticeScreen = NoticeScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
