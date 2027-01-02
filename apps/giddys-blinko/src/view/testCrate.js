/**
 * TEMPORARY test crate: a small crate in the lower left of the field during a round. Each tap "catches" the next card, going common, uncommon,
 * rare, round and round, so every reveal can be tried without playing a thousand rounds. The cards are added to the round like real ones (the end
 * screens, the points and the collection all see them), but the round no longer matches a replay, so a claim made after using it is not genuine.
 * It never appears on the live sites (CONFIG.access.productionHosts), and CONFIG.debug.testCrate = false (or ?testcrate=0) removes it everywhere.
 */
(function (GB) {
  'use strict';

  const W = 92, H = 34;

  GB.testCrateOn = () => {
    if (!GB.CONFIG.debug || !GB.CONFIG.debug.testCrate) return false;
    const loc = globalThis.location || {};
    if (GB.CONFIG.access.productionHosts.includes(String(loc.hostname || '').toLowerCase())) return false;
    return new URLSearchParams(loc.search || '').get('testcrate') !== '0';
  };

  /**
   * "Pretend every card is new" (test sites only, same limits as the crate): switched on by ?newcards=1 in the address or by the small ALL NEW
   * button next to the crate. Every card that is caught then gets the first-time treatment (NEW CARD!, applause), even ones you already own.
   */
  let allNew = false;
  GB.testNewOn = () => {
    if (!GB.testCrateOn()) return false;
    const loc = globalThis.location || {};
    return allNew || new URLSearchParams(loc.search || '').get('newcards') === '1';
  };

  class TestCrate {
    constructor(scene) {
      this.scene = scene; this.next = 0; this.shown = false;
      this.g = scene.add.graphics().setDepth(17).setVisible(false);
      this.label = GB.ui.text(scene, 0, 0, '', { fontSize: '11px', fontStyle: 'bold', color: '#3b2200', align: 'center' }).setOrigin(0.5).setDepth(17.1).setVisible(false);
      this.sub = GB.ui.text(scene, 0, 0, '', { fontSize: '9px', fontStyle: 'bold', color: '#ffe9a8', stroke: '#000000', strokeThickness: 3 }).setOrigin(0.5, 0).setDepth(17.1).setVisible(false);
      this.label2 = GB.ui.text(scene, 0, 0, '', { fontSize: '9px', fontStyle: 'bold', color: '#3b2200', align: 'center' }).setOrigin(0.5).setDepth(17.1).setVisible(false);
      this.refresh();
    }

    kinds() { return ['common', 'uncommon', 'rare'].map(r => GB.CONFIG.card.kinds.find(k => k.rarity === r)).filter(Boolean); }

    rect() { return { x: 8, y: GB.View.line() + 12, w: W, h: H }; }

    /** The small ALL NEW switch to the right of the crate. */
    rectNew() { const r = this.rect(); return { x: r.x + r.w + 6, y: r.y, w: 56, h: H }; }

    setVisible(on) {
      this.shown = !!on && GB.testCrateOn();
      [this.g, this.label, this.sub, this.label2].forEach(o => o.setVisible(this.shown));
      if (this.shown) this.refresh();
    }

    refresh() {
      const r = this.rect(), kind = this.kinds()[this.next % 3];
      this.g.clear();
      this.g.fillStyle(0xb9792f, 1).fillRoundedRect(r.x, r.y, r.w, r.h, 5);
      this.g.lineStyle(2, 0xf5c542, 1).strokeRoundedRect(r.x, r.y, r.w, r.h, 5);
      this.g.fillStyle(0xf5c542, 1).fillRect(r.x + r.w - 14, r.y, 6, r.h);   // the band across the crate
      this.label.setText('TEST CARD').setPosition(r.x + (r.w - 14) / 2, r.y + r.h / 2);
      this.sub.setText(`next: ${kind ? kind.rarity.toUpperCase() : ''}`).setPosition(r.x + r.w / 2, r.y + r.h + 2);
      const n = this.rectNew(), on = GB.testNewOn ? GB.testNewOn() : false;
      this.g.fillStyle(on ? 0xf5c542 : 0x6b4a1f, 1).fillRoundedRect(n.x, n.y, n.w, n.h, 5);
      this.g.lineStyle(2, 0xf5c542, 1).strokeRoundedRect(n.x, n.y, n.w, n.h, 5);
      this.label2.setText(`ALL NEW\n${on ? 'ON' : 'OFF'}`).setColor(on ? '#3b2200' : '#ffe9a8').setPosition(n.x + n.w / 2, n.y + n.h / 2);
    }

    /** True when a tap at game point (x, y) is on the crate; it then gives the next card. */
    hit(x, y) {
      if (!this.shown) return false;
      const n = this.rectNew();
      if (x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h) { allNew = !allNew; this.refresh(); return true; }
      const r = this.rect();
      if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h + 12) return false;
      this.give();
      return true;
    }

    give() {
      const scene = this.scene, kind = this.kinds()[this.next % 3];
      this.next++;
      if (!kind || scene.world.status !== 'playing') return;
      scene.world.cardsCollected.push(kind.id);
      const r = this.rect();
      scene.onWorldEvent({ type: 'card_collected', tick: scene.world.tick, entity: { kind, x: r.x + r.w / 2, y: r.y - 10 },
        data: { cardId: -1, card: kind.id, name: kind.name, power: kind.power, defense: kind.defense, points: kind.points } });
      this.refresh();
      scene.refreshHud();
    }
  }

  GB.TestCrate = TestCrate;
})(globalThis.GBlinko = globalThis.GBlinko || {});

