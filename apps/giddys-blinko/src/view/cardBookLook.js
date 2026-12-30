/**
 * The card collection's look (Madden, Dec 29: "change the background of the collectable card screen ... with the logo, but I want the top
 * header to be consistent as well"): the Giddy's Cards space picture behind every page, the Giddy's Cards logo at the top, and where the
 * header, the two rows of cards and the BACK button sit on this screen.
 *
 *   GB.CardBookLook.layout()            -> every position the card book uses, for the screen as it is now (a tall phone gets more room)
 *   GB.CardBookLook.backdrop(scene, L)  -> [the dim cover, the space picture when it is here]
 *   GB.CardBookLook.title(scene, L)     -> the logo when it is here, else the words "Card collection" (the same place)
 *   GB.CardBookLook.load(scene, done)   -> fetch the two pictures (once). The CARDS tap starts it (gameScene openCards), so they are usually
 *                                          here by the time the door has swung open; if not, the book fades them in when they arrive
 *
 * Why the layout is worked out here, not fixed: the chest on its glass shelf is part of the picture, at the bottom right, just above BACK.
 * The picture covers the whole screen (a tall phone included) and is placed so the chest's feet sit just above BACK; the cards then fill the
 * room between the header and the chest's lid, as large as they fit (up to the size they always had), centred in that room.
 * The two pictures load only when needed (as the emote cards do): until then the screen shows its old dark cover and the words.
 * To remove: set CONFIG.cardBook.look.enabled to false (or delete this file and its script tag); the book goes back to its old fixed layout.
 */
