/**
 * Card gifts (Dec 25, Madden: a card and a message set in the admin panel, "have user collect on next log in"). The points engine puts
 * the gifts waiting for this player in /v1/me as `gifts` (only Blinko's cards, and an NFT card only once the award rules allow it).
 * Each one opens a gift window over the home screen: the card, the message, COLLECT or LATER. COLLECT asks the engine to add it
 * (POST /v1/me/gifts/<id>/collect), which answers with the account as it is now. LATER leaves it waiting: it opens again the next
 * time Blinko starts. Nothing is kept on the phone; the engine decides what can be collected.
 *
 * GB.CardGifts.create({ request, ui, whenHome, apply, hold }) -> { take(me) }: engineHost.js calls take() each time the account arrives.
 * hold: { pause(), resume() } holds the game while the full-screen reveal covers it (the phone then draws only the reveal).
 * ui.gift (engineHost domUi) draws the window with the card's picture; a ui without it gets a plain confirm with the same words.
 * With CONFIG.gifts.reveal on and a page to draw on, the full-screen reveal (src/giftReveal.js) plays instead, ending on the card, the message
 * and the same COLLECT and LATER.
 */
(function (GB) {
  'use strict';

  const WORDS = {
    title: 'A GIFT FOR YOU',
    from: 'From Giddy\u2019s',
    thanks: 'Thanks for playing at Giddy\u2019s!',   // a gift set with no message (admin/gifts.js sends the same words when asked)
    ok: 'COLLECT', later: 'LATER',
    added: name => ({ title: 'In your collection', body: `${name} is in your Collection now.` }),
    award: a => ({ title: 'On its way', body: `${a.name}${a.edition ? ` No. ${a.edition} of ${a.of}` : ''} is on its way to your award wallet. It shows in your Collection once it arrives.` }),
    offline: { title: 'Not collected yet', body: 'No connection just now. Your gift waits for you, and opens again next time.' },
    gone: { title: 'Gift not available', body: 'This gift is no longer waiting. Nothing changed in your collection.' },
    notReady: { title: 'Not ready yet', body: 'This gift is not ready to collect yet. It opens again next time.' },
  };

  /** The card's picture in the game's own files (config.js sharedImages), else the engine's picture, else none. */
  function pictureOf(gift) {
    const local = GB.CardFaces ? GB.CardFaces.face(gift.card) : null;   // any card type: heroes, Originals, emote and boost cards (core/cardFaces.js)
    return local || (typeof gift.image === 'string' && /^https:\/\//.test(gift.image) ? gift.image : null);
  }

  /** The player's settings on this phone (Motion effects off plays the reveal's calm version). */
  const settingsNow = () => { try { return GB.Storage && GB.Storage.getSettings ? GB.Storage.getSettings() : {}; } catch (e) { return {}; } };

  /** The card's back, rarity and holo place for the reveal: the Originals have their own back and a gold build-up. */
  function revealLook(gift) {
    const c = (GB.CONFIG && GB.CONFIG.card) || {};
    const kind = [].concat(c.kinds || [], c.walletKinds || []).find(k => k.id === gift.card) || {};
    const original = kind.collection === 'originals' || gift.collection === 'originals';
    return { back: original ? 'assets/cards/originals/originals-back.webp' : ((GB.sharedImages && GB.sharedImages.cardBack) || 'assets/cards/back.webp'),
      rarity: original ? 'original' : (kind.rarity || gift.rarity || 'rare'), holoY: kind.holoY, peel: !!kind.underImage, under: kind.underImage || null };   // underImage: a peelable sticker (view/cardPeel.js) and what is printed under it
  }

  // A collected award card goes out from the engine's award wallet on its next round (every 30 s), then the test network confirms it.
  const ARRIVAL_WAITS = [10000, 30000, 60000, 120000];

  function create({ request, ui, whenHome, apply, hold, arrivalWaits = ARRIVAL_WAITS }) {   // hold: { pause(), resume() } for the game under the full-screen reveal
    const asked = new Set();   // gifts already opened since Blinko started: LATER means next start, not the next account refresh
    let chain = Promise.resolve();   // one gift window at a time

    /** Reads the account again until the collected copy shows, then applies it, so the collection (and an open one) counts it without a restart. */
    function awaitArrival(awardId, waits = arrivalWaits) {
      if (!awardId || !waits.length) return;
      const t = setTimeout(async () => {
        let here = false;
        try {
          const r = await request('GET', '/v1/me'), m = (r && r.me) || r;
          here = !!(m && Array.isArray(m.awardCards) && m.awardCards.some(a => a && a.id === awardId));
          if (here) apply(m);
        } catch (e) { /* asked again below */ }
        if (!here) awaitArrival(awardId, waits.slice(1));
      }, waits[0]);
      if (t && typeof t.unref === 'function') t.unref();   // never keeps a test run open
    }

    async function open(gift) {
      const name = String(gift.name || 'A card');
      const spec = {
        title: WORDS.title,
        lead: WORDS.from,
        imageUrl: pictureOf(gift),
        alt: `${name} card`,
        name,
        body: String(gift.message || '').trim() || WORDS.thanks,
        ok: WORDS.ok,
        cancel: WORDS.later,
      };
      const reveal = GB.GiftReveal && (GB.CONFIG.gifts || {}).reveal === true && typeof document !== 'undefined';
      const plain = () => (typeof ui.gift === 'function' ? ui.gift(spec) : ui.confirm({ title: `${WORDS.title}: ${name.toUpperCase()}`, body: spec.body, ok: spec.ok, cancel: spec.cancel }));
      // The gift always shows (Madden, Dec 29: "always present"): if the reveal can't play here (no page, or it fails to start), the plain window asks instead.
      let yes = null;
      if (reveal) {
        try {
          yes = await GB.GiftReveal.show(
            Object.assign(
              {
                face: spec.imageUrl,
                name,
                message: spec.body,
                from: WORDS.from,
                isNew: gift.isNew !== false,
                ok: spec.ok,
                later: spec.cancel,
                settings: settingsNow(),
                voice: (GB.CONFIG.gifts || {}).voice || null,
                stage: (GB.CONFIG.gifts || {}).stage || null,
                logo: (GB.CONFIG.gifts || {}).logo || null,
                hold,
              },
              revealLook(gift)
            )
          );
        } catch (e) {
          yes = null;
        }
      }
      if (yes === null) yes = await plain();
      if (!yes) return 'later';
      let r;
      try { r = await request('POST', `/v1/me/gifts/${encodeURIComponent(gift.id)}/collect`, {}); }
      catch (e) {
        if (e.status === 0) { await ui.show(WORDS.offline); return 'offline'; }
        await ui.show(e.code === 'gift_not_ready' ? WORDS.notReady : WORDS.gone);
        return e.code || 'error';
      }
      if (r && r.me) apply(r.me);
      const got = (r && r.collected) || { name };
      if (got.award) awaitArrival(got.award);
      await ui.show(got.award ? WORDS.award(Object.assign({ name }, got)) : WORDS.added(got.name || name));
      return 'collected';
    }

    /** Called with every /v1/me answer: queues a gift window for each new gift, over the home screen. */
    function take(m) {
      const list = m && Array.isArray(m.gifts) ? m.gifts.filter(g => g && typeof g.id === 'string' && !asked.has(g.id)) : [];
      const have = (m.games && m.games.blinko && m.games.blinko.cards) || {};
      const held = new Set([].concat(m.walletCards || [], (m.awardCards || []).map(a => a && a.card)));
      list.forEach(g => {
        asked.add(g.id);
        g = Object.assign({ isNew: !((+have[g.card] || 0) > 0 || held.has(g.card)) }, g);   // NEW CARD! only for a card they don't have yet
        chain = chain.then(() => new Promise(done => whenHome(() => open(g).then(done, done))));
      });
      return list.length;
    }

    return { take, WORDS };
  }

  GB.CardGifts = { create, pictureOf, revealLook, WORDS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
