/**
 * CARD SWAPS, step 2 of 3: offline (Madden, Dec 30: "Build offline swaps"). Two players with no signal agree a swap face to face by showing
 * each other QR codes. Each phone signs the same terms text (src/swapTerms.js) with its own key (src/swapKeys.js). Nothing moves on the
 * phones: whichever phone gets signal first sends the agreement, and the points engine checks both signatures and moves both cards at once
 * (POST /v1/swaps/offline, the engine's src/cardSwaps.js). If a card changed hands in the meantime, nothing moves.
 *
 * Three codes, scanned in turn (a phone that can't scan copies the code instead and the other pastes it):
 *   1. OFFER   phone A shows: the swap id, A's player, card, copy, name and public key, and the time limit (3 days)
 *   2. ANSWER  phone B scans it, picks to give the card it opened, sees both cards, taps SWAP: B signs and shows its answer (B's side + yes)
 *   3. FINISH  phone A scans that, checks B's yes, sees both cards, taps SWAP: A signs, keeps the whole agreement and shows its own yes,
 *              which phone B scans so it holds the whole agreement too. Either phone can then send it.
 * The whole agreement waits in this phone's outbox (localStorage) until it is sent; sync() sends it when signal comes back.
 *
 * Step 3 (the shared cabin-link relay) carries these same three codes between the phones over a link instead of the camera.
 *
 *   GB.OfflineSwaps.create({ request, ui, keys, me, copies, refreshMe, whenHome, altPicked, now }) -> { start({ card, name }), sync() }
 *     keys: GB.SwapKeys instance; me(): { id, name } of this account (kept on the phone); copies(): this account's copies as last read online
 */
