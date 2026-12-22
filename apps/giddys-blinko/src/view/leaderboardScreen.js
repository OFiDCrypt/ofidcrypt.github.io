/**
 * The leaderboard: two tabs (Top points, Top time), a period filter (All time, This week) and a list.
 * The rankings come from the host app (options.leaderboard); without one the screen shows this device's own
 * best rounds, labelled as such. The player's own row is highlighted.
 * With the points engine plugged in (bridge.hasBoards) a third row picks the board: Blinko, or All Giddy's apps (every app's points
 * together, query.board 'giddys'). That board has points only, so Top time is greyed out and points are shown while it is picked.
 */
(function (GB) {
  'use strict';

  const METRICS = [{ id: 'points', label: 'Top points' }, { id: 'time', label: 'Top time' }];
  const PERIODS = [{ id: 'all', label: 'All time' }, { id: 'week', label: 'This week' }];
  const BOARDS = [{ id: 'blinko', label: 'Blinko' }, { id: 'giddys', label: "All Giddy's apps" }];
  const POINTS_ONLY = ['giddys'];   // boards with no Top time
  const OFF_ALPHA = 0.4;
  const MAX_ROWS = 8;

  class LeaderboardScreen extends GB.OverlayScreen {
    /** fetch(query) -> Promise<{ rows, local }>. Opens in the left drawer. */
    constructor(scene, { fetch, onClose }) {
      super(scene, { onClose });
      this.fetch = fetch;
      this.metric = 'points';
      this.period = 'all';
      this.board = 'blinko';
      this.status = 'loading';   // loading | ready | error
      this.rows = [];
      this.local = false;
      this.request = 0;
    }

    get title() { return 'Leaderboard'; }
    get icon() { return 'ui/icon-trophy'; }

    show(theme, opts) {
      this.status = 'loading';
      this.open(theme, opts);
      this.load();
    }

    load() {
      const id = ++this.request;
      this.status = 'loading';
      return this.fetch({ metric: this.shownMetric, period: this.period, board: this.board }).then(res => {
        if (id !== this.request || !this.isOpen) return;
        this.rows = res.rows.slice(0, MAX_ROWS); this.local = !!res.local; this.status = 'ready';
        this.render();
      }).catch(() => {
        if (id !== this.request || !this.isOpen) return;
        this.status = 'error';
        this.render();
      });
    }

    choose(kind, id) {
      if (this[kind] === id) return;
      this[kind] = id;
      this.render();
      this.load();
    }

    /** The metric on screen: the one picked, or points on a board that has no times. */
    get shownMetric() { return POINTS_ONLY.includes(this.board) ? 'points' : this.metric; }

    format(value) {
      return this.shownMetric === 'time' ? `${Number(value).toFixed(2)}s` : `${Number(value).toLocaleString('en-US')} pts`;
    }

    /** The name, cut with an ellipsis if it would run into the score. */
    short(name, max) { const n = String(name); return n.length > max ? n.slice(0, max - 1) + '\u2026' : n; }

    build() {
      const cw = this.cw, u = px => this.u(px), parts = [];
      const boards = !!this.scene.bridge.hasBoards, pointsOnly = POINTS_ONLY.includes(this.board);
      const group = (items, kind, y, h, size, off = () => false) => {
        const gap = u(8), w = (cw - gap * (items.length - 1)) / items.length;
        items.forEach((it, i) => {
          const dim = off(it.id);
          const c = this.chip(w / 2 + i * (w + gap), y + h / 2, w, h, it.label, { on: this[kind === 'metric' ? 'shownMetric' : kind] === it.id, size, silent: dim, onClick: () => { if (!dim) this.choose(kind, it.id); } });
          if (dim) c.parts.forEach(o => o.setAlpha && o.setAlpha(OFF_ALPHA));   // greyed out: this board has no such list
          parts.push(...c.parts);
        });
      };
      group(METRICS, 'metric', 0, u(38), 15, id => pointsOnly && id === 'time');
      group(PERIODS, 'period', u(46), u(30), 13);
      if (boards) group(BOARDS, 'board', u(84), u(30), 13);
      let y = boards ? u(130) : u(92);

      if (this.status !== 'ready' || !this.rows.length) {
        const msg = this.status === 'loading' ? ['Loading\u2026', '']
          : this.status === 'error' ? ["Couldn't load the rankings.", 'Try again in a moment.']
          : this.local ? ['No rounds yet.', 'Play one and it shows up here!'] : ['No scores yet.', 'Be the first on the board!'];
        const m = this.message(u(12), y + u(12), msg[0], msg[1], cw - u(24));
        parts.push(this.card(0, y, cw, m.height + u(24)), ...m.parts);
        this.contentH = y + m.height + u(24);
        return parts;
      }
      const rowH = u(40);
      this.rows.forEach((r, i) => {
        const cy = y + i * (rowH + u(6)) + rowH / 2, me = !!r.isYou;
        const g = this.card(0, cy - rowH / 2, cw, rowH, me ? this.tk.tan : this.tk.card);
        parts.push(g);
        parts.push(this.say(u(12), cy, String(r.rank), { size: 16, bold: true, oy: 0.5, color: r.rank <= 3 ? 'acc' : 'ink' }));
        const avatar = this.scene.add.image(u(52), cy, 'ui/avatar-guest').setDisplaySize(u(26), u(26));
        parts.push(avatar);
        const score = this.say(cw - u(12), cy, this.format(r.value), { size: 14, oy: 0.5, ox: 1, color: 'mut', align: 'right' });
        const name = this.say(u(72), cy, this.short(r.isYou ? `${r.name} (you)` : r.name, 24), { size: 15, bold: true, oy: 0.5 });
        GB.ui.fit(this.scene, name, (typeof score.width === 'number' ? cw - u(12) - score.width : cw * 0.6) - u(72) - u(10));   // cut to the room left of the score on any screen
        parts.push(name, score);
      });
      y += this.rows.length * (rowH + u(6));
      if (this.local) { parts.push(this.say(cw / 2, y + u(4), 'Your best rounds on this phone.', { size: 12, color: 'mut', ox: 0.5, align: 'center' })); y += u(26); }
      this.contentH = y;
      return parts;
    }
  }

  GB.LeaderboardScreen = LeaderboardScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
