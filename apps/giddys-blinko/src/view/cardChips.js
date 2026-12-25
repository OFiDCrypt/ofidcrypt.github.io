/**
 * CARD CHIPS: a small card in the top right, under the timer, for every card caught during a round (suspense reveal, CONFIG.card.revealMode).
 * A common card was revealed the moment it was caught, so its chip shows the face. An uncommon or rare card is kept face down with a pulsing gold edge:
 * the player knows it was something special, not which, until the end-of-game reveal. The same chip look is used on the results screens.
 * The tray is off the screen when a round starts: it slides in from the right when the first card is caught (revealTray), and at the end it glides
 * into the results (dockInto), gathering the cards of one kind into a stack on the way (gather).
 *   chips.revealTray()                        slide the (empty) tray in; safe to call again
 *   chips.add(kind, { held, from, hidden })   a card was caught (held = keep it face down); it takes the next slot
 *   chips.where(item) / chips.show(item)      where a reserved slot is, and make its chip appear once the card has landed
 *   chips.pin()                               every frame: keep the tray still on the screen while the camera zooms
 *   chips.dockInto(board, landed)             glide into the results' tray, then gather
 *   chips.reset()  chips.setVisible(bool)
 *   GB.cardSuspense()  true in the suspense reveal mode
 *   GB.cardHeld(kind)  true when this card is kept face down until the end (suspense mode, uncommon and rare)
 */
