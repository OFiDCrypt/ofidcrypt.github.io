/**
 * The Settings screen: a list of switches. To add one, add a line to ROWS and a default in
 * CONFIG.settingsDefaults; the screen saves through the host's storage.
 */
(function (GB) {
  'use strict';

  const ROWS = [
    {
      key: 'animatedGameOver', label: 'End game animation',
      note: 'Zoom in on your character when a game ends.',
    },
    {
      key: 'motionEffects', label: 'Motion effects',
      note: 'Fades, zooms, confetti and the intro.',
    },
    {
      key: 'soundEffects', label: 'Sound effects', also: ['menuSounds', 'sheepSounds'],   // one switch for every effect: game, menus and sheep
      note: 'Coins, balls, pops, menus and sheep.',
    },
    {
      key: 'skyZone', label: 'Tap area', choices: [['AUTO', 0], ['SMALL', 90], ['MED', 140], ['LARGE', 200]],
      note: 'How tall the sky you tap to drop balls is.',
    },
    {
      key: 'showTabs', label: 'Show side tabs', choices: [['OFF', 0], ['LEFT', 1], ['RIGHT', 2], ['BOTH', 3]],
      note: 'The pull tabs on the edges of the home screen. The top buttons always work.',
    },
    {
      key: 'volume', label: 'Volume', choices: [['LOW', 0.3], ['MED', 0.65], ['HIGH', 1]],
      note: 'How loud the sound effects are.',
    },
  ];

  class SettingsScreen extends GB.OverlayScreen {
    /** settings = the live settings object; save(settings) stores it. This is the right-hand drawer. */
    constructor(scene, { settings, save, onClose }) {
      super(scene, { onClose, side: 'right' });
      this.settings = settings;
      this.save = save;
      this.switches = {};
    }

    get title() { return 'Settings'; }
    get icon() { return 'ui/icon-gear'; }

    /** One card per option: its name and what it does on the left, the switch on the right. */
    build() {
      const cw = this.cw, pad = this.u(12), chipW = this.u(64), chipH = this.u(32), gap = this.u(10);
      const parts = [];
      let y = 0;
      ROWS.forEach(row => {
        const name = this.say(pad, y + pad, row.label, { size: 16, bold: true, wrap: cw - 2 * pad - chipW - gap });
        const noteY = y + pad + (typeof name.height === 'number' ? name.height : this.u(20)) + this.u(4);
        const note = this.say(pad, noteY, row.note, { size: 13, color: 'mut', wrap: cw - 2 * pad - chipW - gap });
        const h = Math.max(noteY + (typeof note.height === 'number' ? note.height : this.u(34)) + pad - y, chipH + 2 * pad);
        const sw = this.chip(cw - pad - chipW / 2, y + pad + chipH / 2, chipW, chipH, '', { silent: !!row.also, size: 14, onClick: () => (row.choices ? this.cycle(row) : this.toggle(row.key)) });
        this.switches[row.key] = sw;
        parts.push(this.card(0, y, cw, h), name, note, ...sw.parts);
        this.paint(row.key);
        y += h + this.u(10);
      });
      this.contentH = y - this.u(10);
      parts.push(...this.brandMark());
      return parts;
    }

    /**
     * The small brand line at the very end of the settings, centred: the LQ mark on the left, "Giddy's Blinko" on the right with the version and build
     * under it. It sits at the bottom of the drawer when the cards leave room, otherwise just under the last card (the drawer scrolls to it).
     */
    brandMark() {
      const u = n => this.u(n), tk = this.tk, n0 = GB.Tokens.num, M = u(32), gap = u(10), line = u(15);
      const name = this.say(0, 0, "Giddy's Blinko", { size: 13, bold: true, oy: 0.5 });
      const ver = this.say(0, 0, `v${GB.VERSION} \u00b7 build ${GB.BUILD}`, { size: 11, color: 'mut', oy: 0.5 });
      const w = o => (typeof o.width === 'number' ? o.width : u(90)), textW = Math.max(w(name), w(ver)), total = M + gap + textW;
      const g = this.drawer && this.drawer.g, viewH = g ? g.viewH - 2 * g.pad : 0;
      const top = Math.max(this.contentH + u(18), viewH - M);   // the bottom of the drawer, or just under the cards
      const x = (this.cw - total) / 2, mark = this.scene.add.graphics();
      mark.fillStyle(0x2d2a20, 1).fillRoundedRect(x, top, M, M, M * 0.28);
      mark.lineStyle(u(1.5), 0xc9a24a, 1).strokeRoundedRect(x, top, M, M, M * 0.28);
      const lq = this.say(x + M / 2, top + M / 2 + u(0.5), 'LQ', { size: M * 0.46 / u(1), bold: true, color: '#e8c767', ox: 0.5, oy: 0.5, align: 'center' });
      const mid = x + M + gap + textW / 2;   // both lines are centred on each other
      name.setOrigin(0.5, 0.5).setPosition(mid, top + M / 2 - line / 2); ver.setOrigin(0.5, 0.5).setPosition(mid, top + M / 2 + line / 2);
      this.contentH = top + M;
      return [mark, lq, name, ver];
    }

    paint(key) {
      const row = ROWS.find(r => r.key === key);
      if (row.choices) {
        const [label] = this.choiceOf(row);
        this.switches[key].setLabel(label).setOn(true);
        return;
      }
      const on = !!this.settings[key];
      this.switches[key].setLabel(on ? 'ON' : 'OFF').setOn(on);
    }

    /** The [label, value] pair nearest the saved value. */
    choiceOf(row) {
      const v = typeof this.settings[row.key] === 'number' ? this.settings[row.key] : row.choices[1][1];
      return row.choices.reduce((best, c) => (Math.abs(c[1] - v) < Math.abs(best[1] - v) ? c : best));
    }

    /** Each tap moves to the next choice (LOW, MED, HIGH, then round again). */
    cycle(row) {
      const at = row.choices.indexOf(this.choiceOf(row));
      this.settings[row.key] = row.choices[(at + 1) % row.choices.length][1];
      this.save(this.settings);
      this.paint(row.key);
      if (this.scene.sfx) this.scene.sfx.ball();   // so you can hear how loud it is now
    }

    toggle(key) {
      this.settings[key] = !this.settings[key];
      (ROWS.find(r => r.key === key).also || []).forEach(k => { this.settings[k] = this.settings[key]; });   // the other sound switches follow
      this.save(this.settings);
      this.paint(key);
      // The sound switch is silent when it turns the sound off and clicks when it turns it on (the button's own click would do the opposite).
      if ((ROWS.find(r => r.key === key).also) && this.settings[key] && this.scene.sfx) this.scene.sfx.click();
    }
  }

  GB.SettingsScreen = SettingsScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
