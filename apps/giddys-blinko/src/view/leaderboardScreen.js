/**
 * The leaderboard: two tabs (Top points, Top time), a period filter (All time, This week) and a list.
 * The rankings come from the host app (options.leaderboard); without one the screen shows this device's own
 * best rounds, labelled as such. The player's own row is highlighted.
 */
(function (GB) {
  'use strict';

  const METRICS = [{ id: 'points', label: 'Top points' }, { id: 'time', label: 'Top time' }];
  const PERIODS = [{ id: 'all', label: 'All time' }, { id: 'week', label: 'This week' }];
  const ROW_Y = 178, ROW_H = 44, MAX_ROWS = 8, ROW_GAP_MS = 60;

  class LeaderboardScreen extends GB.OverlayScreen {
    /** fetch(query) -> Promise<{ rows, local }> */
    constructor(scene, { fetch, onClose }) {
      super(scene, { onClose });
      this.fetch = fetch;
      this.metric = 'points';
      this.period = 'all';
      this.status = 'loading';   // loading | ready | error
      this.rows = [];
      this.local = false;
      this.request = 0;
    }

    show(theme) {
      this.status = 'loading';
      this.shownAt = Date.now();
      this.open(theme);
      this.load();
    }

    /**
     * Opened, or drawn again when the rankings arrive or a tab is chosen. The title and the tabs make their entrance once, when the screen is shown (and carry on
     * if it is drawn again meanwhile); the rows glide in whenever a new list arrives, after the tabs.
     */
    open(theme) {
      super.open(theme);
      const head = this.headParts.length * ROW_GAP_MS, rowsAt = Math.max(Date.now(), this.shownAt + head);
      const wait = Math.round((rowsAt - this.shownAt) / ROW_GAP_MS) - this.headParts.length;   // empty places, so the rows start at rowsAt
      const idle = Array.from({ length: Math.max(0, wait) }, () => []);
      this.sweep({ title: this.titleText, groups: [...this.headParts, ...idle, ...(this.status === 'loading' ? [] : this.rowParts)], gap: ROW_GAP_MS, from: this.shownAt });
    }

    load() {
      const id = ++this.request;
      this.status = 'loading';
      return this.fetch({ metric: this.metric, period: this.period }).then(res => {
        if (id !== this.request || !this.isOpen) return;
        this.rows = res.rows.slice(0, MAX_ROWS); this.local = !!res.local; this.status = 'ready';
        this.open(this.theme);
      }).catch(() => {
        if (id !== this.request || !this.isOpen) return;
        this.status = 'error';
        this.open(this.theme);
      });
    }

    choose(kind, id) {
      if (this[kind] === id) return;
      this[kind] = id;
      this.open(this.theme);
      this.load();
    }

    format(value) {
      return this.metric === 'time' ? `${Number(value).toFixed(2)}s` : `${Number(value).toLocaleString('en-US')} pts`;
    }

    build(theme) {
      const { width } = GB.CONFIG, accent = theme.colors.menuButton;
      this.titleText = this.text(width / 2, 36, 'Leaderboard', { fontSize: '30px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      this.headParts = [];   // the two rows of tabs
      this.rowParts = [];    // the list, one group a row
      const parts = [this.titleText];

      const group = (items, kind, y, variant, w, gap) => {
        const total = items.length * w + (items.length - 1) * gap, own = [];
        items.forEach((it, i) => {
          const on = this[kind] === it.id;
          const b = new GB.Button(this.scene, { x: width / 2 - total / 2 + w / 2 + i * (w + gap), y, label: it.label, variant, onClick: () => this.choose(kind, it.id) });
          b.setTint(on ? accent : 0x4a4560);
          own.push(...b.parts);
        });
        this.headParts.push(own);
        parts.push(...own);
      };
      group(METRICS, 'metric', 84, 'tab', 150, 10);
      group(PERIODS, 'period', 126, 'chip', 96, 8);

      if (this.status !== 'ready') {
        this.rowParts.push([this.text(width / 2, 300, this.status === 'error' ? "Couldn't load the rankings.\nTry again in a moment." : 'Loading…', { fontSize: '17px' })]);
        return [...parts, ...this.rowParts.flat()];
      }
      if (!this.rows.length) {
        this.rowParts.push([this.text(width / 2, 300, this.local ? 'No rounds yet.\nPlay one and it shows up here!' : 'No scores yet.\nBe the first on the board!', { fontSize: '17px', lineSpacing: 6 })]);
        return [...parts, ...this.rowParts.flat()];
      }
      this.rows.forEach((r, i) => {
        const y = ROW_Y + i * ROW_H, own = [];
        this.rowParts.push(own);
        own.push(this.scene.add.rectangle(width / 2, y, width - 24, ROW_H - 6, r.isYou ? 0xf5c542 : 0xffffff, r.isYou ? 0.28 : 0.08));
        own.push(this.text(32, y, String(r.rank), { fontSize: '18px', fontStyle: 'bold', color: r.rank <= 3 ? '#ffe9a8' : '#ffffff' }));
        own.push(this.scene.add.image(66, y, 'ui/avatar-guest').setDisplaySize(26, 26));
        own.push(this.text(86, y, r.isYou ? `${r.name} (you)` : r.name, { fontSize: '16px', fontStyle: 'bold', align: 'left' }).setOrigin(0, 0.5));
        own.push(this.text(width - 24, y, this.format(r.value), { fontSize: '16px', align: 'right', color: '#ffe9a8' }).setOrigin(1, 0.5));
      });
      if (this.local) this.rowParts.push([this.text(width / 2, 560, 'Your best rounds on this phone.', { fontSize: '13px', color: '#d8d0ee' })]);
      return [...parts, ...this.rowParts.flat()];
    }
  }

  GB.LeaderboardScreen = LeaderboardScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