(function (GB) {
  'use strict';

  const CHIP_W = 23, CHIP_H = 32, MAX = 4, RIGHT = 8, TOP = 47, CORNER = 7, WAIT_MS = 3600;   // RIGHT: the tray's gap to the right edge; TOP: its top below the top of the score bar; CORNER: both gaps once it is slid into the corner for the game-over close-up

  GB.cardSuspense = () => GB.CONFIG.card.revealMode === 'suspense';
  GB.cardHeld = kind => GB.cardSuspense() && !!GB.CONFIG.card.rarities[kind.rarity].held;   // from the rarity table

  /** One chip's pieces, centred on (0, 0) in a container: the card (face or back) and, when it is held, a gold edge that pulses. */
  GB.cardChip = function cardChip(scene, kind, { held, w = CHIP_W, h = CHIP_H, pulse = true }) {
    const key = held ? (GB.cardBackKey ? GB.cardBackKey(scene, kind) : GB.texKey(scene.theme, 'cardBack')) : GB.texKey(scene.theme, kind.slot), box = scene.add.container(0, 0);
    const card = scene.add.image(0, 0, key).setDisplaySize(w, h);
    const edge = scene.add.graphics();
    if (held) { if (pulse) GB.heldEdge.attach(scene, edge, () => ({ x: 0, y: 0, w, h })); else edge.lineStyle(2, 0xf5c542, 1).strokeRoundedRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 4); }   // gold and pearl take turns, the same for an uncommon and a rare
    else edge.lineStyle(1, 0xffffff, 0.35).strokeRoundedRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 4);
    box.add([card, edge]);
    return box;
  };

  class CardChips {
    constructor(scene) {
      this.scene = scene; this.items = []; this.more = null; this.shown = false; this.docking = false; this.pinned = false; this.epoch = 0; this.trayIn = false; this.sliding = false; this.pending = 0;
      // Everything lives in one container, so the whole tray can be kept still on the screen while the camera zooms (pin) and can glide into the results (dockInto).
      this.root = scene.add.container(0, 0).setDepth(16.5);
      const key = GB.CardTray.ensure(scene);
      this.tray = key ? scene.add.image(0, 0, key).setVisible(false) : null;
      if (this.tray) { this.tray.setDisplaySize(GB.CardTray.GEOM.w + GB.CardTray.MARGIN * 2, GB.CardTray.GEOM.h + GB.CardTray.MARGIN * 2); this.root.add(this.tray); }
    }

    /** The tray slides in from the right edge the first time a card is caught (instantly without motion effects). */
    revealTray() {
      if (this.trayIn) return;
      this.trayIn = true;
      this.layout();
      const scene = this.scene, tray = this.tray, b = this.trayBox();
      if (!tray || !scene.tweens || !GB.Motion.on(scene)) return;
      this.sliding = true;
      tray.setPosition(b.cx + GB.CONFIG.width - b.left + 20, b.cy).setAlpha(0.3);
      scene.tweens.add({ targets: tray, x: b.cx, alpha: 1, duration: 460, ease: 'Back.easeOut', onComplete: () => { this.sliding = false; tray.setPosition(b.cx, b.cy).setAlpha(1); } });
    }

    /**
     * Called every frame. While the camera is zoomed on the character (the game-over close-up) the tray is drawn smaller and moved so it stays where it is on the
     * screen, in the top right corner, instead of being zoomed off with the rest of the picture.
     */
    pin() {
      const cam = this.scene.cameras && this.scene.cameras.main;
      if (!cam || !cam.zoom || this.docking || !this.root) return;
      const k = (this.scene.res || 1) / cam.zoom, c = cam.midPoint || { x: GB.CONFIG.width / 2, y: GB.View.centerY() };
      if (Math.abs(k - 1) < 1e-4 && !this.raised) return;
      this.pinned = Math.abs(k - 1) > 1e-4;
      // In the close-up it also slides up and right into the very corner, so the game-over message under it is clear (t: 0 not zoomed, 1 fully zoomed).
      // It stays up there while the camera zooms back out, and glides from there straight into the results (dock), so it never slides back first.
      const t = this.raised = Math.max(this.raised || 0, GB.clamp01((1 / k - 1) / 1.4)), up = (TOP - CORNER) * t, right = (RIGHT - CORNER) * t;   // in the corner the gap above and the gap to the right are the same (CORNER)
      this.root.setScale(k).setPosition(c.x - GB.CONFIG.width / 2 * k + right * k, c.y - GB.View.centerY() * k - up * k);
    }

    /**
     * The round is over and the results are up: the tray glides to `board` ({ x, y, s }: the centre of the results' own tray, and how much bigger it is) and
     * then lets go, `landed` runs as it arrives. With nothing to dock to (or nothing caught) it just fades away.
     */
    dockInto(board, landed) {
      // A card caught in the last moments is still being revealed below the timer: the glide waits (at most WAIT_MS) until it has landed in its slot.
      const scene = this.scene, epoch = this.epoch, started = scene.time ? scene.time.now : 0;
      if (this.pending > 0 && scene.time && scene.time.now - started < WAIT_MS) {
        const tick = () => {
          if (this.epoch !== epoch) return;   // a new round has begun
          if (this.pending > 0 && scene.time.now - started < WAIT_MS) scene.time.delayedCall(100, tick); else this.dock(board, landed);
        };
        scene.time.delayedCall(100, tick);
        return;
      }
      this.dock(board, landed);
    }

    /** One card is on its way (a reveal has begun) / has landed or was dropped. The glide to the results waits for the count to reach zero. */
    expect(n) { this.pending = Math.max(0, this.pending + n); }

    dock(board, landed) {
      const scene = this.scene, root = this.root, b = this.trayBox();
      const finish = () => { this.root.setVisible(false); this.docking = false; if (landed) landed(); };
      if (!this.shown || !board || !this.items.length || !scene.tweens || !GB.Motion.on(scene)) { this.docking = true; finish(); return; }
      this.docking = true;
      this.pinned = false;
      scene.tweens.add({ targets: root, x: board.x - board.s * b.cx, y: board.y - board.s * b.cy, scaleX: board.s, scaleY: board.s, duration: 700, ease: 'Cubic.easeInOut', onComplete: () => {
        // The cards landed in the order they were caught. Now the same kind are gathered into one stack, one card after another, and each kind takes
        // the place it has on the results (board.slotOf(kindId) is that cut-out, counted from the left).
        this.gather(board.slotOf, () => {
          scene.tweens.add({ targets: root, alpha: 0, duration: 200, onComplete: finish });
          scene.tweens.add({ targets: this.items.map(it => it.box), scale: 1.15, duration: 200 });   // grow to the size of the results' cards while the two trade places
          if (landed) { const f = landed; landed = null; f(); }   // the results' own tray fades in underneath as this one fades out
        });
      } });
    }

    /** The centre (game units) of the cut-out `j` counted from the left. */
    slotX(j) { const g = GB.CardTray.GEOM, b = this.trayBox(); return b.left + g.pad + g.slotW / 2 + j * (g.slotW + g.gap); }

    /**
     * Each chip glides to its kind's place, one after another in the order they were caught: the cards of one kind pile up in one cut-out (the
     * newest on top, each a little offset) and the others slide into theirs. Chips that already sit in their place stay put. `done` runs after.
     */
    gather(slotOf, done) {
      const scene = this.scene, n = this.items.length, first = Math.max(0, n - MAX);
      const chips = this.items.slice(first).map((it, k) => ({ it, from: MAX - (n - first) + k })).filter(c => !c.it.hidden);   // left to right, as they sit (fewer than four sit at the right)
      if (!slotOf || !chips.length) { done(); return; }
      this.sorting = true;   // a card landing late must not snap the chips back (layout waits)
      const end = done; done = () => { this.sorting = false; end(); };
      const seen = {}, moves = [];
      chips.forEach(c => {
        const j = slotOf(c.it.kind.id);
        if (j == null || j < 0) return;
        const depth = seen[j] = (seen[j] || 0) + 1;   // 1: the first card of its kind (it takes the place), more: they pile onto it
        moves.push({ c, j, depth, kind: c.it.kind.id, at: c.from });
      });
      const all = moves.filter(m => m.j !== m.at || m.depth > 1);
      if (!all.length) { done(); return; }
      // A card never slides under one that is still sitting in the place it is heading for: that card goes first, and two cards that change places go
      // at the same moment and cross in the middle. So the moves run in waves: a move may go once everything in its target place is a card of its own
      // kind (a pile) or is itself leaving in this same wave; a card joining a pile waits until the pile's first card has arrived.
      const here = moves.map(m => m.at), waves = [];
      let todo = all.slice();
      while (todo.length) {
        let set = todo.slice(), changed = true;
        while (changed) {
          changed = false;
          set = set.filter(m => {
            const blockers = moves.filter(o => o !== m && here[moves.indexOf(o)] === m.j && o.kind !== m.kind);
            const base = m.depth > 1 ? moves.find(o => o.depth === 1 && o.kind === m.kind) : null;
            const ok = blockers.every(o => set.includes(o)) && (!base || here[moves.indexOf(base)] === m.j);
            if (!ok) changed = true;
            return ok;
          });
        }
        if (!set.length) set = todo.slice();   // never expected; keeps it moving
        set.forEach(m => { here[moves.indexOf(m)] = m.j; });
        waves.push(set);
        todo = todo.filter(m => !set.includes(m));
      }
      const y = this.spot(0).y, STEP = 190, MOVE = 240;
      let left = all.length, t = 220;
      waves.forEach(set => {
        const place = set.filter(m => m.depth === 1), pile = set.filter(m => m.depth > 1);
        const heading = new Set(place.map(m => m.j));
        const firstAway = pile.filter(m => heading.has(m.at)), rest = pile.filter(m => !heading.has(m.at));   // a pile card sitting where another is heading leaves with it
        const fin = () => { if (--left === 0) this.later(180, done); };
        place.forEach((m, i) => this.hop(m, y, t, MOVE, i % 2 === 0 ? 1.3 : 0.88, fin));
        firstAway.forEach(m => this.hop(m, y, t, MOVE, 1.3, fin));
        rest.forEach((m, i) => this.hop(m, y, t + (i + (firstAway.length || place.length ? 1 : 0)) * STEP, MOVE, 1.3, fin));
        t += (rest.length + (firstAway.length || place.length ? 1 : 0) - (rest.length ? 0 : 1)) * STEP + MOVE + 60;
      });
    }

    /** One chip glides to its place (a pile is a little offset, newest on top), growing or shrinking a touch on the way so two that cross are told apart. */
    hop(m, y, delay, ms, pop, done) {
      const scene = this.scene, box = m.c.it.box, off = Math.min(m.depth - 1, 3) * 0.9;
      scene.tweens.add({ targets: box, x: this.slotX(m.j) - off, y: y - off, delay, duration: ms, ease: 'Quad.easeInOut',
        onStart: () => { if (this.root.bringToTop) this.root.bringToTop(box); },
        onComplete: done });
      scene.tweens.add({ targets: box, scale: pop, delay, duration: ms / 2, yoyo: true, ease: 'Sine.easeOut' });
    }

    trayBox() { const g = GB.CardTray.GEOM, left = GB.CONFIG.width - RIGHT - g.w, top = GB.View.top() + TOP; return { left, top, cx: left + g.w / 2, cy: top + g.h / 2 }; }

    later(ms, fn) { if (this.scene.time && this.scene.time.delayedCall) this.scene.time.delayedCall(ms, fn); else fn(); }

    /** Where chip number `i` from the right sits (game units). */
    spot(i) {
      const g = GB.CardTray.GEOM, b = this.trayBox();
      return { x: b.left + g.pad + g.slotW / 2 + (MAX - 1 - i) * (g.slotW + g.gap), y: b.top + g.pad + g.slotH / 2 };   // slot 0 is the newest, at the right end
    }

    /**
     * `hidden`: keep the slot but show nothing yet (a card is still being revealed and will shrink into it); call `show(item)` when it lands.
     * Returns the item, so `where(item)` can tell the card where its slot is.
     */
    add(kind, { held = false, from = null, hidden = false } = {}) {
      this.revealTray();
      const scene = this.scene, box = GB.cardChip(scene, kind, { held }).setVisible(this.shown && !hidden);
      this.root.add(box);
      const it = { kind, held, box, placed: false, from: hidden ? null : from, hidden };
      this.items.push(it);
      this.layout();
      return it;
    }

    /** The centre of an item's slot right now (game units), and the chip size. */
    where(it) { const p = this.spot(this.items.length - 1 - this.items.indexOf(it)); return { x: p.x, y: p.y, w: CHIP_W, h: CHIP_H }; }

    /** A reserved chip appears (the card has landed in its slot), with a small pop. */
    show(it) {
      it.hidden = false;
      if (!this.items.includes(it)) return;
      this.layout();
      const s = this.scene;
      if (s.tweens && GB.Motion.on(s) && it.box.visible) { it.box.setScale(1.25); s.tweens.add({ targets: it.box, scale: 1, duration: 160, ease: 'Back.easeOut' }); }
    }

    /** The newest MAX chips, right to left from the corner; older ones are counted in a small "+n" to their left. Each chip glides to its slot, so a newer chip never leaves an older one behind. */
    layout() {
      this.root.setVisible(this.shown && GB.cardSuspense() || this.docking);
      if (this.sorting) return;
      if (this.tray) { const b = this.trayBox(); this.tray.setVisible(this.shown && GB.cardSuspense() && this.trayIn); if (!this.sliding) this.tray.setPosition(b.cx, b.cy); }
      const scene = this.scene, n = this.items.length, fly = scene.tweens && GB.Motion.on(scene);
      this.items.forEach((it, k) => {
        const slot = n - 1 - k, on = slot < MAX, box = it.box, p = this.spot(slot);
        box.setVisible(on && this.shown && !it.hidden);
        if (!on) return;
        if (fly) scene.tweens.killTweensOf(box);
        if (!it.placed && it.from && fly) {   // a new chip flies up from the hand, a little big, and settles
          box.setPosition(it.from.x, it.from.y).setScale(1.8).setAlpha(0.2);
          scene.tweens.add({ targets: box, x: p.x, y: p.y, scale: 1, alpha: 1, duration: 420, ease: 'Quad.easeOut', onComplete: () => box.setPosition(p.x, p.y).setScale(1).setAlpha(1) });
        } else if (it.hidden) { box.setPosition(p.x, p.y);
        } else if (it.placed && fly && (box.x !== p.x || box.y !== p.y)) {
          scene.tweens.add({ targets: box, x: p.x, y: p.y, scale: 1, alpha: 1, duration: 160, ease: 'Quad.easeOut', onComplete: () => box.setPosition(p.x, p.y).setScale(1).setAlpha(1) });
        } else box.setPosition(p.x, p.y);
        it.placed = true;
      });
      if (this.more) { this.more.destroy(); this.more = null; }
      if (n > MAX) {
        const p = this.spot(0);   // the count sits just left of the tray
        this.more = GB.ui.text(scene, this.trayBox().left - 3, p.y, `+${n - MAX}`, { fontSize: '13px', fontStyle: 'bold', color: '#ffe9a8', stroke: '#000000', strokeThickness: 3 })
          .setOrigin(1, 0.5).setVisible(this.shown);
        this.root.add(this.more);
      }
    }

    setVisible(on) { this.shown = !!on; this.layout(); }

    /** Forget every chip (a new round, or back on the home screen). */
    reset() {
      if (this.scene.tweens) this.scene.tweens.killTweensOf(this.root);
      this.sorting = false; this.sliding = false; this.trayIn = false; this.pending = 0;
      if (this.scene.tweens && this.tray) this.scene.tweens.killTweensOf(this.tray);
      this.root.setAlpha(1).setScale(1).setPosition(0, 0).setVisible(false);
      this.docking = false; this.pinned = false; this.raised = 0; this.epoch = (this.epoch || 0) + 1;
      this.items.forEach(it => { if (this.scene.tweens) this.scene.tweens.killTweensOf(it.box); it.box.destroy(); });
      this.items = [];
      if (this.more) { this.more.destroy(); this.more = null; }
    }
  }

  GB.CardChips = CardChips;
  GB.CardChips.SIZE = { w: CHIP_W, h: CHIP_H };
})(globalThis.GBlinko = globalThis.GBlinko || {});
