/**
 * The Account drawer (opened by the picture and name on the home screen): who is playing and what they have, on one scrolling page.
 *
 *   Profile    picture and name; "Signed in" or "Playing on this device only". A host that passes `profile.level` (and `profile.points`) gets the level
 *              ribbon and the points; the engine owns those numbers, so the game never makes them up.
 *   Sign in    guests only: PLAY FOR POINTS (start an account) and one button per partner app, or the host's own list (signInWith, which can add SIGN IN WITH EMAIL).
 *              A tap goes to the host as onAction('sign-in', { provider }); without a host it says COMING SOON.
 *   This phone guests only, when the host offers it (bridge.canClearPhone): CLEAR THIS PHONE (onAction('clear-phone'); the host confirms first).
 *   Account    a guest player (profile.guest: nobody has named it yet) gets PICK A PLAYER NAME first (onAction('pick-name')); SAVE YOUR PROGRESS
 *              (onAction('save-progress'), optional email sign-in) while profile.canSave. Then, signed in, when the host allows it: the leaderboard switch and CHANGE MY NAME (profile.canShare, profile.onLeaderboards), LINK ANOTHER APP (onAction('link-code')) and DELETE ACCOUNT (onAction('delete-account')), and a gentle line asking to link when profile.nudge is set.
 *   Record     best time, wins-losses and best score (this device, or the account's when the host passes profile.stats).
 *   Rank       a shortcut to the leaderboard, with "You are #n" when the host's rankings include the player.
 *   Cards      how many are found, and a button for the collection.
 *   Card back  the colour chosen in the theme store, and a button for the store.
 *   Characters who is open and who is locked.
 *   Pulse      is the game reachable: closed at first (Tokin, Dec 23), in its card with a heartbeat line and Trip Sheet's profile-section arrow on the right;
 *              a tap on the row opens the rows smoothly and closes them the same way. The line is green with every service up and turns yellow, orange
 *              and red as one, two, three or more are down (CONFIG.pulse.colors), easing from one colour to the next.
 *
 * It reuses the notice screen's drawing helpers (level ribbon) and follows the Liquidity UI tokens like every drawer, so a theme change recolours it.
 */
