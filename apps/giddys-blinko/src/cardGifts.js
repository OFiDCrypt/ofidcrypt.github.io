/**
 * Card gifts (Dec 25, Madden: a card and a message set in the admin panel, "have user collect on next log in"). The points engine puts
 * the gifts waiting for this player in /v1/me as `gifts` (only Blinko's cards, and an NFT card only once the award rules allow it).
 * Each one opens a gift window over the home screen: the card, the message, COLLECT or LATER. COLLECT asks the engine to add it
 * (POST /v1/me/gifts/<id>/collect), which answers with the account as it is now. LATER leaves it waiting: it opens again the next
 * time Blinko starts. Nothing is kept on the phone; the engine decides what can be collected.
 *
 * GB.CardGifts.create({ request, ui, whenHome, apply, now }) -> { take(me) }: engineHost.js calls take() each time the account arrives.
 * ui.gift (engineHost domUi) draws the window with the card's picture; a ui without it gets a plain confirm with the same words.
 */
(function (GB) {
  'use strict';

  const WORDS = {
    title: 'A GIFT FOR YOU',
    from: 'From Giddy\u2019s',
    ok: 'COLLECT', later: 'LATER',
    added: name => ({ title: 'In your collection', body: `${name} is in your Collection now.` }),
    award: a => ({ title: 'On its way', body: `${a.name}${a.edition ? ` No. ${a.edition} of ${a.of}` : ''} is on its way to your award wallet. It shows in your Collection once it arrives.` }),
    offline: { title: 'Not collected yet', body: 'No connection just now. Your gift waits for you, and opens again next time.' },
    gone: { title: 'Gift not available', body: 'This gift is no longer waiting. Nothing changed in your collection.' },
    notReady: { title: 'Not ready yet', body: 'This gift is not ready to collect yet. It opens again next time.' },
  };

  /** The card's picture in the game's own files (config.js sharedImages), else the engine's picture, else none. */
  function pictureOf(gift) {
    const c = (GB.CONFIG && GB.CONFIG.card) || {};
    const cards = [].concat(c.kinds || [], c.walletKinds || []);   // the Originals (Golden Giddy) are in walletKinds
    const kind = cards.find(k => k.id === gift.card);
    const local = kind && kind.slot && GB.sharedImages ? GB.sharedImages[kind.slot] : null;
    return local || (typeof gift.image === 'string' && /^https:\/\//.test(gift.image) ? gift.image : null);
  }

  function create({ request, ui, whenHome, apply }) {
    const asked = new Set();   // gifts already opened since Blinko started: LATER means next start, not the next account refresh
    let chain = Promise.resolve();   // one gift window at a time

    async function open(gift) {
      const name = String(gift.name || 'A card');
      const spec = { title: WORDS.title, lead: WORDS.from, imageUrl: pictureOf(gift), alt: `${name} card`, name, body: String(gift.message || ''), ok: WORDS.ok, cancel: WORDS.later };
      const yes = typeof ui.gift === 'function' ? await ui.gift(spec) : await ui.confirm({ title: `${WORDS.title}: ${name.toUpperCase()}`, body: spec.body, ok: spec.ok, cancel: spec.cancel });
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
      await ui.show(got.award ? WORDS.award(Object.assign({ name }, got)) : WORDS.added(got.name || name));
      return 'collected';
    }

    /** Called with every /v1/me answer: queues a gift window for each new gift, over the home screen. */
    function take(m) {
      const list = m && Array.isArray(m.gifts) ? m.gifts.filter(g => g && typeof g.id === 'string' && !asked.has(g.id)) : [];
      list.forEach(g => {
        asked.add(g.id);
        chain = chain.then(() => new Promise(done => whenHome(() => open(g).then(done, done))));
      });
      return list.length;
    }

    return { take, WORDS };
  }

  GB.CardGifts = { create, pictureOf, WORDS };
})(globalThis.GBlinko = globalThis.GBlinko || {});
