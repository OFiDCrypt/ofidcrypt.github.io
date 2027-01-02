/**
 * The card collection screen, opened from the main menu. Cards the player owns show their
 * face and a count; the rest show a dark card back. Tap an owned card to see it large.
 * One page per collection (CONFIG.card.collections: Challengers, Heroes): a sideways swipe turns the page, the dots show where you are.
 * What a card is for is still to be decided; for now each one just scores its points.
 *
 * Giddy's Cards look (Madden, Dec 29): every page has the same header, modelled on the Bouncy emote page: the logo, one line naming the
 * section ("Heroes  ·  2 / 5 collected", "Bouncy emotes  ·  Series 1"), the section dots, "Page 1 of 17" and one short hint. The space
 * picture, the logo and where everything sits on this screen's shape come from view/cardBookLook.js (GB.CardBookLook); without that file
 * (or with CONFIG.cardBook.look.enabled false) the book keeps its old fixed layout (OLD_LAYOUT below).
 */
(function (GB) {
  'use strict';

  const COLS = 3;
  // The old fixed layout (the 640-high frame), used when the Giddy's Cards look is off: same shape as GB.CardBookLook.layout().
  const OLD_LAYOUT = { logo: { y: 44 }, series: 80, dots: 102, page: 125, hint: 148, back: 604, card: { w: 103, h: 144 }, rows: [175, 390], labels: { name: 16, tag: 34 } };
  const HINTS = {   // one short line under the page number (Madden, Dec 29: keep the line about cards dropping, drop the longer explanations)
    cards: 'Cards drop from chests. Tap one you own to look closer.',
    originals: 'Originals are rare drops. Tap one you own to look closer.',
    originalsHold: 'Originals are rare drops. Press and hold one to return it to the vault.',
  };
  /** The cards line, or while an offline swap waits for signal, that swap (src/offlineSwaps.js pendingLine, Dec 30): the card book never
   *  shows a swapped card as yours before the server confirms the swap, so this line says one is on its way. */
  const cardsHint = () => (GB.OfflineSwaps && GB.OfflineSwaps.pendingLine && GB.OfflineSwaps.pendingLine()) || HINTS.cards;
  const TAP_PX = 10;
  const DOTS_MAX = 9;   // more pages than this (the looks-only cards add many) show a page number in place of dots
  const HOLD_MS = 650;   // press and hold a tile this long for Return to vault (testers' test copies only)   // a touch that moves less than this is a tap on a card; more is a swipe (it never opens a card)

  /** The collections in drawer order, each with its cards: [{ id, name, kinds }]. A card with no (or an unknown) collection goes on the first page. */
  GB.cardPages = (owned, { originals = false } = {}) => {
    const c = GB.CONFIG.card, list = (c.collections && c.collections.length ? c.collections : [{ id: '', name: '' }]).map(col => ({ ...col, kinds: [] }));
    c.kinds.forEach(k => (list.find(p => p.id === k.collection) || list[0]).kinds.push(k));
    // Originals: a player who can find them in rounds (testers on the engine's list, `originals`) sees the whole page, with the ones not
    // found yet locked like any card (Madden, Dec 25: Golden Giddy is in the card library). Anyone else sees the page only for a card they hold.
    const held = (c.walletKinds || []).filter(k => originals || (owned && owned[k.id] > 0));
    if (held.length) list.push({ ...(c.walletCollection || { id: 'originals', name: 'Originals' }), kinds: held, wallet: true });
    if (GB.EmotePage) list.push(...GB.EmotePage.pages());   // looks-only pages: the Bouncy emote cards and the boost cards (view/emotePage.js), never counted
    return list.filter(p => p.kinds.length);
  };

  /** The CARDS button's numbers: { have, total }. Every game card counts; a wallet card counts only for a player whose wallet holds it
   *  (Madden, Dec 25: holding Golden Giddy reads 1/9, not 1/8), the same cards the book shows, so the count and the pages agree. */
  GB.cardCount = owned => {
    const c = GB.CONFIG.card, o = owned || {};
    const held = (c.walletKinds || []).filter(k => o[k.id] > 0).length;
    return { have: c.kinds.filter(k => o[k.id] > 0).length + held, total: c.kinds.length + held };
  };

  class CardBook {
    constructor(scene, { onClose }) {
      this.scene = scene;
      this.onClose = onClose;
      this.isOpen = false;
      this.theme = null;
      this.layer = scene.add.container(0, 0).setDepth(12).setVisible(false);
      this.detail = [];
      this.strips = [];   // the light passes on the small cards' holographic panels
      this.page = 0;
      this.swipe = new GB.Swipe();
      // A card reacts only to a real tap (shared src/liquidity/gestures.js): the same finger, down and up on that card, never further than
      // TAP_PX on the way. A swipe that lifts over another card, or slides out and back, turns the page and nothing else (Tokin, Dec 30).
      this.tapGuard = globalThis.LiquidityGestures ? globalThis.LiquidityGestures.tap({ slop: TAP_PX * (GB.RES || 1) }) : null;
      this.tiles = [];      // this page's cards, each with its words and badges, in reading order (the wave moves them together)
      this.leaving = false; // the page's cards are waving out before the next page comes in
    }

    /** The cards' pages come in and leave as a quick wave (shared src/liquidity/wave.js), except with motion effects off or in Lite mode. */
    waveOn() {
      const s = this.scene;
      if (!globalThis.LiquidityWave || !s || !s.tweens) return false;
      if (GB.Motion && !GB.Motion.on(s)) return false;
      if (s.settings && s.settings.liteMode) return false;
      return !(GB.CONFIG.cardBook && GB.CONFIG.cardBook.wave === false);
    }

    /** The scene forwards every finger move while the collection is open, so a card's tap knows how far the finger went, over it or not. */
    pointerMove(pointer) { if (this.tapGuard && pointer) this.tapGuard.move(pointer.x, pointer.y, pointer.id); }

    /** The scene forwards touches while the collection is open: a sideways swipe anywhere turns the page (not while a card is open large). x in game units. */
    swipeStart(x) {
      this.swipeOk = this.isOpen && !this.viewer && !!this.pages && this.pages.length > 1;
      if (this.swipeOk) this.swipe.start(x);
    }

    swipeEnd(x) {
      if (!this.swipeOk) return;
      this.swipeOk = false;
      const dir = this.swipe.end(x);
      if (dir && this.tapGuard) this.tapGuard.cancel();
      if (dir && this.isOpen && !this.viewer) this.turn(dir);
    }

    /** Next (dir 1) or previous (dir -1) collection, wrapping round. */
    turn(dir) {
      const n = this.pages.length;
      if (n < 2 || this.leaving) return;
      if (this.scene.sfx && this.scene.sfx.swipe) this.scene.sfx.swipe();
      this.page = (this.page + dir + n) % n;
      const next = () => { this.leaving = false; if (this.isOpen) this.show(this.theme, this.owned, this.unseen); };
      if (!this.waveOn() || !this.tiles.length) { next(); return; }
      this.leaving = true;   // the cards wave out in the same order they came in, then the next page waves in
      globalThis.LiquidityWave.phaser(this.scene, this.tiles, { dir: 'out', cols: COLS, done: next });
    }

    /**
     * A card reacts to a TAP only (down and up in the same place): a touch that slides is a page turn. With `onHold`, pressing and holding
     * still for HOLD_MS does that instead of the tap (Return to vault for testers, Madden Dec 25); the tile sinks a little to show it.
     */
    onTap(obj, fn, onHold = null) {
      const far = (p, s) => s && p && Math.hypot(p.x - s.x, p.y - s.y) > TAP_PX * (GB.RES || 1);
      const stopHold = () => { if (obj.holdClock) { obj.holdClock.remove(false); obj.holdClock = null; } };
      const guard = this.tapGuard;
      obj.on('pointerdown', p => {
        obj.tapFrom = p ? { x: p.x, y: p.y } : null; obj.held = false; stopHold();
        if (guard && p) guard.down(p.x, p.y, p.id, obj);
        if (onHold && this.scene.time) obj.holdClock = this.scene.time.delayedCall(HOLD_MS, () => {
          obj.holdClock = null;
          if (!obj.tapFrom) return;
          obj.held = true; obj.tapFrom = null;
          if (guard) guard.cancel();
          if (this.scene.sfx && this.scene.sfx.tap) this.scene.sfx.tap();
          this.scene.tweens.add({ targets: obj, scaleX: obj.scaleX * 0.94, scaleY: obj.scaleY * 0.94, duration: 90, yoyo: true });
          onHold();
        });
      });
      obj.on('pointermove', p => { if (far(p, obj.tapFrom)) stopHold(); });
      obj.on('pointerout', stopHold);
      obj.on('pointerup', p => {
        stopHold();
        const s = obj.tapFrom; obj.tapFrom = null;
        if (obj.held) { obj.held = false; return; }
        if (this.leaving) return;
        if (guard) { if (!guard.up(p ? p.x : NaN, p ? p.y : NaN, p ? p.id : null, obj)) return; }   // only a real tap on this card
        else if (!s || far(p, s)) return;
        fn();
      });
    }

    /** The tester's test copy of this card that can go back to the vault, if any (lowest number first). */
    returnable(kind) {
      const prof = this.scene.bridge && this.scene.bridge.profile;
      const list = (prof && Array.isArray(prof.awardCards) ? prof.awardCards : []).filter(a => a.card === kind.id && a.canReturn).sort((a, b) => a.edition - b.edition);
      return list[0] || null;
    }

    text(x, y, message, style) {
      return GB.ui.text(this.scene, x, y, message, { color: '#ffffff', align: 'center', ...style }).setOrigin(0.5);
    }

    /** owned = { cardId: count }; unseen = { cardId: how many of them are new since the last visit }. Rebuilds the screen each time it opens so counts are current. */
    show(theme, owned, unseen = {}) {
      const { width } = GB.CONFIG;
      const prof = this.scene.bridge && this.scene.bridge.profile;
      this.pages = GB.cardPages(owned, { originals: !!(prof && prof.canAwardWallet) });
      if (!this.isOpen) this.page = this.firstNewPage(owned, unseen); // opening: the page with new cards on it, else the first
      this.page = Math.min(this.page, this.pages.length - 1);
      const pg = this.pages[this.page],
        kinds = pg.kinds,
        many = this.pages.length > 1;
      const key = slot => GB.texKey(theme, slot);
      this.theme = theme;
      this.owned = owned;
      this.unseen = unseen;
      this.closeDetail();
      this.releaseStrips();
      if (this.scene.tweens && this.tiles.length) this.tiles.forEach(g => g.forEach(o => this.scene.tweens.killTweensOf(o)));
      this.tiles = [];
      this.layer.removeAll(true);

      const have = kinds.filter(k => owned[k.id] > 0).length;
      const looks = !!pg.looksOnly; // a looks-only page shows its cards face up, with nothing collected (view/emotePage.js)
      const look = GB.CardBookLook && GB.CardBookLook.on(),
        L = (this.L = look ? GB.CardBookLook.layout() : OLD_LAYOUT);
      const head = this.header(pg, have);
      const backdrop = look ? GB.CardBookLook.backdrop(this.scene, L, theme) : [GB.ui.coverRect(this.scene, theme.colors.menuDim, 0.97)];
      const title = look
        ? GB.CardBookLook.title(this.scene, L, (x, y, t, st) => this.text(x, y, t, st))
        : this.text(width / 2, L.logo.y, 'Card collection', { fontSize: '30px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
      const hint = this.text(width / 2, L.hint, head.hint, { fontSize: '12px' });
      if (GB.ui.fit) GB.ui.fit(this.scene, hint, width - 24, { mode: 'scroll' }); // always one line, so every page's header has the same rows
      const parts = [
        ...backdrop,
        title,
        this.text(width / 2, L.series, head.series, { fontSize: '16px' }),
        this.text(width / 2, L.page, head.page, { fontSize: '15px', fontStyle: 'bold' }),
        hint,
      ];
      this.cover = backdrop[0];
      this.title = title;
      // The dots count the book's sections (build 120, Tokin: "update the emote card page indicator to 1 - 6 instead of 1 - 27"): every
      // collection is one dot, and the emote pages share one; the page line under them numbers the pages of the section ("Page 3 of 17").
      const sections = [...new Set(this.pages.map(p => p.id))],
        section = sections.indexOf(pg.id);
      if (many && sections.length > DOTS_MAX)
        parts.push(this.text(width / 2, L.dots, `${section + 1} / ${sections.length}`, { fontSize: '11px', color: '#c8c0dc' })); // too many sections for dots: a number
      else if (many) {
        // the section dots, as in the Help guide
        const dots = GB.ui.dots(this.scene, width / 2, L.dots, sections.length, { radius: 4, gap: 14 });
        dots.set(section);
        parts.push(...dots.parts);
      }

      const tiles = {};
      this.clearBadges();
      // a looks-only page loads its cards' half-size pictures when it opens; until then each tile shows a blank face, then the face fades in
      const waiting = looks && GB.EmotePage.missingArt ? GB.EmotePage.missingArt(this.scene, pg) : [];
      const late = [];
      const CW = L.card.w,
        CH = L.card.h,
        colW = width / COLS;
      const at = i => ({ x: colW / 2 + (i % COLS) * colW, top: L.rows[Math.floor(i / COLS)] }); // a tile's middle x and its card's top edge
      if (GB.OriginalsBack && kinds.some(k => GB.OriginalsBack.wears(k)) && !GB.OriginalsBack.ready(this.scene))
        GB.OriginalsBack.load(this.scene, () => {
          if (this.isOpen && !this.viewer && this.pages && this.pages[this.page] === pg) this.show(theme, this.owned, this.unseen);
        }); // the Originals back, for the locked tiles and before a card opens   // the Originals back is there before the card opens
      kinds.forEach((kind, i) => {
        const { x, top } = at(i),
          y = top + CH / 2;
        const count = looks ? 1 : owned[kind.id] || 0; // looks-only cards show their face, as if held once
        const ready = !waiting.length || this.scene.textures.exists(key(kind.slot));
        // A looks-only card still waiting for its picture shows a blank face, never the back (Madden, Dec 29: they "appear face down and
        // glitch face up"); lateFaces fades the picture in over it
        const card =
          looks && !ready
            ? GB.EmotePage.blankFace(this.scene, x, y, CW, CH, kind)
            : this.scene.add
                .image(x, y, count && ready ? key(kind.slot) : GB.cardBackKey ? GB.cardBackKey(this.scene, kind) : key('cardBack'))
                .setDisplaySize(CW, CH);
        if (!ready) late.push({ card, kind });
        let nameText, foundText;
        card.setInteractive({ useHandCursor: true });
        if (!count) {
          card.setTint(0x555555);
          this.onTap(card, () => this.rejectCard([card, nameText], foundText));
        } else {
          const copy = this.returnable(kind);
          this.onTap(
            card,
            () => {
              this.clearBadges(kind.id);
              this.pressCard(card, kind, count);
            },
            copy && this.scene.bridge
              ? () =>
                  this.scene.bridge.action('award-return', {
                    award: copy.id,
                    card: kind.id,
                    name: kind.name,
                    edition: copy.edition,
                    of: copy.of,
                    status: copy.status,
                  })
              : null
          );
        }
        parts.push(card);
        if (count && ready) tiles[kind.id] = card;
        nameText = this.text(x, top + CH + L.labels.name, count ? kind.name : '???', { fontSize: '13px', fontStyle: 'bold' });
        const tag = this.tileTag(pg, kind, count);
        foundText = this.text(x, top + CH + L.labels.tag, tag.text, {
          fontSize: '12px',
          fontStyle: tag.bold ? 'bold' : 'normal',
          color: tag.color,
        });
        [nameText, foundText].forEach(t => this.fitTo(t, colW - 6)); // never wider than its column, so neighbours' words never run together
        parts.push(nameText, foundText);
        this.tiles[i] = [card, nameText, foundText];
      });

      kinds.forEach((kind, i) => {
        const n = Math.min(unseen[kind.id] || 0, owned[kind.id] || 0);
        if (n > 0) {
          const { x, top } = at(i),
            b = this.badge(kind.id, x, top - 6, n, n >= owned[kind.id]);
          parts.push(...b);
          this.tiles[i].push(...b);
        }
      });

      const back = new GB.Button(this.scene, {
        x: width / 2,
        y: L.back,
        label: 'BACK',
        variant: 'primary',
        tint: theme.colors.menuButton,
        onClick: () => this.hide(),
      });
      this.back = back.label;
      parts.push(...back.parts);

      parts.forEach(p => this.layer.add(p));
      // Each owned card's holographic panel gets the back's light pass, every one on its own beat.
      let n = 0;
      kinds.forEach((kind, i) => {
        const t = tiles[kind.id];
        if (t)
          this.strips.push(GB.HoloStrip.attach(this.scene, t, this.layer, { phase: (n++ * 0.37) % 1, panel: GB.HoloStrip.panel(kind) }));
      });
      this.layer.setY(GB.View.shift()).setVisible(true);
      this.isOpen = true;
      if (this.waveOn()) globalThis.LiquidityWave.phaser(this.scene, this.tiles, { dir: 'in', cols: COLS }); // top row left to right, then the next, each settling down into place
      if (late.length) this.lateFaces(pg, late);
      if (look && !GB.CardBookLook.ready(this.scene)) this.lateLook(pg);
      // the next swipe's pictures are ready before it, either way round (the boost page is one swipe back from the first page)
      const np = this.pages.length,
        side = d => (np > 1 ? this.pages[(this.page + d + np) % np] : null);
      if (GB.EmotePage && GB.EmotePage.warm) GB.EmotePage.warm(this.scene, [side(-1), side(1)]);
    }

    /** The page's header lines: { series, page, hint } (one shape for every page, Madden Dec 29). Emote and boost pages: GB.EmotePage.header. */
    header(pg, have) {
      if ((pg.emote || pg.boosts || pg.looksSeries) && GB.EmotePage && GB.EmotePage.header) return GB.EmotePage.header(pg, { have, hint: cardsHint() });
      const n = pg.kinds.length, hold = pg.wallet && pg.kinds.some(k => this.returnable(k));
      return { series: `${pg.name}  \u00b7  ${have} / ${n} collected`, page: `Page ${pg.part || 1} of ${pg.parts || 1}`,
        hint: pg.wallet ? (hold ? HINTS.originalsHold : HINTS.originals) : cardsHint() };
    }

    /** The line under a tile: { text, color, bold }. Looks-only and placeholder emote cards ask GB.EmotePage; the rest: rarity, or "Not found yet". */
    tileTag(pg, kind, count) {
      if ((pg.looksOnly || pg.comingSoon) && GB.EmotePage) return { ...GB.EmotePage.tileLabel(kind, { faceUp: !!pg.looksOnly }), bold: true };
      if (count) return { text: `${kind.rarityLabel}${count > 1 ? `  \u00b7  x${count}` : ''}`, color: GB.CONFIG.card.rarity[kind.rarity].pts, bold: true };
      return { text: 'Not found yet', color: '#ffffff', bold: false };
    }

    /** Shrink a one-line label to fit `maxW` (never below 0.8 of its size; past that it is cut with an ellipsis). */
    fitTo(t, maxW) {
      if (!t || !(t.width > maxW)) return t;
      t.setScale(Math.max(0.8, maxW / t.width));
      if (t.width * t.scaleX > maxW && GB.ui.fit) GB.ui.fit(this.scene, t.setScale(1), maxW);
      return t;
    }

    /**
     * The space picture and the logo were not here when the page opened (the first open, when the door swung open before they arrived): fetch them,
     * then lay the picture over the dark cover and swap the words for the logo, both fading in. Skipped if the book has closed or moved on.
     */
    lateLook(pg) {
      const Look = GB.CardBookLook, L = this.L;
      Look.load(this.scene, ok => {
        if (!ok || !this.isOpen || !this.pages || this.pages[this.page] !== pg || this.L !== L) return;
        const art = Look.art(this.scene, L), logo = Look.logo(this.scene, L), old = this.title;
        this.layer.addAt(art, this.layer.getIndex(this.cover) + 1);
        this.layer.addAt(logo, this.layer.getIndex(old) + 1);
        this.title = logo;
        GB.ThemeAssets.fadeIn(this.scene, [art, logo]);
        if (old && old.destroy) GB.ThemeAssets.fadeOut(this.scene, [old], undefined, () => old.destroy());
      });
    }

    /** The screen changed shape (a phone turned, a window resized): lift the layer as before, and with the new look lay the page out again. */
    fit() {
      this.layer.setY(GB.View.shift());
      if (!this.isOpen || this.viewer || !(GB.CardBookLook && GB.CardBookLook.on())) return;
      const L = GB.CardBookLook.layout();
      if (this.L && L.top === this.L.top && L.bottom === this.L.bottom) return;
      this.show(this.theme, this.owned, this.unseen);
    }

    /** Fetch a looks-only page's pictures, then lay each face over its card back and fade it in (never a pop). Skipped if the page has changed. */
    lateFaces(pg, late) {
      const theme = this.theme;
      GB.ThemeAssets.fetch(this.scene, GB.EmotePage.missingArt(this.scene, pg), () => {
        if (!this.isOpen || !this.pages || this.pages[this.page] !== pg || this.theme !== theme) return;
        const faces = late.filter(l => l.card.scene && this.scene.textures.exists(GB.texKey(theme, l.kind.slot))).map(({ card, kind }) => {
          const face = this.scene.add.image(card.x, card.y, GB.texKey(theme, kind.slot)).setDisplaySize(card.displayWidth || this.L.card.w, card.displayHeight || this.L.card.h).setAlpha(0);
          face.setInteractive({ useHandCursor: true });
          this.onTap(face, () => this.pressCard(face, kind, 1));
          this.layer.add(face);
          this.strips.push(GB.HoloStrip.attach(this.scene, face, this.layer, { phase: Math.random(), panel: GB.HoloStrip.panel(kind) }));
          return face;
        });
        GB.ThemeAssets.fadeIn(this.scene, faces);
      });
    }

    /** The page to open on: the first collection with a card new since the last visit, else the first page. */
    firstNewPage(owned, unseen) {
      const i = this.pages.findIndex(p => p.kinds.some(k => Math.min(unseen[k.id] || 0, owned[k.id] || 0) > 0));
      return i < 0 ? 0 : i;
    }

    /**
     * A tap on a card that has not been found yet: the same "not yet" rattle and side-to-side shake as a locked character, and the
     * "Not found yet" words lift a little and drop back. With Motion effects off only the sound plays.
     */
    rejectCard(targets, words) {
      const scene = this.scene;
      if (scene.sfx && scene.sfx.rattle) scene.sfx.rattle(0.35);
      if (!GB.Motion.on(scene) || !scene.tweens.addCounter) return;
      const base = targets.map(t => t.x), kf = [0, -7, 6, -4, 3, 0];
      targets.forEach((t, n) => { if (t.shakeTween) { t.shakeTween.stop(); t.x = t.shakeBase; } t.shakeBase = base[n]; });
      const tw = scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: 400,
        onUpdate: tv => {
          const i = tv.getValue() * (kf.length - 1),
            a = Math.min(kf.length - 2, Math.floor(i)),
            off = kf[a] + (kf[a + 1] - kf[a]) * (i - a);
          targets.forEach((t, n) => {
            t.x = base[n] + off;
          });
        },
        onComplete: () => {
          targets.forEach((t, n) => {
            t.x = base[n];
            t.shakeTween = null;
          });
        },
      });
      targets.forEach(t => { t.shakeTween = tw; });
      if (words) {   // straight up and down: the words do not shake sideways, they only lift and drop back
        const y = words.y;
        scene.tweens.killTweensOf(words);
        words.setY(y);
        scene.tweens.add({ targets: words, y: y - 6, scale: 1.12, duration: 160, ease: 'Quad.easeOut', yoyo: true, hold: 260, onComplete: () => { words.setY(y).setScale(1); } });
      }
    }

    /** One card large, in the card viewer (view/cardViewer.js): its back waits with a countdown, then it turns over; spread two fingers for full screen. */
    /** A tapped tile dips like a pressed button, then the card grows out of it to the middle of the screen. */
    pressCard(tile, kind, count) {
      if (this.viewer || this.pressing) return;
      const scene = this.scene, origin = { x: tile.x, y: tile.y + this.layer.y, w: tile.displayWidth, h: tile.displayHeight, tile };
      if (count && GB.CardArt) GB.CardArt.ensureFull(scene, [kind]);   // the viewer shows it large: start its full-size front during the press
      if (!GB.Motion.on(scene)) { this.showDetail(kind, count); return; }
      this.pressing = true;
      const sx = tile.scaleX, sy = tile.scaleY;
      scene.tweens.add({ targets: tile, scaleX: sx * 0.9, scaleY: sy * 0.9, duration: 100, ease: 'Sine.easeOut', onComplete: () => {
        this.pressing = false;
        if (!this.isOpen || !tile.scene) return;
        scene.tweens.add({ targets: tile, scaleX: sx, scaleY: sy, duration: 140, ease: 'Back.easeOut' });
        this.showDetail(kind, count, origin);
      } });
    }

    showDetail(kind, count, origin) {
      if (count && GB.CardArt && !this.waitingFull) {   // the viewer opens once the full-size front is here (at once when it already is), so it never shows the small copy large
        this.waitingFull = true;
        GB.CardArt.ensureFull(this.scene, [kind], () => { this.waitingFull = false; if (this.isOpen) this.openViewer(kind, count, origin); });
        return;
      }
      this.openViewer(kind, count, origin);
    }

    openViewer(kind, count, origin) {
      this.closeDetail();
      const P = GB.UI.buttons.primary, cover = this.L && Number.isFinite(this.L.back) ? { y: this.L.back, w: P.w, h: P.h } : null;   // SWAP covers BACK exactly
      this.viewer = new GB.CardViewer(this.scene, this.theme, kind, count, { origin, cover, onClose: () => { this.detail = []; this.viewer = null; } });
      this.detail = this.viewer.open();
    }

    closeDetail() {
      if (this.viewer) { const v = this.viewer; this.viewer = null; v.onClose = null; v.close(); }
      this.detail.forEach(o => { this.scene.tweens.killTweensOf(o); o.destroy(); });
      this.detail = [];
    }

    /**
     * The notice the CARDS button shows after a round, carried over to the card itself: "NEW! +1" for a card the player did not have, "+2" for more copies.
     * It pops on the card's top edge once the door is open, and goes when the card is tapped or the collection is left.
     */
    badge(id, x, y, n, isNew) {
      const scene = this.scene, gap = 5;
      const bg = scene.add.image(x, y, 'ui/pill-dark');
      const word = isNew ? this.text(0, y, 'NEW!', { fontSize: '13px', fontStyle: 'bold', color: '#ff6ad5', stroke: '#2a0030', strokeThickness: 3 }) : null;
      const num = this.text(0, y, `+${n}`, { fontSize: '15px', fontStyle: 'bold', color: '#ffd34d', stroke: '#3a1d00', strokeThickness: 3 });
      const w = (word ? word.width + gap : 0) + num.width;
      bg.setDisplaySize(w + 20, 26);
      if (word) word.setX(x - w / 2 + word.width / 2);
      num.setX(x + w / 2 - num.width / 2);
      const parts = [bg, word, num].filter(Boolean);
      this.badges.push({ id, parts });
      if (GB.Motion.on(scene)) parts.forEach(o => {
        const sx = o.scaleX, sy = o.scaleY, home = o.x;
        o.setScale(0).setX(x);
        scene.tweens.add({ targets: o, scaleX: sx, scaleY: sy, x: home, delay: 480, duration: 320, ease: 'Back.easeOut' });
      });
      return parts;
    }

    /** Take the notice off one card (or all of them). */
    clearBadges(id) {
      (this.badges || []).forEach(b => { if (!id || b.id === id) b.parts.forEach(o => { this.scene.tweens.killTweensOf(o); o.setVisible(false); }); });
      this.badges = id ? (this.badges || []).filter(b => b.id !== id) : [];
    }

    releaseStrips() { this.strips.forEach(s => s.release()); this.strips = []; }

    hide() {
      this.closeDetail();
      this.releaseStrips();
      this.isOpen = false;
      const finish = () => this.layer.setVisible(false);
      if (this.onClose) this.onClose(finish); else finish();
    }
  }

  GB.CardBook = CardBook;
})(globalThis.GBlinko = globalThis.GBlinko || {});
