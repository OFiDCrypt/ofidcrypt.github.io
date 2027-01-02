/**
 * CARD SWAPS, step 1 of 3: online (Madden, Dec 29: "I want to do all 3 for optimal offline experience"). Two players swap one card copy for
 * one card copy, in person, through the points engine (its src/cardSwaps.js). Only for players with the game feature `card-swaps` on
 * (admin.giddys.ca, Testing > Game tests; testers by default), and only for cards the account holds (not cards kept on this phone alone).
 *
 * The flow, started by SWAP under a card in the card viewer (view/cardViewer.js -> bridge.action('card-swap') -> engineHost.js -> start()):
 *   1. "Swap <card>?"  OFFER IT  makes a swap and shows its 6-character code; the other player's phone answers with HAVE A SWAP CODE?.
 *   2. Once both cards are on the table, each phone shows both: what you give and what you get, with each copy number.
 *   3. Each player taps SWAP. The engine moves both copies at once, only after the second SWAP, and only for exactly the cards shown
 *      (each SWAP sends the hash of the terms it was shown: src/swaps/terms.js on the engine).
 * NOT NOW or CANCEL SWAP at any point before both SWAPs ends the swap for both players; nothing moves.
 *
 * Steps 2 (offline agreements signed on each phone) and 3 (the shared cabin-link relay) add new ways to carry the same terms and yeses; the
 * windows here stay the same. Copy numbers are shown in these windows as words, never on the card's face (they live under the peel strip:
 * "NFTs are always under sticker", Madden, Dec 29).
 *
 *   GB.CardSwaps.create({ request, ui, refreshMe, features, altPicked, wait, offline }) -> { start({ card, name }), available(), readCopies(), cachedCopies() }
 *     offline: GB.OfflineSwaps instance (step 2): used when the phone has no signal
 *     request: engineHost's request(method, path, body); ui: engineHost's domUi (confirm, prompt, swap, waiting, show)
 *     refreshMe(): reloads the account after a swap, so the collection shows the new card; features: GB.GameFeatures
 *     altPicked: what ui.confirm answers for its quieter third choice (engineHost's ALT_PICKED); wait(ms): a pause between looks (tests pass a quick one)
 */