(function (GB) {
  'use strict';

  const PREFIX = 'GBSW1:';               // every code starts with this, so a wrong code is caught at once
  const OUTBOX = 'giddys-blinko-swap-outbox';
  const WAIT_MS = 3 * 86400000;          // how long an agreement can wait for signal (the engine's OFFLINE_MS)

  const WORDS = {
    start: name => ({ title: `Swap ${name} with no signal?`, body: 'You can still swap face to face. One of you shows a code, the other scans it, then you scan each other\u2019s codes. The swap goes through once either phone has signal.', ok: 'SHOW MY CODE', cancel: 'NOT NOW', alt: { lead: 'THEY SHOWED A CODE?', link: 'SCAN IT' } }),
    notSetUp: { title: 'Offline swaps aren\u2019t set up yet', body: 'Open Blinko once with signal while signed in, and this phone is ready for swaps with no signal.' },
    offer: { title: 'Let them scan this', body: 'On their phone: open a card, tap SWAP, then SCAN IT. Then tap NEXT to scan their answer.', ok: 'NEXT', cancel: 'CANCEL' },
    scanOffer: { title: 'Scan their code', body: 'Point the camera at the code on the other player\u2019s phone.' },
    scanAnswer: { title: 'Scan their answer', body: 'Point the camera at the code on the other player\u2019s phone.' },
    scanFinish: { title: 'Scan their last code', body: 'Their phone now shows its yes. Scan it so this phone can send the swap too.' },
    review: them => ({ title: 'Swap these cards?', body: `Tap SWAP to say yes. The cards change hands once either phone has signal and the swap reaches the server. ${them} says yes on their phone too.`, ok: 'SWAP', cancel: 'NOT NOW' }),
    answer: them => ({ title: `Let ${them} scan this`, body: 'This is your yes. Then tap NEXT to scan their last code.', ok: 'NEXT', cancel: 'CANCEL' }),
    finish: them => ({ title: `Let ${them} scan this`, body: 'This is your yes. The swap goes through once either phone has signal.', ok: 'DONE', cancel: 'CANCEL' }),
    saved: them => ({ title: 'Swap saved', body: `Your swap with ${them} goes through when this phone or theirs has signal. You\u2019ll see it in your collection then.` }),
    wrong: { title: 'That isn\u2019t the right code', body: 'Scan the code from the other player\u2019s Blinko swap screen.' },
    badYes: { title: 'Their yes doesn\u2019t match', body: 'The code didn\u2019t match these two cards. Nothing was saved. Start the swap again.' },
    went: (got, them) => ({ title: 'Swap went through', body: `${got} from ${them} is in your collection now.` }),
    gone: them => ({ title: 'Swap didn\u2019t go through', body: `One of the cards in your swap with ${them} had changed hands before the swap reached the server. Nothing moved.` }),
    refused: them => ({ title: 'Swap didn\u2019t go through', body: `The server couldn\u2019t accept your swap with ${them}. Nothing moved.` }),
    expired: them => ({ title: 'Swap ran out of time', body: `Your swap with ${them} waited more than 3 days for signal. Nothing moved.` }),
  };

  // ---- codes: JSON in base64url after the prefix ----
  const pack = obj => PREFIX + GB.SwapKeys._b64u(new TextEncoder().encode(JSON.stringify(obj)));
  function unpack(code, type) {
    try {
      const s = String(code || '').trim();
      if (!s.startsWith(PREFIX)) return null;
      const o = JSON.parse(new TextDecoder().decode(GB.SwapKeys._unb64u(s.slice(PREFIX.length))));
      return o && o.t === type ? o : null;
    } catch (e) { return null; }
  }
  const newId = () => { const b = new Uint8Array(12); globalThis.crypto.getRandomValues(b); return 'swo_' + GB.SwapKeys._b64u(b); };
  const sideOf = x => ({ player: x.player, card: x.card, copy: x.copy });
  const nameOfCard = id => { const k = (((GB.CONFIG || {}).card || {}).kinds || []).find(c => c.id === id); return k ? k.name : id; };
  const cardView = (id, copy) => ({ name: nameOfCard(id), imageUrl: GB.CardGifts && GB.CardGifts.pictureOf ? GB.CardGifts.pictureOf({ card: id }) : null, copy: GB.CardSwaps ? GB.CardSwaps.WORDS.copyLine(copy) : `Copy No. ${copy}` });
  const qrOf = code => (globalThis.kcQR ? globalThis.kcQR(code, { ecl: 'L' }).svg : null);

  function create({ request, ui, keys, me, copies, refreshMe, whenHome, altPicked, now }) {
    const clock = now || (() => Date.now());
    const outbox = {
      all: () => { try { return JSON.parse(globalThis.localStorage.getItem(OUTBOX) || '[]'); } catch (e) { return []; } },
      put: list => { try { globalThis.localStorage.setItem(OUTBOX, JSON.stringify(list)); } catch (e) { /* private mode: the other phone still holds it */ } },
      add: ag => outbox.put(outbox.all().filter(x => x.id !== ag.id).concat([ag])),
      drop: id => outbox.put(outbox.all().filter(x => x.id !== id)),
    };
    const give = card => (copies() || []).filter(c => c.card === card).sort((x, y) => y.copy - x.copy)[0] || null;   // newest copy, as online

    /** Shows a code until the player taps ok (true) or cancel (false). */
    const show = (words, code) => ui.qr(Object.assign({}, words, { svg: qrOf(code), copyText: code }));
    /** Scans (or takes a pasted) code of this type; a wrong code asks again once. */
    async function scanFor(words, type) {
      for (let tries = 0; tries < 2; tries++) {
        const got = await ui.scan(words);
        if (got == null) return null;
        const o = unpack(got, type);
        if (o) return o;
        await ui.show(WORDS.wrong);
      }
      return null;
    }

    // ---- phone A: offers, checks the answer, signs last ----
    async function offer(card, mine) {
      const id = newId(), until = clock() + WAIT_MS, who = me();
      const a = { player: who.id, card, copy: mine.copy, name: who.name, key: await keys.publicKey() };
      if (!(await show(WORDS.offer, pack({ t: 'o', id, until, a })))) return;
      const ans = await scanFor(WORDS.scanAnswer, 'a');
      if (!ans || ans.id !== id || !ans.b || ans.b.player === a.player) return ans ? ui.show(WORDS.wrong) : undefined;
      const text = GB.SwapTerms.text({ id, a: sideOf(a), b: sideOf(ans.b), until });
      if (!(await GB.SwapKeys.verify(ans.b.key, text, ans.sigB))) return ui.show(WORDS.badYes);
      const them = ans.b.name || 'the other player';
      if (!(await ui.swap(Object.assign(WORDS.review(them), { give: cardView(a.card, a.copy), get: cardView(ans.b.card, ans.b.copy) })))) return;
      const sigA = await keys.sign(text);
      outbox.add({ id, a: sideOf(a), b: sideOf(ans.b), until, sigA, sigB: ans.sigB, me: 'a', them, got: ans.b.card });
      await show(WORDS.finish(them), pack({ t: 'f', id, sigA }));
      sync();
      return ui.show(WORDS.saved(them));
    }

    // ---- phone B: scans the offer, signs, shows its answer, scans A's yes ----
    async function answer(card, mine) {
      const off = await scanFor(WORDS.scanOffer, 'o');
      if (!off) return;
      const who = me();
      if (!off.a || off.a.player === who.id || !(off.until > clock())) return ui.show(WORDS.wrong);
      const b = { player: who.id, card, copy: mine.copy, name: who.name, key: await keys.publicKey() };
      const text = GB.SwapTerms.text({ id: off.id, a: sideOf(off.a), b: sideOf(b), until: off.until });
      const them = off.a.name || 'the other player';
      if (!(await ui.swap(Object.assign(WORDS.review(them), { give: cardView(b.card, b.copy), get: cardView(off.a.card, off.a.copy) })))) return;
      const sigB = await keys.sign(text);
      if (!(await show(WORDS.answer(them), pack({ t: 'a', id: off.id, b, sigB })))) return;
      const fin = await scanFor(WORDS.scanFinish, 'f');
      // Without A's last code this phone can't send the swap, but A's phone holds it and sends it: the swap still goes through.
      if (fin && fin.id === off.id && await GB.SwapKeys.verify(off.a.key, text, fin.sigA)) {
        outbox.add({ id: off.id, a: sideOf(off.a), b: sideOf(b), until: off.until, sigA: fin.sigA, sigB, me: 'b', them, got: off.a.card });
        sync();
      }
      return ui.show(WORDS.saved(them));
    }

    /** From the card viewer's SWAP button when there is no signal. */
    async function start({ card, name }) {
      const who = me();
      if (!who || !who.id || !keys.registeredFor(who.id)) return ui.show(WORDS.notSetUp);
      const mine = give(card);
      if (!mine) return ui.show(GB.CardSwaps.WORDS.phoneOnly(name));
      const pick = await ui.confirm(WORDS.start(name));
      if (pick === altPicked) return answer(card, mine);
      if (pick) return offer(card, mine);
    }

    let syncing = null;
    /** Sends every saved agreement; keeps those that couldn't reach the server (no signal) for next time. */
    function sync() {
      if (syncing) return syncing;
      syncing = (async () => {
        let changed = false;
        for (const ag of outbox.all()) {
          let r;
          try { r = await request('POST', '/v1/swaps/offline', { id: ag.id, a: ag.a, b: ag.b, until: ag.until, sigA: ag.sigA, sigB: ag.sigB }); }
          catch (e) {
            if (!e || e.status === 0 || e.status === 401 || e.status === 429 || e.status >= 500) continue;   // no signal, not signed in yet, or busy: try later
            outbox.drop(ag.id);
            whenHome(() => ui.show(e.code === 'swap_expired' ? WORDS.expired(ag.them) : WORDS.refused(ag.them)));
            continue;
          }
          outbox.drop(ag.id);
          const s = r.swap || {};
          if (s.status === 'done') { changed = true; whenHome(() => ui.show(WORDS.went(nameOfCard(ag.got), ag.them))); }
          else whenHome(() => ui.show(WORDS.gone(ag.them)));
        }
        if (changed) { try { await refreshMe(); } catch (e) { /* the collection catches up next time */ } }
      })().finally(() => { syncing = null; });
      return syncing;
    }

    return { start, sync, waiting: () => outbox.all().length };
  }

  GB.OfflineSwaps = { create, WORDS, pack, unpack, PREFIX };
})(globalThis.GBlinko = globalThis.GBlinko || {});