(function (GB) {
  'use strict';

  const cfg = () => (GB.CONFIG && GB.CONFIG.cardBook && GB.CONFIG.cardBook.look) || null;
  const W = () => GB.CONFIG.width, H = () => GB.CONFIG.height;

  // Header rows, from the top of the usable screen (below a notch), in game units. The rows are the Bouncy emote page's (Madden: "that page
  // has the proper spacing"): logo, the series line, the dots, "Page 1 of 17", one short hint line.
  const HEAD = { logoTop: 10, series: 18, dots: 18, page: 20, hint: 18, below: 12 };
  const LABELS = { name: 15, tag: 31, room: 40 };   // under each card: its name, then its label; `room` is what the two lines take
  const ROW_GAP = 12;                                // between the first row's label and the second row's cards
  const MAX_CARD_H = 144, MIN_CARD_H = 120, CARD_RATIO = 750 / 1050;   // never larger than the cards always were; never so small the art is lost
  const BACK_FROM_BOTTOM = 40;   // BACK's middle, up from the bottom of the usable screen (604 on the plain 640 frame before; 600 now)
  const CHEST_ABOVE_BACK = 30, CHEST_LOWEST = 14, CHEST_MARGIN = 6;   // the chest's feet: 30 above BACK's middle, at most 14 below it on a short screen

  const Look = {
    /** Is the new look switched on? */
    on() { const c = cfg(); return !!(c && c.enabled !== false && c.background && c.logo); },

    /** Are both pictures here? */
    ready(scene) { const c = cfg(), t = scene && scene.textures; return !!(c && t && t.exists && t.exists(c.background) && t.exists(c.logo)); },

    /** Fetch the space picture and the logo (on the shared loader, GB.ThemeAssets.fetch), then done(ok). Right away when they are here. */
    load(scene, done) {
      const c = cfg();
      if (!Look.on() || !GB.ThemeAssets || !GB.ThemeAssets.fetch) { if (done) done(false); return; }
      GB.ThemeAssets.fetch(scene, [{ key: c.background, path: c.background }, { key: c.logo, path: c.logo }], ok => { if (done) done(ok); });
    },

    /**
     * Every position on the screen for its shape now. y values are in the book layer's own units (the 640-high frame, lifted by GB.View.shift):
     * `top` and `bottom` are the usable screen's edges in those units, so on a tall phone `top` is above 0 and `bottom` below 640.
     */
    layout() {
      const V = GB.View || { extra: 0, inset: 0, insetBottom: 0 }, extra = V.extra || 0;
      const top = (V.inset || 0) - extra / 2, bottom = H() + extra / 2 - (V.insetBottom || 0);
      const visTop = -extra / 2, visBottom = H() + extra / 2;
      const c = cfg() || {}, logoW = c.logoWidth || 236, logoH = Math.round(logoW * (c.logoAspect || 236 / 960));
      const L = { top, bottom, logo: { w: logoW, h: logoH, y: top + HEAD.logoTop + logoH / 2 } };
      L.series = top + HEAD.logoTop + logoH + HEAD.series;
      L.dots = L.series + HEAD.dots;
      L.page = L.dots + HEAD.page;
      L.hint = L.page + HEAD.hint;
      L.headBottom = L.hint + HEAD.below;
      L.back = bottom - BACK_FROM_BOTTOM;

      // The picture covers the whole screen, right edges together (the chest is never cut off). Its chest's feet sit CHEST_ABOVE_BACK above
      // BACK's middle, clear of BACK's top edge. On a short screen (a computer, an older phone) that leaves too little room for the cards, so
      // the picture moves down just enough for cards MIN_CARD_H tall: the chest then stands behind BACK, and the cards stay readable.
      const a = c.art || { w: 1008, h: 1792, chestTop: 1262, chestBase: 1568, chestLeft: 590, chestRight: 948 };
      const place = base => {
        const s = Math.max(W() / a.w, (base - visTop) / a.chestBase, (visBottom - base) / (a.h - a.chestBase));
        const chestTop = base - (a.chestBase - a.chestTop) * s, room = chestTop - CHEST_MARGIN - L.headBottom;
        return { base, s, chestTop, room, cardH: Math.floor(Math.min(MAX_CARD_H, (room - 2 * LABELS.room - ROW_GAP) / 2)) };
      };
      let P = place(L.back - CHEST_ABOVE_BACK);
      for (let b = P.base + 2; P.cardH < MIN_CARD_H && b <= L.back + CHEST_LOWEST; b += 2) P = place(b);
      const artW = a.w * P.s;
      L.art = { scale: P.s, x: W() - artW, y: P.base - a.chestBase * P.s, w: artW, h: a.h * P.s };
      L.chestTop = P.chestTop;

      // The cards: two rows between the header and the chest's lid, centred in that room.
      const cardH = Math.max(MIN_CARD_H, P.cardH), room = P.room;
      const used = 2 * (cardH + LABELS.room) + ROW_GAP;
      const firstTop = L.headBottom + Math.max(0, (room - used) / 2);
      L.card = { w: Math.round(cardH * CARD_RATIO), h: cardH };
      L.rows = [firstTop, firstTop + cardH + LABELS.room + ROW_GAP];   // the top edge of each row's cards
      L.labels = LABELS;
      return L;
    },

    /** The dim cover (as before), then the space picture over it when it is here. */
    backdrop(scene, L, theme) {
      const parts = [GB.ui.coverRect(scene, theme.colors.menuDim, 0.97)];
      if (Look.ready(scene)) parts.push(Look.art(scene, L));
      return parts;
    },

    /** The space picture placed by the layout (its top left corner). */
    art(scene, L) {
      return scene.add.image(L.art.x, L.art.y, cfg().background).setOrigin(0, 0).setDisplaySize(L.art.w, L.art.h);
    },

    /** The logo, or until it is here the screen's old title in its place. */
    title(scene, L, text) {
      if (Look.ready(scene)) return Look.logo(scene, L);
      return text(W() / 2, L.logo.y, 'Card collection', { fontSize: '30px', fontStyle: 'bold', stroke: '#000000', strokeThickness: 4 });
    },

    logo(scene, L) {
      return scene.add.image(W() / 2, L.logo.y, cfg().logo).setDisplaySize(L.logo.w, L.logo.h);
    },
  };

  GB.CardBookLook = Look;
})(globalThis.GBlinko = globalThis.GBlinko || {});