(function (GB) {
  'use strict';

  const FEATURE = 'card-swaps';
  const LOOK_MS = 2500;          // how often a waiting phone asks the engine how the swap stands
  const LOOK_FOR_MS = 11 * 60000; // longest wait (the engine ends a swap after 10 minutes anyway)
  const COPIES = 'giddys-blinko-swap-copies';   // this account's copies as last read online, for offline swaps

  const WORDS = {
    start: name => ({
      title: `Swap ${name}?`,
      body: 'Swap this card for one of another player\u2019s, face to face. One of you offers a card and shows a code, the other types the code and picks a card to give back.',
      ok: 'OFFER IT',
      cancel: 'NOT NOW',
      alt: { lead: 'HAVE A SWAP CODE?', link: 'ENTER CODE' },
    }),
    code: {
      title: 'Enter the swap code',
      body: 'Type the 6-character code on the other player\u2019s phone.',
      placeholder: 'CODE',
      ok: 'NEXT',
      cancel: 'CANCEL',
    },
    waitCode: code => ({
      title: 'Your swap code',
      big: code,
      body: 'Ask the other player to open a card in Blinko, tap SWAP, then ENTER CODE and type this code. It works for 10 minutes.',
      cancel: 'CANCEL SWAP',
    }),
    review: them => ({
      title: 'Swap these cards?',
      body: `Both of you tap SWAP. The cards change hands only once you and ${them} both have.`,
      ok: 'SWAP',
      cancel: 'NOT NOW',
    }),
    waitYes: them => ({
      title: `Waiting for ${them}`,
      body: `${them} still needs to tap SWAP. Nothing moves until they do.`,
      cancel: 'CANCEL SWAP',
    }),
    done: (got, them) => ({ title: 'Swapped', body: `${got} from ${them} is in your collection now.` }),
    copyLine: n => `Copy No. ${n}, under the sticker`,
    phoneOnly: name => ({
      title: 'Not on your account yet',
      body: `${name} is kept on this phone only, so it can\u2019t be swapped. Cards from rounds played signed in can be.`,
    }),
    errors: {
      network: { title: 'No connection', body: 'Swaps need a connection for now. Nothing changed in your collection.' },
      swaps_off: { title: 'Swaps aren\u2019t on yet', body: 'Card swaps aren\u2019t on for this account yet.' },
      swaps_off_for_them: {
        title: 'Swaps aren\u2019t on for them',
        body: 'Card swaps aren\u2019t on for the other player\u2019s account yet.',
      },
      unknown_code: { title: 'Code not found', body: 'No open swap has that code. Check it, or ask for a new one.' },
      own_swap: { title: 'That\u2019s your own code', body: 'The other player types this code on their phone.' },
      copy_in_swap: { title: 'Already in a swap', body: 'This card is in another swap right now. Finish or cancel that one first.' },
      too_many_swaps: { title: 'Too many swaps going', body: 'You have 3 swaps going. Finish or cancel one first.' },
      swap_expired: { title: 'Swap ran out of time', body: 'This swap ended after 10 minutes. Nothing changed in your collection.' },
      swap_cancelled: { title: 'Swap cancelled', body: 'This swap was cancelled. Nothing changed in your collection.' },
      terms_changed: {
        title: 'The swap changed',
        body: 'This swap changed since you looked. Nothing moved. Start again to see both cards.',
      },
      other: { title: 'Swap didn\u2019t go through', body: 'Something went wrong. Nothing changed in your collection.' },
    },
  };

  // The family version (src/familyMode.js, Dec 30): no player names in any swap window, and a safety line in the first one.
  const family = () => !!(GB.Family && GB.Family.on());
  const themOf = who => (!family() && who && who.name) || 'the other player';
  const startWords = name => { const w = WORDS.start(name); return family() ? Object.assign({}, w, { body: `${w.body} ${GB.Family.WORDS.swapSafety}` }) : w; };

  /** The card's picture for the windows: the game's own file when it has one (cardGifts.js picks it the same way), else the engine's. */
  const pictureOf = side => (GB.CardGifts && GB.CardGifts.pictureOf ? GB.CardGifts.pictureOf({ card: side.card, image: side.image }) : side.image) || null;
  const cardFor = side => ({ name: String(side.name || side.card), imageUrl: pictureOf(side), copy: WORDS.copyLine(side.copy) });

  function create({ request, ui, refreshMe, features, altPicked, wait, offline }) {
    const pause = wait || (ms => new Promise(r => setTimeout(r, ms)));
    const available = () => !!(features && features.on && features.on(FEATURE) === true);
    let busy = false;   // one swap window at a time on this phone

    const sayError = e => {
      const w = WORDS.errors[(e && e.status === 0) ? 'network' : (e && e.code)] || WORDS.errors.other;
      return ui.show(w);
    };

    /** This account's copies, read now and kept on the phone for offline swaps (step 2 gives from this list with no signal). */
    async function readCopies() {
      const r = await request('GET', '/v1/me/cards/copies?game=blinko');
      const list = (r.copies || []).map(c => ({ card: c.card, copy: c.copy }));
      try { globalThis.localStorage.setItem(COPIES, JSON.stringify({ at: Date.now(), copies: list })); } catch (e) { /* private mode */ }
      return list;
    }
    const cachedCopies = () => { try { return (JSON.parse(globalThis.localStorage.getItem(COPIES) || 'null') || {}).copies || []; } catch (e) { return []; } };
    /** This account's copy of the card to give: the newest (highest number), so lower numbers stay with the player. */
    async function copyToGive(card) {
      const mine = (await readCopies()).filter(c => c.card === card).sort((a, b) => b.copy - a.copy);
      return mine[0] || null;
    }

    /** Asks the engine every LOOK_MS until test(swap) is true, the player cancels, or time runs out. -> the swap, or null if cancelled. */
    async function watch(id, test, dialog) {
      const until = Date.now() + LOOK_FOR_MS;
      let cancelled = false;
      dialog.closed.then(c => { if (c) cancelled = true; });
      while (!cancelled && Date.now() < until) {
        await pause(LOOK_MS);
        if (cancelled) break;
        let s;
        try { s = (await request('GET', `/v1/swaps/${encodeURIComponent(id)}`)).swap; } catch (e) { if (e && e.status === 0) continue; throw e; }   // a dropped look: ask again
        if (test(s) || s.status === 'expired' || s.status === 'cancelled') { dialog.close(); return s; }
      }
      if (cancelled) { try { await request('POST', `/v1/swaps/${encodeURIComponent(id)}/cancel`); } catch (e) { /* it ends by itself after 10 minutes */ } return null; }
      dialog.close();
      return { status: 'expired' };
    }

    /** Both cards shown; SWAP sends this phone's yes. Then waits for the other yes. Ends with the result window. */
    async function review(s) {
      const them = themOf(s.them);
      const yes = await ui.swap(Object.assign(WORDS.review(them), { give: cardFor(s.you.gives), get: cardFor(s.them.gives) }));
      if (!yes) { try { await request('POST', `/v1/swaps/${encodeURIComponent(s.id)}/cancel`); } catch (e) { /* ends by itself */ } return ui.show(WORDS.errors.swap_cancelled); }
      let now = (await request('POST', `/v1/swaps/${encodeURIComponent(s.id)}/confirm`, { terms: s.termsHash })).swap;
      if (now.status === 'ready') now = await watch(s.id, x => x.status === 'done', ui.waiting(WORDS.waitYes(them)));
      if (!now) return ui.show(WORDS.errors.swap_cancelled);
      if (now.status !== 'done') return ui.show(WORDS.errors[`swap_${now.status}`] || WORDS.errors.other);
      try { await refreshMe(); } catch (e) { /* the collection catches up on the next account refresh */ }
      return ui.show(WORDS.done(s.them.gives.name, them));
    }

    async function offer(give) {
      const s = (await request('POST', '/v1/swaps', { give })).swap;
      const ready = await watch(s.id, x => x.status === 'ready', ui.waiting(WORDS.waitCode(s.code)));
      if (!ready) return ui.show(WORDS.errors.swap_cancelled);
      if (ready.status !== 'ready') return ui.show(WORDS.errors[`swap_${ready.status}`] || WORDS.errors.other);
      return review(ready);
    }

    async function answer(give) {
      const code = await ui.prompt(WORDS.code);
      if (!code) return;
      const s = (await request('POST', '/v1/swaps/join', { code: String(code).trim(), give })).swap;
      return review(s);
    }

    /** From the card viewer's SWAP button: { card: kind id, name }. */
    async function start({ card, name }) {
      if (busy || !available()) return;
      busy = true;
      try {
        // No signal: the offline way (src/offlineSwaps.js), with the copies as last read online
        if (offline && globalThis.navigator && globalThis.navigator.onLine === false) return await offline.start({ card, name });
        let copy;
        try { copy = await copyToGive(card); }
        catch (e) { if (offline && e && e.status === 0) return await offline.start({ card, name }); throw e; }
        if (!copy) return ui.show(WORDS.phoneOnly(name));
        const pick = await ui.confirm(startWords(name));
        const give = { card, copy: copy.copy };
        if (pick === altPicked) await answer(give);
        else if (pick) await offer(give);
      } catch (e) { await sayError(e); }
      finally { busy = false; }
    }

    return { start, available, readCopies, cachedCopies };
  }

  GB.CardSwaps = { create, WORDS, FEATURE, themOf, startWords };
})(globalThis.GBlinko = globalThis.GBlinko || {});