(function (GB) {
  'use strict';

  const SIGN_IN = [
    { id: 'new', label: 'PLAY FOR POINTS', on: true },
    { id: 'trip-sheet', label: 'SIGN IN WITH TRIP SHEET', on: true },
    { id: 'kinnected', label: 'SIGN IN WITH KINNECTED', on: false },
  ];
  const EMAIL = { id: 'email', label: 'SIGN IN WITH EMAIL', on: true };   // only when the host lists it (mount option signInWith)
  /** The buttons to show: the host's list in its order (unknown ids left out), or the usual three. */
  const signInList = offered => (offered ? offered.map(id => SIGN_IN.concat([EMAIL]).find(p => p.id === id)).filter(Boolean) : SIGN_IN);
  const BENEFITS = ['Your scores on the leaderboard', 'Cards and best times follow you to any device', 'Trip Sheet colours open as card backs', 'Points that unlock more themes'];
  const SOON_MS = 1600;
  const DONE_ALPHA = 0.45;   // a button for something already done (SIGNED IN): greyed out, nothing to tap
  // The Pulse box (Tokin, Dec 23): Trip Sheet's profile sections (an up arrow on the right, turned down while closed, 0.25 s ease; the rows slide open
  // over 0.32 s on the core curve, and closed the same way). The heartbeat line sweeps across the closed row; its colour eases over PULSE_TINT_MS.
  const PULSE_HEAD = 22, PULSE_SLIDE_MS = 320, PULSE_ARROW_MS = 250, PULSE_BEAT_MS = 1600, PULSE_TINT_MS = 600, PULSE_ARROW_PX = 9;
  const PULSE_COLORS = ['#4ade80', '#facc15', '#fb923c', '#ef4444'];   // all up, one down, two down, three or more down (CONFIG.pulse.colors overrides)

  class AccountScreen extends GB.NoticeScreen {
    /** back = { onClose }. Opens in the left drawer. */
    show(theme, opts) {
      this.rank = null;
      this.open(theme, opts);
      this.loadRank();
      this.startPulse();
    }

    get title() { return 'Account'; }
    get icon() { return 'ui/icon-person'; }

    /** Where the player stands this week, if the host has rankings that include them. Draws again when it arrives. */
    loadRank() {
      const bridge = this.scene.bridge;
      if (!bridge || !bridge.hasLeaderboard || !bridge.fetchLeaderboard) return;
      const open = this.opened = (this.opened || 0) + 1;
      Promise.resolve(bridge.fetchLeaderboard({ metric: 'points', period: 'week' })).then(res => {
        if (open !== this.opened || !this.isOpen) return;
        const me = ((res && res.rows) || []).find(r => r.isYou);
        if (me) { this.rank = { rank: me.rank, of: res.rows.length }; this.render(); }
      }).catch(() => {});
    }

    // ---- the numbers, as ready-to-show text -------------------------------------------------------------------------------------------------------

    figures() {
      const h = this.scene.bridge.homeStats(), time = h.bestTime, score = h.bestScore, rec = h.record, rounds = rec.wins + rec.losses;   // the same numbers as the home screen
      return {
        time: time ? `${Number(time).toFixed(2)}s` : '\u2014',
        record: rounds ? `${rec.wins}\u2013${rec.losses}` : '\u2014',
        score: score ? Number(score).toLocaleString('en-US') : '\u2014',
        note: rounds ? `${Math.round(100 * rec.wins / rounds)}% of ${rounds} round${rounds === 1 ? '' : 's'} won` : 'No rounds yet. Play one!',
      };
    }

    /** { found, total } as the CARDS button and the collection count them (GB.cardCount, view/cardBook.js): an Original such as Golden Giddy
     *  counts in both numbers only while the player holds it, so the drawer never reads "9 of 8" (Madden, Dec 29). */
    cardsFound() {
      const have = this.scene.bridge.getCards ? this.scene.bridge.getCards() || {} : {};
      if (GB.cardCount) { const n = GB.cardCount(have); return { found: n.have, total: n.total }; }
      const ids = GB.CONFIG.card.kinds.map(k => k.id);
      return { found: ids.filter(id => +have[id] > 0).length, total: ids.length };
    }

    /** Names of the cards only this phone has (not on the signed-in account), in collection order. */
    phoneOnlyNames() {
      const ids = this.scene.bridge.phoneOnlyCards ? this.scene.bridge.phoneOnlyCards() || [] : [];
      return ids.map(id => (GB.CONFIG.card.kinds.find(k => k.id === id) || {}).name).filter(Boolean);
    }

    /** The name of the card back chosen in the theme store ('Royal violet'), from the store's own list. */
    cardBackName() {
      const id = this.scene.bridge.selectedTheme ? this.scene.bridge.selectedTheme() : 'classic/original';
      let name = null;
      GB.CONFIG.themeStore.collections.forEach(c => (c.items || []).forEach(it => { if (GB.ThemeIds.storeId(c, it) === id) name = it.name; }));
      return name || 'Blinko Original';
    }

    // ---- drawing --------------------------------------------------------------------------------------------------------------------------------

    gold() { return this.tk.legacy ? this.tk.line : this.tk.acc; }

    /** A card with its parts appended; returns its bottom edge. `fill(y)` adds the contents and returns their height (without the padding). */
    block(parts, y, fill) {
      const u = n => this.u(n), pad = u(12), inner = [];
      const h = fill(y + pad, inner) + 2 * pad;
      parts.push(this.card(0, y, this.cw, h), ...inner);
      return y + h;
    }

    build() {
      this.characterParts = {};
      const u = n => this.u(n), parts = [], bridge = this.scene.bridge, profile = bridge.profile, signed = !!(profile && profile.id), gap = u(10);
      this.acct = null;
      let y = signed ? this.accountTop(parts, 0, profile) : this.profileCard(parts, 0, profile, signed);
      if (!signed) { y = this.signInCard(parts, y + gap); y = this.benefitsCard(parts, y + gap); }
      y = this.recordCard(parts, y + gap);
      y = this.rankCard(parts, y + gap);
      y = this.cardsCard(parts, y + gap, signed);
      y = this.backCard(parts, y + gap);
      y = this.charactersCard(parts, y + gap);
      if (!signed && bridge.canClearPhone) y = this.phoneCard(parts, y + gap);   // near the end, away from the everyday buttons (the Pulse box stays last: it grows)
      y = this.pulseCard(parts, y + gap);
      this.contentH = y;
      if (this.acct) this.acct.after = parts.slice(this.acct.end).map(o => ({ o, y: o.y }));   // what slides down as the account card opens
      return parts;
    }

    profileCard(parts, y, profile, signed) {
      const u = n => this.u(n), S = u(56), scene = this.scene, tk = this.tk, hasLevel = signed && typeof profile.level === 'number';
      return this.block(parts, y, (top, out) => {
        const pic = GB.CONFIG.player.avatar, key = scene.textures && scene.textures.exists(pic) ? pic : 'ui/avatar-guest';
        let x = 0;
        if (hasLevel) out.push(...this.ribbon(u(12), top, S, profile.level));
        else {
          out.push(scene.add.image(u(12) + S / 2, top + S / 2, key).setDisplaySize(S, S));
          out.push(scene.add.image(u(12) + S / 2, top + S / 2, 'ui/ring').setDisplaySize(S, S).setTint(GB.Tokens.num(this.gold())));
        }
        x = u(12) + S + u(12);
        const name = profile && profile.name ? profile.name : signed ? GB.CONFIG.player.name : 'Guest';
        const nameText = this.say(x, top + u(8), name, { size: 18, bold: true, wrap: this.cw - x - u(24) });
        out.push(nameText);
        const nameH = this.textH(nameText, u(22));   // a long name wraps to a second line: the line under it moves down with it
        const sub = this.say(
          x,
          top + u(10) + nameH,
          signed ? (profile.guest ? 'Playing for points' : 'Signed in') : 'Playing on this device only',
          { size: 12, color: 'mut', wrap: this.cw - x - u(24) }
        );
        out.push(sub);
        const head = Math.max(S, u(10) + nameH + this.textH(sub, u(16)) + u(4));   // the card grows to hold both lines
        let h = head;
        if (signed && typeof profile.points === 'number') {
          out.push(this.say(u(12), top + head + u(10), `${Number(profile.points).toLocaleString('en-US')} points`, { size: 22, bold: true, color: this.gold() }));
          h = head + u(40);
        }
        return h;
      });
    }

    /** The Pulse box's rows: Signal (the phone's connection), Giddy HQ (GitHub, where the game is served from), Point Vault (the points engine; pinged, a host can overrule it) and Solana Link. tone: ok | warn | idle. */
    pulseRows() {
      const b = this.scene.bridge,
        p = b.pulse,
        word = (v, good, bad) =>
          v === 'ok'
            ? { text: good, tone: 'ok' }
            : v === 'down'
              ? { text: bad, tone: 'warn' }
              : v === 'checking'
                ? { text: 'Checking...', tone: 'idle' }
                : { text: b.online ? 'Not checked yet' : 'Waiting for a connection', tone: 'idle' };
      return [   // Madden, Dec 25: the fun names, each with a short state beside it
        b.online ? { name: 'Signal', text: 'Online', tone: 'ok' } : { name: 'Signal', text: 'Offline', tone: 'warn' },
        Object.assign({ name: 'Giddy HQ' }, word(p.get('github'), 'Ready', 'Can\u2019t reach')),
        p.get('server') === 'unknown' ? { name: 'Point Vault', text: 'Not connected yet', tone: 'idle' } : Object.assign({ name: 'Point Vault' }, word(p.get('server'), 'Ready', 'Can\u2019t reach')),
        ...(p.skipSolana ? [] : [Object.assign({ name: 'Solana Link' }, word(p.get('solana'), 'Ready', 'Can\u2019t reach'))]),
      ];
    }

    /** How many of the Pulse box's services are down right now (rows in the warning colour). */
    pulseDown(rows = this.pulseRows()) { return rows.filter(r => r.tone === 'warn').length; }

    /** The heartbeat line's colour for that many services down: green, yellow, orange, red (CONFIG.pulse.colors). */
    pulseColor(down) {
      const list = (GB.CONFIG.pulse && GB.CONFIG.pulse.colors) || PULSE_COLORS;
      return list[Math.min(down, list.length - 1)];
    }

    /**
     * The Pulse box: closed at first, a row with PULSE, the heartbeat line and the arrow; open, the rows under it. It is drawn again whenever a
     * status changes, so where it stands (open, the arrow's turn, the line's colour) lives on the screen and carries over to the new pieces.
     */
    pulseCard(parts, y) {
      const u = n => this.u(n), rows = this.pulseRows(), step = u(24), tk = this.tk, pad = u(12), scene = this.scene;
      const color = tone => tone === 'ok' ? '#4ade80' : tone === 'warn' ? this.gold() : tk.mut;
      if (this.pulseOpen === undefined) this.pulseOpen = false;
      this.stopPulseRuns();
      const top = y + pad, head = u(PULSE_HEAD), card = scene.add.graphics(), rowParts = [];
      const label = this.label(u(12), top, 'Pulse'), cy = top + u(7);
      let y0 = top + head + u(2);
      rows.forEach(r => {
        const at = y0 + step / 2, one = [];
        const g = scene.add.graphics(); g.fillStyle(GB.Tokens.num(color(r.tone)), 1); g.fillCircle(u(18), at, u(5)); one.push(g);
        one.push(this.say(u(32), at - u(8), r.name, { size: 13, color: 'mut' }));
        const val = this.say(this.cw * 0.48, at - u(8), r.text, { size: 13, bold: true, wrap: this.cw * 0.52 - u(20) });
        one.push(val);
        const h = Math.max(step, this.textH(val, 0) + u(8));   // a status that wraps on a narrow screen makes its row taller
        rowParts.push({ parts: one, top: y0 - top, h });
        y0 += h;
      });
      const shut = head - u(6), open = y0 - top;   // the inside height closed (one row) and open (every row)
      // the arrow: Trip Sheet's up chevron, turned upside down while closed
      const ax = this.cw - pad - u(PULSE_ARROW_PX), arrow = scene.add.graphics().setPosition(ax, cy);
      const aw = u(PULSE_ARROW_PX) / 2 + u(1);
      arrow.lineStyle(u(2.2), GB.Tokens.num(tk.acc), 1).beginPath();
      arrow.moveTo(-aw, aw / 2); arrow.lineTo(0, -aw / 2); arrow.lineTo(aw, aw / 2); arrow.strokePath();
      arrow.setAngle(this.pulseOpen ? 0 : 180);
      // the heartbeat line, between PULSE and the arrow
      const lw = typeof label.width === 'number' && label.width > 0 ? label.width : u(44);
      const wave = { g: scene.add.graphics(), x0: u(12) + lw + u(12), x1: ax - aw - u(12), cy, amp: u(8) };
      const down = this.pulseDown(rows), want = this.pulseColor(down);
      if (!this.pulseTint) this.pulseTint = want;
      const hit = scene.add.rectangle(this.cw / 2, top + head / 2 - u(4), this.cw, head + u(16), 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      this.onTap([hit], () => this.togglePulse());
      this.pulse = { card, y, pad, shut, open, rowParts, arrow, wave, label, top, hit, t: this.pulseOpen ? 1 : 0 };
      parts.push(card, ...rowParts.flatMap(r => r.parts), wave.g, label, arrow, hit);
      this.posePulse(this.pulse.t);
      this.tintPulse(want);
      this.beat(true);
      return y + 2 * pad + (this.pulseOpen ? open : shut);
    }

    /** The drawer is away: the heartbeat and any slide stop with it. */
    release() { this.stopPulseRuns(); super.release(); }

    /** Lay the Pulse box out at t (0 closed, 1 open): the card's height, each row showing as the card reaches it, the arrow's turn and the line fading. */
    posePulse(t) {
      const p = this.pulse;
      if (!p) return;
      p.t = t;
      const e = GB.Drawer.ease(Math.min(1, Math.max(0, t))), inner = p.shut + (p.open - p.shut) * e, h = inner + 2 * p.pad;
      if (p.card.clear) p.card.clear();
      GB.Drawer.drawCard(this.scene, p.card, this.tk, n => this.u(n), 0, p.y, this.cw, h);
      p.rowParts.forEach(r => {
        const seen = Math.min(1, Math.max(0, (inner - r.top) / r.h));
        r.parts.forEach(o => o.setAlpha(seen * e));
      });
      p.wave.g.setAlpha(1 - e);
      p.h = h;
    }

    /** The arrow turns (0.25 s, CSS ease) while the card slides (0.32 s, core curve); closing is the same in reverse. Instant with Motion effects off. */
    togglePulse() {
      const p = this.pulse, scene = this.scene;
      if (!p) return;
      this.pulseOpen = !this.pulseOpen;
      const to = this.pulseOpen ? 1 : 0, from = p.t, from0 = p.arrow.angle || (this.pulseOpen ? 180 : 0);
      if (this.slideRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.slideRun);
      if (to) this.beat(false);
      const settle = () => {
        this.posePulse(to);
        p.arrow.setAngle(to ? 0 : 180);
        this.contentH = p.y + p.h;   // where the card ends: the page's new height
        if (this.drawer && this.drawer.contentChanged) this.drawer.contentChanged();
        if (!to) this.beat(true);
      };
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { settle(); return; }
      this.contentH = p.y + 2 * p.pad + Math.max(p.h - 2 * p.pad, to ? p.open : p.shut);
      if (to && this.drawer && this.drawer.contentChanged) this.drawer.contentChanged();   // room to scroll to the rows as they open
      const ease = GB.Drawer.bezier ? GB.Drawer.bezier(0.25, 0.1, 0.25, 1) : (v => v);
      const run = this.slideRun = { ms: 0 }, total = Math.max(PULSE_SLIDE_MS, PULSE_ARROW_MS);
      scene.tweens.add({ targets: run, ms: total, duration: total, ease: 'Linear',
        onUpdate: () => {
          this.posePulse(from + (to - from) * Math.min(1, run.ms / PULSE_SLIDE_MS));
          p.arrow.setAngle(from0 + ((to ? 0 : 180) - from0) * ease(Math.min(1, run.ms / PULSE_ARROW_MS)));
          this.followPulse();
        },
        onComplete: () => { if (this.slideRun === run) this.slideRun = null; settle(); this.followPulse(); } });
    }

    /** While the box opens at the bottom of the page, the page scrolls with it so the rows come into view; while it closes, the page comes back with it. */
    followPulse() {
      const d = this.drawer, p = this.pulse;
      if (!d || !d.g || !p || !d.scrollTo) return;
      const bottom = p.y + p.h, room = Math.max(0, bottom + 2 * d.g.pad - d.g.viewH);
      if (this.pulseOpen && bottom - d.scroll > d.g.viewH - 2 * d.g.pad) d.scrollTo(room);
      else if (!this.pulseOpen && d.scroll > room) d.scrollTo(room);
    }

    /** The heartbeat line eases to its colour for how many services are down (PULSE_TINT_MS). */
    tintPulse(want) {
      const scene = this.scene, from = this.pulseTint || want;
      if (this.tintRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.tintRun);
      this.tintRun = null;
      if (from === want || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { this.pulseTint = want; this.drawBeat(); return; }
      const run = this.tintRun = { t: 0 };
      scene.tweens.add({ targets: run, t: 1, duration: PULSE_TINT_MS, ease: 'Linear',
        onUpdate: () => { this.pulseTint = GB.Color.mix(from, want, GB.Drawer.ease(run.t)); this.drawBeat(); },
        onComplete: () => { if (this.tintRun === run) this.tintRun = null; this.pulseTint = want; this.drawBeat(); } });
    }

    /**
     * The heartbeat line: a flat line with a beat in it (a small bump, a spike up, a dip, a small bump). A bright head sweeps across it every
     * PULSE_BEAT_MS with the line fading out behind it, like a heart monitor; still (the whole line) with Motion effects off.
     */
    beat(on) {
      const scene = this.scene;
      if (this.beatRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.beatRun);
      this.beatRun = null;
      this.beatAt = null;
      this.drawBeat();
      if (!on || !this.pulse || this.pulseOpen || !GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) return;
      const run = this.beatRun = { t: 0 };
      scene.tweens.add({ targets: run, t: 1, duration: PULSE_BEAT_MS, ease: 'Linear', repeat: -1, onUpdate: () => { this.beatAt = run.t; this.drawBeat(); } });
    }

    /**
     * The heartbeat's corners, [where across (0 to 1), height (-1 to 1, up is positive)]: the Shop's Pulse line (liquidity/side-panel/
     * pulse-box.js BEAT, "M0 12 H34 L39 4 L45 20 L51 7 L55 12 H100"), so both apps draw the same beat (Madden, Jan 2).
     */
    static beatPoints() { return [[0, 0], [0.34, 0], [0.39, 1], [0.45, -1], [0.51, 0.625], [0.55, 0], [1, 0]]; }

    /** The line's height at s (0 to 1 across it), between the corners. */
    static beatShape(s) {
      const pts = AccountScreen.beatPoints();
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        if (s <= x1) return x1 === x0 ? y1 : y0 + (y1 - y0) * (s - x0) / (x1 - x0);
      }
      return 0;
    }

    /**
     * The heartbeat line, as the Shop draws it (side-panel.css .gp-beat: a dash of 60 in every 260 along the line, moving the whole way across
     * every PULSE_BEAT_MS): a short bright stretch of the line runs in from the left, over the beat and out at the right. Still, the whole line.
     */
    drawBeat() {
      const p = this.pulse;
      if (!p || !p.wave.g.clear) return;
      const w = p.wave, g = w.g, col = GB.Tokens.num(this.pulseTint || PULSE_COLORS[0]), head = this.beatAt, lw = this.u(2);
      g.clear();
      if (w.x1 <= w.x0) return;
      // the corners in the Shop's 100 x 24 box (so lengths match its dash), and the same corners on this screen
      const pts = AccountScreen.beatPoints(), box = pts.map(([x, y]) => [x * 100, 12 - y * 8]);
      const at = ([x, y]) => [w.x0 + (w.x1 - w.x0) * x / 100, w.cy + (y - 12) * w.amp / 8];
      const len = [0];
      for (let i = 1; i < box.length; i++) len.push(len[i - 1] + Math.hypot(box[i][0] - box[i - 1][0], box[i][1] - box[i - 1][1]));
      const along = d => {   // the point d along the line (in the box's units)
        for (let i = 1; i < box.length; i++)
          if (d <= len[i]) {
            const f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1);
            return [box[i - 1][0] + (box[i][0] - box[i - 1][0]) * f, box[i - 1][1] + (box[i][1] - box[i - 1][1]) * f];
          }
        return box[box.length - 1];
      };
      let from = 0, to = len[len.length - 1];
      if (head !== null && head !== undefined) {   // the dash: 60 long, its start moving from -60 to 200 over one beat
        const start = head * 260 - 60;
        from = Math.max(0, start); to = Math.min(to, start + 60);
        if (to <= from) return;
      }
      const line = [along(from), ...box.filter((q, i) => len[i] > from && len[i] < to), along(to)].map(at);
      g.lineStyle(lw, col, 1).beginPath(); g.moveTo(line[0][0], line[0][1]);
      line.slice(1).forEach(q => g.lineTo(q[0], q[1]));
      g.strokePath();
    }

    stopPulseRuns() {
      const tw = this.scene.tweens;
      [this.slideRun, this.beatRun, this.tintRun].forEach(r => { if (r && tw && tw.killTweensOf) tw.killTweensOf(r); });
      this.slideRun = this.beatRun = this.tintRun = null;
    }

    /** Check now, and again every few seconds while the drawer stays open. */
    startPulse() {
      const bridge = this.scene.bridge, every = (GB.CONFIG.pulse && GB.CONFIG.pulse.everyMs) || 20000, open = this.pulseRun = (this.pulseRun || 0) + 1;
      if (!bridge.pulse) return;
      bridge.pulse.refresh(bridge.online);
      const again = () => {
        if (open !== this.pulseRun || !this.isOpen) return;
        bridge.pulse.refresh(bridge.online);
        if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(every, again);
      };
      if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(every, again);
    }

    signInCard(parts, y) {
      const u = n => this.u(n), pad = u(12), w = this.cw - 2 * pad, bh = u(40);
      const list = signInList(this.scene.bridge.signInWith);
      return this.block(parts, y, (top, out) => {
        list.forEach((p, i) => {
          const c = this.chip(this.cw / 2, top + bh / 2 + i * (bh + u(8)), w, bh, p.label, { on: p.on, size: 13, onClick: () => this.signIn(p.id, c) });
          out.push(...c.parts);
        });
        return list.length * bh + (list.length - 1) * u(8);
      });
    }

    /**
     * Signed in, the account card (Madden, Jan 2, mockup https://claude.ai/artifact/25tgjtmWF1tfq2oBmVevoN): the level ribbon (number only),
     * the name with a pencil beside it (PICK A PLAYER NAME or CHANGE MY NAME), how this phone plays, the points, SHARE in the upper right
     * (SHARE MY RANK), then ACCOUNT AND LINKS, which opens the account and linking buttons inside the card and closes them again (the Pulse
     * box's slide; the cards under it move with it). Open or closed carries over to the next drawing.
     */
    accountTop(parts, y, profile) {
      const u = n => this.u(n), pad = u(12), w = this.cw - 2 * pad, bh = u(40), S = u(56), scene = this.scene, tk = this.tk;
      if (this.acctOpen === undefined) this.acctOpen = false;
      const card = scene.add.graphics(), out = [], top = y + pad;
      parts.push(card);
      // the ribbon, or the player's picture before the engine has sent a level
      if (typeof profile.level === 'number') out.push(...this.ribbon(u(12), top, S, profile.level));
      else {
        const pic = GB.CONFIG.player.avatar, key = scene.textures && scene.textures.exists(pic) ? pic : 'ui/avatar-guest';
        out.push(
          scene.add.image(u(12) + S / 2, top + S / 2, key).setDisplaySize(S, S),
          scene.add
            .image(u(12) + S / 2, top + S / 2, 'ui/ring')
            .setDisplaySize(S, S)
            .setTint(GB.Tokens.num(this.gold()))
        );
      }
      // SHARE in the upper right: the website's Share button (liquidity/share.css .lq-share-native), compact, filled, its icon before the word
      const sw = u(86), sh = u(30), share = profile.canShareRank;
      if (share) {
        const sx = this.cw - pad - sw / 2, sy = top + sh / 2;
        const c = this.chip(sx, sy, sw, sh, 'SHARE', { on: true, size: 12, onClick: () => this.accountAction('share-rank', c) });
        const lw = typeof c.label.width === 'number' ? c.label.width : u(40), iw = u(13), gapI = u(6), x0 = sx - (iw + gapI + lw) / 2;
        c.label.setX(x0 + iw + gapI + lw / 2);
        out.push(...c.parts, this.shareIcon(x0 + iw / 2, sy, iw, this.tk.accInk));
      }
      // the name, with its pencil (only where the player may name themselves)
      const x = u(12) + S + u(12), pen = profile.canShare, penR = u(13);
      const room = this.cw - x - (share ? sw + u(12) : pad) - (pen ? 2 * penR + u(8) : 0);
      const nameY = top + sh / 2 - u(11);   // the first line's middle level with SHARE's, as in the Shop (Madden, Jan 2)
      const nameText = this.say(x, nameY, profile.name || GB.CONFIG.player.name, { size: 18, bold: true, wrap: room });
      out.push(nameText);
      const nameH = this.textH(nameText, u(22));
      if (pen) {
        const nw = Math.min(room, typeof nameText.width === 'number' && nameText.width > 0 ? nameText.width : room);
        out.push(...this.penButton(x + nw + u(8) + penR, nameY + Math.min(nameH, u(22)) / 2, penR, (profile.guest || profile.unnamed) ? 'pick-name' : 'change-name'));
      }
      const subWords = profile.guest ? 'Playing for points' : profile.emailSignedIn ? 'Signed in with email' : 'Signed in';
      const sub = this.say(x, nameY + u(2) + nameH, subWords, { size: 12, color: 'mut', wrap: this.cw - x - pad });
      out.push(sub);
      let at = Math.max(top + S, nameY + u(2) + nameH + this.textH(sub, u(16)) + u(4));
      if (typeof profile.points === 'number') {
        out.push(this.say(u(12), at + u(10), `${Number(profile.points).toLocaleString('en-US')} points`, { size: 22, bold: true, color: this.gold() }));
        at += u(40);
      }
      // ACCOUNT AND LINKS, the same size and shape as the buttons under it, with the Pulse box's arrow (only when there is something inside)
      const list = this.accountButtons(profile);
      let arrow = null;
      if (list.length) {
        at += u(2);
        const opener = this.chip(this.cw / 2, at + bh / 2, w, bh, 'ACCOUNT AND LINKS', { on: false, size: 13, onClick: () => this.toggleAccount() });
        arrow = this.arrow(this.cw - pad - u(22), at + bh / 2, this.acctOpen);
        out.push(...opener.parts, arrow);
        at += bh;
      }
      const shut = at - top;
      // the buttons inside, drawn open or closed (hidden, and out of reach of taps, while closed)
      const inside = [];
      if (list.length) at += u(12);
      list.forEach((bt, i) => {
        if (i) at += u(8);
        if (bt.note) {   // a muted line, no button
          const t = this.say(pad, at, bt.label, { size: 12, color: 'mut', wrap: w });
          const th = this.textH(t, u(16));
          inside.push({ parts: [t], top: at - top, h: th });
          at += th;
          return;
        }
        if (bt.quiet) {   // Sign out on this phone: a plain underlined line, a little apart
          at += u(6);
          const t = this.say(this.cw / 2, at + u(10), bt.label, { size: 14, color: 'mut', ox: 0.5, oy: 0.5, align: 'center' });
          const line = scene.add.graphics();
          const tw = typeof t.width === 'number' ? t.width : u(150);
          line.lineStyle(u(1), GB.Tokens.num(tk.mut), 1).lineBetween(this.cw / 2 - tw / 2, at + u(19), this.cw / 2 + tw / 2, at + u(19));
          const hit = scene.add.rectangle(this.cw / 2, at + u(10), Math.max(tw + u(24), u(120)), u(36), 0xffffff, 0.001).setInteractive({ useHandCursor: true });
          this.onTap([hit], () => { if (scene.sfx) scene.sfx.click(); this.accountAction(bt.name, { label: t, setLabel: v => t.setText(v) }); });
          inside.push({ parts: [t, line, hit], top: at - top, h: u(24) });
          at += u(24);
          return;
        }
        const from = at;
        const c = this.chip(this.cw / 2, at + bh / 2, w, bh, bt.label, { on: bt.on, size: 13, silent: !!bt.done, onClick: () => { if (!bt.done) this.accountAction(bt.name, c); } });
        if (bt.done) c.parts.forEach(o => o.setAlpha && o.setAlpha(DONE_ALPHA));
        const one = c.parts.slice();
        at += bh;
        if (bt.under) {   // one short muted line that belongs to the button above it
          const line = this.say(pad, at + u(6), bt.under, { size: 12, color: 'mut', wrap: w });
          one.push(line);
          at += u(6) + this.textH(line, u(16)) + u(2);
        }
        inside.push({ parts: one, top: from - top, h: at - from, done: !!bt.done });
      });
      const open = list.length ? at - top : shut;
      parts.push(...out, ...inside.flatMap(r => r.parts));
      this.acct = { card, y, pad, shut, open, inside, arrow, end: parts.length, t: this.acctOpen ? 1 : 0, built: this.acctOpen ? 1 : 0 };
      this.poseAccount(this.acct.t);
      return y + 2 * pad + (this.acctOpen ? open : shut);
    }

    /**
     * The buttons inside the account card, in order: SAVE YOUR PROGRESS (or SIGNED IN), the leaderboard switch, LINK ANOTHER APP with the apps
     * already linked under it, the wallet buttons, the player id on test pages, DELETE SOME DATA, DELETE ACCOUNT, then Sign out on this phone.
     * The name and SHARE MY RANK live on the card itself now. Each shows only when the host says it can.
     */
    accountButtons(profile) {
      const short = a => (GB.WalletLink ? GB.WalletLink.short(a) : a), list = [];
      if (profile.note) list.push({ note: true, label: String(profile.note) });   // the host's plain message (no counted rounds left today)
      if (profile.canSave) list.push({ name: 'save-progress', label: 'SAVE YOUR PROGRESS', on: true, under: 'Kids: use a parent\u2019s email.' });
      else if (profile.emailSignedIn) list.push({ name: 'signed-in', label: 'SIGNED IN', on: false, done: true });   // greyed out, nothing to tap
      if (profile.canShare && !(profile.guest || profile.unnamed))
        list.push({
          name: 'leaderboards-toggle',
          label: profile.onLeaderboards ? 'SHOW ME ON LEADERBOARDS: ON' : 'SHOW ME ON LEADERBOARDS: OFF',
          on: profile.onLeaderboards === true,
        });
      if (profile.canLink) list.push({ name: 'link-code', label: 'LINK ANOTHER APP', on: true, under: this.linkedLine(profile) });
      if (profile.canWallet) {   // web only: cards held in the player's own wallet show in the collection
        const wlt = (profile.wallets || [])[0];
        list.push(wlt ? { name: 'unlink-wallet', label: 'UNLINK WALLET', on: false, under: short(wlt) } : { name: 'link-wallet', label: 'LINK A WALLET', on: false });
      }
      if (profile.canAwardWallet) {   // listed accounts only (the engine's award list): where Originals found in a round are sent
        const a = profile.awardWallet;
        list.push({ name: 'award-wallet', label: a ? 'CHANGE AWARD WALLET' : 'ADD AWARD WALLET', on: false, under: a ? `Originals go to ${short(a)}` : null });
      }
      // test pages only (*.pages.dev): the player id, so it can go on the engine's award list
      const testPage = typeof location !== 'undefined' && /\.pages\.dev$/.test(location.hostname || '');
      if (testPage && profile.playerId && !profile.guest) list.push({ name: 'player-id', label: `PLAYER ID \u2026${String(profile.playerId).slice(-4)}  (TAP TO COPY)`, on: false });
      if (profile.canDelete && profile.canDeleteSome) list.push({ name: 'data-choices', label: 'DELETE SOME DATA', on: false });
      if (profile.canDelete) list.push({ name: 'delete-account', label: 'DELETE ACCOUNT', on: false, apart: true });
      if (profile.canSignOut) list.push({ name: 'sign-out', label: 'Sign out on this phone', quiet: true });
      return list;
    }

    /** The pencil beside the name: a small gold ring with Trip Sheet's pencil (app-source/cards.js PEN) drawn in it; a tap is the name action. */
    penButton(cx, cy, r, action) {
      const u = n => this.u(n), scene = this.scene, gold = GB.Tokens.num(this.gold()), g = scene.add.graphics(), k = r / 12;
      g.lineStyle(u(1.7), gold, 1).strokeCircle(cx, cy, r - u(1));
      // the pencil (24 x 24 drawing, centred): its body, and the line under it
      const P = (x, y2) => ({ x: cx + (x - 12) * k * 0.62, y: cy + (y2 - 12) * k * 0.62 });
      g.lineStyle(u(1.8), gold, 1);
      const pts = [P(16.5, 3.5), P(19.5, 6.5), P(7, 19), P(3, 20), P(4, 16)];
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); pts.slice(1).forEach(p => g.lineTo(p.x, p.y)); g.closePath(); g.strokePath();
      const a = P(12, 20), b = P(21, 20); g.lineBetween(a.x, a.y, b.x, b.y);
      const hit = scene.add.rectangle(cx, cy, 2 * r + u(12), 2 * r + u(12), 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      this.onTap([hit], () => { if (scene.sfx) scene.sfx.click(); this.accountAction(action, { label: { text: '' }, setLabel: () => {} }); });
      return [g, hit];
    }

    /** The share icon of the website's Share button (liquidity/share.mjs SHARE_ICONS.share: an arrow up out of a tray), size wide, centred. */
    shareIcon(cx, cy, size, color) {
      const u = n => this.u(n), g = this.scene.add.graphics(), k = size / 24, P = (x, y) => [cx + (x - 12) * k, cy + (y - 12) * k];
      g.lineStyle(u(1.8), GB.Tokens.num(color), 1);
      g.lineBetween(...P(12, 3), ...P(12, 15));
      g.beginPath(); g.moveTo(...P(7.5, 7.5)); g.lineTo(...P(12, 3)); g.lineTo(...P(16.5, 7.5)); g.strokePath();
      g.beginPath(); g.moveTo(...P(5, 11)); g.lineTo(...P(5, 21)); g.lineTo(...P(19, 21)); g.lineTo(...P(19, 11)); g.strokePath();
      return g;
    }

    /** The Pulse box's arrow (Trip Sheet's up chevron), pointing down while closed. */
    arrow(x, y, up) {
      const u = n => this.u(n), aw = u(PULSE_ARROW_PX) / 2 + u(1), g = this.scene.add.graphics().setPosition(x, y);
      g.lineStyle(u(2.2), GB.Tokens.num(this.gold()), 1).beginPath();
      g.moveTo(-aw, aw / 2); g.lineTo(0, -aw / 2); g.lineTo(aw, aw / 2); g.strokePath();
      return g.setAngle(up ? 0 : 180);
    }

    /** Lay the account card out at t (0 closed, 1 open): its height, each button showing as the card reaches it, and the cards under it following. */
    poseAccount(t) {
      const a = this.acct;
      if (!a) return;
      a.t = t;
      const e = GB.Drawer.ease(Math.min(1, Math.max(0, t))), inner = a.shut + (a.open - a.shut) * e, h = inner + 2 * a.pad;
      if (a.card.clear) a.card.clear();
      GB.Drawer.drawCard(this.scene, a.card, this.tk, n => this.u(n), 0, a.y, this.cw, h);
      a.inside.forEach(r => {
        const seen = Math.min(1, Math.max(0, (inner - r.top) / r.h)) * e;
        r.parts.forEach(o => { if (o.setVisible) o.setVisible(seen > 0.01); if (o.setAlpha) o.setAlpha(seen * (r.done ? DONE_ALPHA : 1)); });
      });
      const builtInner = a.built ? a.open : a.shut, dy = inner - builtInner;
      (a.after || []).forEach(s => { s.o.y = s.y + dy; });
      a.h = h;
    }

    /** ACCOUNT AND LINKS: the card slides open or shut (0.32 s, the core curve) with the arrow turning (0.25 s); drawn afresh once it settles. Instant with Motion effects off. */
    toggleAccount() {
      const a = this.acct, scene = this.scene;
      if (!a || !a.arrow) return;
      this.acctOpen = !this.acctOpen;
      const to = this.acctOpen ? 1 : 0, from = a.t, from0 = a.arrow.angle || (to ? 180 : 0);
      if (this.acctRun && scene.tweens && scene.tweens.killTweensOf) scene.tweens.killTweensOf(this.acctRun);
      const base = this.contentH - (a.built ? a.open : a.shut);   // the page's height without the card's inside
      const settle = () => { this.acctRun = null; this.render(); };   // the same layout, drawn afresh in its new state
      if (!GB.Motion.on(scene) || !scene.tweens || !scene.tweens.add) { settle(); return; }
      this.contentH = base + Math.max(a.open, a.built ? a.open : a.shut);
      if (this.drawer && this.drawer.contentChanged) this.drawer.contentChanged();
      const ease = GB.Drawer.bezier ? GB.Drawer.bezier(0.25, 0.1, 0.25, 1) : (v => v);
      const run = this.acctRun = { ms: 0 }, total = Math.max(PULSE_SLIDE_MS, PULSE_ARROW_MS);
      scene.tweens.add({ targets: run, ms: total, duration: total, ease: 'Linear',
        onUpdate: () => {
          this.poseAccount(from + (to - from) * Math.min(1, run.ms / PULSE_SLIDE_MS));
          a.arrow.setAngle(from0 + ((to ? 0 : 180) - from0) * ease(Math.min(1, run.ms / PULSE_ARROW_MS)));
        },
        onComplete: () => { if (this.acctRun === run) settle(); } });
    }

    /** A guest's own phone: CLEAR THIS PHONE, as Trip Sheet's "Clear this device" (the host confirms, wipes this phone's game data and starts again). */
    phoneCard(parts, y) {
      const u = n => this.u(n), pad = u(12), w = this.cw - 2 * pad, bh = u(40);
      return this.block(parts, y, (top, out) => {
        out.push(this.label(pad, top, 'This phone'));
        const at = top + u(22);
        const c = this.chip(this.cw / 2, at + bh / 2, w, bh, 'CLEAR THIS PHONE', { on: false, size: 13, onClick: () => this.accountAction('clear-phone', c) });
        out.push(...c.parts);
        const line = this.say(pad, at + bh + u(6), 'Removes this phone\u2019s scores, cards and best times. Settings stay.', { size: 12, color: 'mut', wrap: w });
        out.push(line);
        return at + bh + u(6) + this.textH(line, u(16)) + u(2) - top;
      });
    }

    /** "Linked: Giddy's Blinko · Trip Sheet": each app on this account once (the host names them, profile.linkedApps), or nothing when the host gives none. */
    linkedLine(profile) {
      const names = Array.isArray(profile.linkedApps) ? profile.linkedApps.filter(n => typeof n === 'string' && n) : [];
      return names.length ? 'Linked: ' + names.join(' \u00b7 ') : '';
    }

    accountAction(name, chip) {
      if (this.scene.bridge.action(name, {})) return;
      const was = chip.label.text;
      chip.setLabel('COMING SOON');
      if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(SOON_MS, () => { if (this.isOpen && chip.label.scene) chip.setLabel(was); });
    }

    /** The host may take the tap (its own sign-in screen); without one, the button says COMING SOON for a moment. */
    signIn(provider, chip) {
      if (this.scene.bridge.action('sign-in', { provider })) return;
      const was = chip.label.text;
      chip.setLabel('COMING SOON');
      if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(SOON_MS, () => { if (this.isOpen && chip.label.scene) chip.setLabel(was); });
    }

    benefitsCard(parts, y) {
      const u = n => this.u(n), g = this.scene.add.graphics(), tk = this.tk;
      return this.block(parts, y, (top, out) => {
        out.push(this.label(u(12), top, 'Coming with accounts'));
        let at = top + u(22);
        BENEFITS.forEach(t => {
          const line = this.say(u(34), at, t, { size: 13, wrap: this.cw - u(34) - u(24) });
          g.lineStyle(u(2), GB.Tokens.num(tk.good), 1).beginPath().moveTo(u(14), at + u(8)).lineTo(u(18), at + u(12)).lineTo(u(25), at + u(4)).strokePath();
          out.push(line);
          at += this.textH(line, u(18)) + u(8);
        });
        out.push(g);
        return at - top - u(8);
      });
    }

    recordCard(parts, y) {
      const u = n => this.u(n), f = this.figures();
      return this.block(parts, y, (top, out) => {
        let at = top;
        const note = GB.SyncNote.describe(this.scene.bridge.homeStats());   // whose numbers these are, in the home screen's words ("This phone only", "Last synced 4:20 PM", "Points pending")
        if (note) { out.push(this.label(u(12), at, note.label)); at += u(22); }
        const colW = (this.cw - u(24)) / 3;
        [['Best time', f.time], ['Record', f.record], ['Best score', f.score]].forEach(([l, v], i) => {
          const cx = u(12) + colW * (i + 0.5);
          out.push(this.say(cx, at, l, { size: 11, bold: true, color: 'mut', upper: true, ox: 0.5, align: 'center' }));
          out.push(this.say(cx, at + u(18), v, { size: 20, bold: true, color: this.gold(), ox: 0.5, align: 'center' }));
        });
        const foot = this.say(u(12), at + u(50), f.note, { size: 12, color: 'mut', wrap: this.cw - u(24) });
        out.push(foot);
        return at + u(50) + this.textH(foot, u(16)) + u(2) - top;
      });
    }

    rankCard(parts, y) {
      const u = n => this.u(n), scene = this.scene, bh = u(36), bw = u(76);
      return this.block(parts, y, (top, out) => {
        const h = u(42);
        out.push(scene.add.image(u(12) + u(14), top + h / 2, 'ui/icon-trophy').setDisplaySize(u(26), u(26)));
        const room = this.cw - u(54) - bw - u(24);   // between the trophy and the OPEN button; a longer line slides back and forth instead of running under the button
        out.push(GB.ui.fit(scene, this.say(u(54), top + u(2), 'Leaderboard', { size: 14, bold: true }), room, { mode: 'scroll' }));
        out.push(GB.ui.fit(scene, this.say(u(54), top + u(22), this.rank ? `You are #${this.rank.rank} this week` : 'Top points and times', { size: 12, color: 'mut' }), room, { mode: 'scroll' }));
        const c = this.chip(this.cw - u(12) - bw / 2, top + h / 2, bw, bh, 'OPEN', { size: 13, onClick: () => scene.openDrawerScreen('leaderboard', { from: 'profile' }) });
        out.push(...c.parts);
        return h;
      });
    }

    cardsCard(parts, y, signed) {
      const u = n => this.u(n), c = this.cardsFound(), w = this.cw - u(24), bh = u(40);
      return this.block(parts, y, (top, out) => {
        out.push(this.label(u(12), top, 'Cards'));
        out.push(
          this.say(
            this.cw - u(12),
            top - u(1),
            `${c.found} of ${c.total} found${signed && this.scene.bridge.profile.cards ? '' : ' (this device)'}`,
            { size: 12, bold: true, ox: 1, align: 'right' }
          )
        );
        const line = this.say(u(12), top + u(22), c.found >= c.total ? 'Every card found!' : 'Cards you have not found yet are waiting in the crates.', { size: 12, color: 'mut', wrap: w });
        out.push(line);
        let at = u(22) + this.textH(line, u(16)) + u(10);   // under the line, however many lines it wrapped to
        const only = signed ? this.phoneOnlyNames() : [];   // cards this phone has that the account doesn't: marked, so they never look saved
        if (only.length) {
          const warn = this.say(
            u(12),
            top + at - u(4),
            `Only on this phone: ${only.join(', ')}. ${only.length === 1 ? 'It joins' : 'They join'} your account when you catch ${only.length === 1 ? 'it' : 'them'} again in a round that counts.`,
            { size: 12, bold: true, color: this.gold(), wrap: w }
          );
          out.push(warn);
          at += this.textH(warn, u(16)) + u(6);
        }
        const b = this.chip(this.cw / 2, top + at + bh / 2, w, bh, 'OPEN COLLECTION', { size: 13, onClick: () => this.openCollection() });
        out.push(...b.parts);
        return at + bh;
      });
    }

    /** The collection is a screen of its own: the drawer slides away first, then it opens as it does from the home screen. */
    openCollection() {
      const scene = this.scene;
      this.close();
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, () => { if (scene.state === 'menu' && !scene.drawers.engaged) scene.openCards(); });
    }

    backCard(parts, y) {
      const u = n => this.u(n), scene = this.scene, bh = u(36), bw = u(116);
      return this.block(parts, y, (top, out) => {
        out.push(this.label(u(12), top, 'Card back'));
        const nm = this.say(u(12), top + u(18), this.cardBackName(), { size: 16, bold: true, wrap: this.cw - bw - u(36) });
        out.push(nm);
        const h = Math.max(u(42), u(20) + this.textH(nm, u(20)));   // a name that wraps to two lines gets its own room, so it never touches the card's edge
        const c = this.chip(this.cw - u(12) - bw / 2, top + h / 2, bw, bh, 'THEME STORE', { size: 12, onClick: () => scene.openDrawerScreen('themes', { from: 'profile' }) });
        out.push(...c.parts);
        return h;
      });
    }

    charactersCard(parts, y) {
      const u = n => this.u(n), scene = this.scene, themes = (scene.themes || []).slice().sort((a, b) => (b.id === 'giddy') - (a.id === 'giddy'));   // Giddy first
      return this.block(parts, y, (top, out) => {
        out.push(this.label(u(12), top, 'Characters'));
        const colW = (this.cw - u(24)) / Math.max(1, themes.length), R = u(26), cy = top + u(24) + R;
        themes.forEach((t, i) => {
          const cx = u(12) + colW * (i + 0.5), name = (t.character && t.character.name) || t.id, locked = !!t.locked;
          const pic = scene.add.image(cx, cy, GB.texKey(t, t.images && t.images.avatar ? 'avatar' : 'hero')).setDisplaySize(2 * R, 2 * R);
          const ring = scene.add.image(cx, cy, 'ui/ring').setDisplaySize(2 * R + u(8), 2 * R + u(8)).setTint(scene.menu && scene.menu.accent ? scene.menu.accent(t) : GB.Tokens.num(this.gold()));
          const parts2 = [pic, ring];
          (this.characterParts || (this.characterParts = {}))[t.id] = { pic, ring, R };   // the unlock plays on these (celebrate)
          if (locked) {   // dimmed with a padlock, as on the home screen
            pic.setAlpha(0.5).setTint(0x9a90bd);
            parts2.push(scene.add.image(cx, cy, 'ui/icon-bg').setDisplaySize(R, R), scene.add.image(cx, cy, 'ui/lock').setDisplaySize(R * 0.66, R * 0.66));
          }
          const nm = this.say(cx, cy + R + u(10), name, { size: 13, bold: true, ox: 0.5, align: 'center' });
          const price = locked && scene.bridge.characterPrice ? scene.bridge.characterPrice(t.id) : null;   // on its own line, so three columns fit a small screen
          const st = this.say(
            cx,
            cy + R + u(28),
            locked
              ? price
                ? 'Locked\n' + price.toLocaleString('en-US') + ' pts'
                : 'Locked'
              : t.id === scene.theme.id
                ? 'Playing'
                : 'Open',
            { size: 11, color: t.id === scene.theme.id ? this.gold() : 'mut', ox: 0.5, align: 'center', spacing: 1 }
          );
          GB.ui.fit(scene, st, colW - u(6));
          const hit = scene.add.rectangle(cx, cy + u(14), colW - u(6), 2 * R + u(64), 0xffffff, 0.001).setInteractive({ useHandCursor: true });
          this.onTap([hit], () => this.pickCharacter(t, parts2, st));
          out.push(...parts2, nm, st, hit);
        });
        const note = this.say(u(12), cy + R + u(66), 'Tap a character to play as them. Locked ones open when your account unlocks them.', { size: 12, color: 'mut', wrap: this.cw - u(24) });
        out.push(note);
        return cy + R + u(66) - top + this.textH(note, u(16));
      });
    }

    /** Held back while an unlock is playing (a redraw would wipe the portrait mid-show), then done once. */
    render() {
      if (this.celebrating) { this.stale = true; return; }
      super.render();
    }

    /**
     * The host has just unlocked a character the player asked for from this drawer: the list redraws with them open, then the padlock pops off their picture
     * and the picture comes up and slams back with a shake and sparks (GB.UnlockFx, the same unlock every collectable plays).
     */
    celebrate(id) {
      if (!this.isOpen) return false;
      this.render();
      const got = this.characterParts && this.characterParts[id];
      if (!got) return false;
      const scene = this.scene, { pic, ring, R } = got, home = pic.parentContainer;
      const lock = [scene.add.image(pic.x, pic.y, 'ui/icon-bg').setDisplaySize(R, R), scene.add.image(pic.x, pic.y, 'ui/lock').setDisplaySize(R * 0.66, R * 0.66)];
      if (home && home.add) lock.forEach(o => home.add(o));
      this.celebrating = true;
      GB.UnlockFx.play(scene, { items: [pic, ring], lock, destroyLock: true, spark: { parent: home || null, x: pic.x, y: pic.y, w: 2 * R + this.u(8), h: 2 * R + this.u(8) }, onDone: () => {
        this.celebrating = false;
        if (this.stale) { this.stale = false; this.render(); }
      } });
      return true;
    }

    /**
     * A tap on a character. Open: the home screen switches to them and the drawer closes. Locked: the host may show its own unlock screen
     * (onAction('unlock-character')); the picture always shakes first (with its sound), then the host is told.
     */
    pickCharacter(theme, pieces, status) {
      const scene = this.scene;
      if (!theme.locked) {
        if (scene.sfx) scene.sfx.click();
        if (scene.menu && scene.menu.select) scene.menu.select(theme);
        this.close();
        return;
      }
      if (scene.sfx && scene.sfx.rattle) scene.sfx.rattle(0.35);   // the reject always plays first; the host may then offer to unlock
      if (scene.menu && scene.menu.shake) scene.menu.shake(pieces);
      const ask = () => scene.bridge.action('unlock-character', { id: theme.id });
      if (scene.time && scene.time.delayedCall) scene.time.delayedCall(450, ask); else ask();
    }
  }

  GB.AccountScreen = AccountScreen;
})(globalThis.GBlinko = globalThis.GBlinko || {});