/**
 * TEMPORARY picture switches for preview builds only (*.pages.dev, view/originalDrop.js's GB.testSiteOn; never a live address), so the screens can be shown without a tester
 * account: ?shot=round starts a round (add ?original=1 for Golden Giddy's drop); ?shot=book opens the collection on its last page as a tester;
 * ?shot=viewer opens Golden Giddy large as a tester holding test copy #1 of 10; ?held=0 makes the tester hold none (the locked tile); &help=1 then opens the ?'s note.
 */
(function (GB) {
  'use strict';
  GB.testShot = scene => {
    if (!GB.testSiteOn || !GB.testSiteOn()) return;
    const q = new URLSearchParams((globalThis.location || {}).search || ''), shot = q.get('shot');
    if (!shot) return;
    const later = (ms, fn) => scene.time.delayedCall(ms, fn);
    if (shot === 'round') {   // ?end=<seconds>: the round ends there as lost (a practice round, never sent), so the end screens show
      later(1500, () => scene.startRound());
      const end = Number(q.get('end'));
      if (end > 0) later(1500 + end * 1000, () => { const w = scene.world; if (w.status === 'playing') { w.lost = w.maxLost; w.checkEnd(); } });
      return;
    }
    const held = q.get('held') !== '0';
    scene.bridge.setProfile({
      id: 'test-shot',
      name: 'Tester',
      canAwardWallet: true,
      canWallet: true,
      awardCards: held
        ? [
            {
              id: 'test-award',
              card: 'golden-giddy',
              network: 'devnet',
              status: 'sent',
              edition: 1,
              of: 10,
              canReturn: true,
              mint: 'J63XH7TR1s5dyrFDXVqCETMR6xoNMsTwvFsZck1Lam7k',
            },
          ]
        : [],
      cards: Object.assign({ 'hero-giddy': 1, bahbreh: 2 }, held ? { 'golden-giddy': 1 } : {}),
    });
    later(1200, () => {
      scene.openCards();
      later(1400, () => {
        const book = scene.cardBook;
        if (book.pages && book.pages.length > 1) {
          book.page = book.pages.length - 1;
          book.show(scene.theme, scene.bridge.getCards(), {});
        }
        if (shot === 'viewer' && held) later(900, () => book.showDetail(GB.CONFIG.card.walletKinds[0], 1));
        if (shot === 'viewer' && q.get('help') === '1')
          later(6500, () =>
            scene.bridge.action('original-help', {
              card: 'golden-giddy',
              name: 'Golden Giddy',
              mint: 'J63XH7TR1s5dyrFDXVqCETMR6xoNMsTwvFsZck1Lam7k',
              edition: 1,
              of: 10,
            })
          ); // &help=1: as if the ? were tapped
      });
    });
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
