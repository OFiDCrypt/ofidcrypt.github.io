/**
 * Card fronts in two sizes (slim-down step 3, Tokin's "Do step 3", Dec 23).
 *
 * The eight card fronts are 750 x 1050 pictures, about 24 MB of picture memory together, yet the card book, the round's reveal and the results
 * show them at 81 to 103 points. So the game starts with a half-size copy of each (375 x 525, assets/cards/small/, made from the same master by
 * tools/card-fronts-small.py, so every frame and holo strip lines up the same) and loads the full one only where a card is shown large: the
 * card viewer (when a card in the book is pressed) and the end-of-round showcase (from the moment the card is caught). Once a full one is here,
 * every view uses it (`key`), so the small copy is only ever what was on screen anyway. CONFIG.cardArt.full 'start' loads them all at start.
 * Everything sizes cards by display size, and the holo strip scales by the picture's width, so either size draws the same card.
 */
(function (GB) {
  'use strict';

  const CardArt = {
    textures: null,

    /** The scene whose pictures `key` looks at (the game has one). */
    bind(scene) { CardArt.textures = scene.textures; },

    /** Full-size paths of every card front (from CONFIG.card.kinds and GB.sharedImages). */
    fronts() {
      const kinds = ((GB.CONFIG.card && GB.CONFIG.card.kinds) || []).concat((GB.CONFIG.card && GB.CONFIG.card.walletKinds) || [], GB.EmotePage ? GB.EmotePage.kinds() : []);
      return kinds.map(k => GB.sharedImages && GB.sharedImages[k.slot]).filter(Boolean);
    },

    isFront(path) { return CardArt.fronts().includes(path); },

    /** The fronts whose small copies load at start: the game's cards. Looks-only cards (emote, boost) load when their book page opens. */
    startFronts() {
      const kinds = ((GB.CONFIG.card && GB.CONFIG.card.kinds) || []).concat((GB.CONFIG.card && GB.CONFIG.card.walletKinds) || []);
      return kinds.map(k => GB.sharedImages && GB.sharedImages[k.slot]).filter(Boolean);
    },

    /** The half-size copy of a card front: same name under CONFIG.cardArt.smallDir. */
    small(path) { return String(path).replace(/^assets\/cards\//, (GB.CONFIG.cardArt && GB.CONFIG.cardArt.smallDir) || 'assets/cards/small/'); },

    /** The picture to draw for this texture key: a card front's full size when it is here, else its small copy when that is, else the key itself. */
    key(k) {
      const t = CardArt.textures;
      if (!t || !t.exists || t.exists(k) || !CardArt.isFront(k)) return k;
      const s = CardArt.small(k);
      return t.exists(s) ? s : k;
    },

    /** In preload: queue the game cards' small copies (and full ones with full 'start'). Returns every front path, so the caller skips them all. */
    preload(scene) {
      const all = (GB.CONFIG.cardArt && GB.CONFIG.cardArt.full) === 'start';
      CardArt.startFronts().forEach(path => { scene.load.image(CardArt.small(path), CardArt.small(path)); if (all) scene.load.image(path, path); });
      return CardArt.fronts();   // every front counts as handled: the looks-only ones load later, when their book page opens
    },

    /** Load these cards' full-size fronts if they are not here, then done(ok). Right away when they are. */
    ensureFull(scene, kinds, done) {
      const items = (kinds || []).map(k => GB.sharedImages && GB.sharedImages[k.slot]).filter(Boolean).map(path => ({ key: path, path }));
      GB.ThemeAssets.fetch(scene, items, done);
    },
  };

  GB.CardArt = CardArt;
})(globalThis.GBlinko = globalThis.GBlinko || {});
