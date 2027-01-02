/**
 * The Settings screen: a list of switches. To add one, add a line to ROWS and a default in
 * CONFIG.settingsDefaults; the screen saves through the host's storage. Under them, when the host offers accounts, the account line
 * (which points account is on this phone, signed in and synced or offline: core/syncNote.js).
 */
(function (GB) {
  'use strict';

  const COPIED_MS = 1600;   // how long the account card says it copied (the drawers' COMING SOON time)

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
    {
      key: 'appearance', label: 'Appearance', choices: [['DARK', 0], ['LIGHT', 1], ['AUTO', 2]],
      note: 'Light or dark menus. AUTO follows the phone. The game itself keeps its colours.',
      fallback: scene => (GB.Tokens.menuTheme(scene) === 'legacy' ? 0 : 2),   // never chosen: as before (Blinko Legacy dark, the Liquidity look follows the phone)
    },
  ];

  /**
   * The rows to show: the game's own, then Lite mode's switch and (while it is on) its advanced rows, when that plug-in is loaded, then in
   * the family version PARENT SETTINGS (src/parentControls.js). A row with `action` has a button (its `button` word) that hands the action
   * to the host, in place of a switch.
   */
  const rowsFor = settings => ROWS.concat(GB.LiteMode ? GB.LiteMode.rows(settings) : [], GB.Parent ? GB.Parent.rows() : []);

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
      this.rows = rowsFor(this.settings);
      this.rows.forEach(row => {
        const name = this.say(pad, y + pad, row.label, { size: 16, bold: true, wrap: cw - 2 * pad - chipW - gap });
        const noteY = y + pad + (typeof name.height === 'number' ? name.height : this.u(20)) + this.u(4);
        const note = this.say(pad, noteY, row.note, { size: 13, color: 'mut', wrap: cw - 2 * pad - chipW - gap });
        const h = Math.max(noteY + (typeof note.height === 'number' ? note.height : this.u(34)) + pad - y, chipH + 2 * pad);
        const tap = () => (row.action ? this.act(row) : row.choices ? this.cycle(row) : this.toggle(row.key));
        const sw = this.chip(cw - pad - chipW / 2, y + pad + chipH / 2, chipW, chipH, '', { silent: !!row.also, size: 14, onClick: tap });
        this.switches[row.key] = sw;
        parts.push(this.card(0, y, cw, h), name, note, ...sw.parts);
        this.paint(row.key);
        y += h + this.u(10);
      });
      y = this.accountCard(parts, y);
      this.contentH = y - this.u(10);
      return parts;
    }

    /**
     * Which points account is on this phone and whether it is synced (Trip Sheet's "This device" row), so accounts can be compared between apps.
     * Only when the host offers accounts (the points module is plugged in); without it Settings is as before. Returns the next card's top.
     */
    accountCard(parts, y) {
      const b = this.scene.bridge;
      if (!b || !b.hasAccounts) return y;
      const pad = this.u(12), a = GB.SyncNote.account(b.profile), msg = this.message(pad, y + pad, a.title, a.body, this.cw - 2 * pad), h = msg.height + 2 * pad;
      this.accountText = msg.parts[0];
      parts.push(this.card(0, y, this.cw, h), ...msg.parts);
      if (a.id) {   // signed in: a tap on the card copies the full account id (the public engine player id, never a key or token)
        const hit = this.scene.add.rectangle(this.cw / 2, y + h / 2, this.cw, h, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
        parts.push(hit);
        this.accountHit = hit;
        this.onTap([hit, ...msg.parts], () => this.copyAccountId(a));
      }
      return y + h + this.u(10);
    }

    /** Copy the full account id; the card's title says "Account ID copied" for a moment (as the drawers' COMING SOON does), or shows the id where copying is refused. */
    copyAccountId(a) {
      const scene = this.scene, w = GB.CONFIG.syncNote.account, title = this.accountText;
      if (scene.sfx) scene.sfx.click();
      const say = t => { if (title && title.scene) title.setText(t); };
      const back = () => { if (this.isOpen) say(a.title); };
      GB.ui.copyText(a.id).then(() => say(w.copied), () => say(String(w.copyFailed).replace('{full}', a.id))).then(() => {
        if (scene.time && scene.time.delayedCall) scene.time.delayedCall(COPIED_MS, back);
      });
    }

    paint(key) {
      const row = (this.rows || rowsFor(this.settings)).find(r => r.key === key);
      if (row.action) {
        this.switches[key].setLabel(row.button).setOn(true);
        return;
      }
      if (row.choices) {
        const [label] = this.choiceOf(row);
        this.switches[key].setLabel(label).setOn(true);
        return;
      }
      const on = !!this.settings[key];
      this.switches[key].setLabel(on ? 'ON' : 'OFF').setOn(on);
    }

    /** The [label, value] pair nearest the saved value (Lite mode's rows start from its presets). */
    choiceOf(row) {
      const fallback = row.fallback ? row.fallback(this.scene) : row.advanced && GB.LiteMode ? GB.LiteMode.PRESET[row.key] : row.choices[1][1];
      const v = typeof this.settings[row.key] === 'number' ? this.settings[row.key] : fallback;
      return row.choices.reduce((best, c) => (Math.abs(c[1] - v) < Math.abs(best[1] - v) ? c : best));
    }

    /** A row that opens something (PARENT SETTINGS): the host does it, through the game's action hook. */
    act(row) {
      const b = this.scene.bridge;
      if (b && b.action) b.action(row.action);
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
      const row = (this.rows || rowsFor(this.settings)).find(r => r.key === key);
      this.settings[key] = !this.settings[key];
      (row.also || []).forEach(k => { this.settings[k] = this.settings[key]; });   // the other sound switches follow
      if (key === 'liteMode' && GB.LiteMode) GB.LiteMode.switched(this.settings);   // first time on: the presets fill in
      this.save(this.settings);
      if (key === 'liteMode') { this.render(); return; }   // its advanced rows appear or go
      this.paint(key);
      // The sound switch is silent when it turns the sound off and clicks when it turns it on (the button's own click would do the opposite).
      if (row.also && this.settings[key] && this.scene.sfx) this.scene.sfx.click();
    }
  }

  GB.SettingsScreen = SettingsScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
