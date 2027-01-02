/**
 * CARD SWAPS, steps 2 and 3: offline and nearby (Madden, Dec 30: "Build offline swaps"; then "Also swap over a link": Bluetooth in the Play
 * app with Wi-Fi as the fallback, built so the iPhone app can follow). Two players with no signal agree a swap face to face. Each phone signs
 * the same terms text (src/swapTerms.js) with its own key (src/swapKeys.js). Nothing moves on the phones: whichever phone gets signal first
 * sends the agreement, and the points engine checks both signatures and moves both cards at once (POST /v1/swaps/offline, the engine's
 * src/cardSwaps.js). If a card changed hands in the meantime, nothing moves.
 *
 * Every swap is the same three messages, whatever carries them:
 *   OFFER   phone A: the swap id, A's player, card, copy, name and public key, and the time limit (3 days)
 *   ANSWER  phone B, after B saw both cards and tapped SWAP: B's side and B's signed yes
 *   FINISH  phone A, after A checked B's yes, saw both cards and tapped SWAP: A's signed yes. Then both phones hold the whole agreement.
 * What carries them is a TRANSPORT (below); runOffer / runAnswer don't know which:
 *   nearby  the shared cabin-link link (vendor/cabin-link/link.js, window.CabinLink) over Bluetooth: the CabinBle plug-in in the Play app
 *           (mobile/android .../CabinBlePlugin.java; the iPhone app gets a plug-in with the same calls next). The phones find each other,
 *           both screens show the same 4-character match code, and the three messages go over the link with no scanning.
 *   codes   QR codes, scanned in turn (a phone that can't scan sends its code with COPY CODE and the other pastes it). When the phones share
 *           Wi-Fi or a hotspot, the offer and answer codes also carry a Wi-Fi link (WebRTC, no servers), and the finish goes over that link:
 *           two scans instead of three. With no shared Wi-Fi the third code shows and is scanned as before.
 * Every review shows a match code, so two people in a crowd can check that they are swapping with each other (from Grok's notes, Dec 30).
 * Saved agreements wait in this phone's outbox (localStorage) until sent: sync() sends them when signal comes back, and pendingLine() is the
 * card book's line meanwhile, so no card shows as yours before the server says so (view/cardBook.js).
 *
 *   GB.OfflineSwaps.create({ request, ui, keys, me, copies, refreshMe, whenHome, altPicked, now, link }) -> { start({ card, name }), sync(), waiting() }
 *     keys: GB.SwapKeys instance; me(): { id, name } of this account (kept on the phone); copies(): this account's copies as last read online
 *     link: window.CabinLink by default (tests pass a stand-in)
 */
(function (GB) {
  'use strict';

  const PREFIX = 'GBSW1:';               // every code starts with this, so a wrong code is caught at once
  const OUTBOX = 'giddys-blinko-swap-outbox';
  const WAIT_MS = 3 * 86400000;          // how long an agreement can wait for signal (the engine's OFFLINE_MS)
  const APP = 'blinko-swap';             // the link's app name: a Trip Sheet rider phone on the same Bluetooth service is not a swap partner
  const WIFI_WAIT_MS = 6000;             // after the answer is scanned, how long phone A waits for the Wi-Fi link before showing the third code
  const MSG_MS = 120000;                 // how long a linked phone waits for the other player's next step

  const WORDS = {
    start: name => ({
      title: `Swap ${name} with no signal?`,
      body: 'You can still swap face to face. One of you shows a code, the other scans it, then you scan each other\u2019s codes. The swap goes through once either phone has signal.',
      ok: 'SHOW MY CODE',
      cancel: 'NOT NOW',
      alt: { lead: 'THEY SHOWED A CODE?', link: 'SCAN IT' },
    }),
    nearby: name => ({
      title: `Swap ${name} nearby?`,
      body: 'You both open a card, tap SWAP, then FIND NEARBY. Your phones find each other by Bluetooth, with no signal needed.',
      ok: 'FIND NEARBY',
      cancel: 'NOT NOW',
      alt: { lead: 'NO BLUETOOTH?', link: 'USE QR CODES' },
    }),
    finding: {
      title: 'Phones nearby',
      body: 'Tap their name when it shows. They can tap yours instead.',
      empty: 'Looking for Blinko players. Ask them to tap SWAP, then FIND NEARBY.',
      cancel: 'CANCEL',
    },
    noBluetooth: {
      title: 'Bluetooth isn\u2019t ready',
      body: 'Turn Bluetooth on and allow Nearby devices for Blinko, then try again. Or tap NO BLUETOOTH? to use QR codes.',
    },
    linked: (them, code) => ({
      title: `Linked with ${them}`,
      body: 'Check that both phones show this code. If they don\u2019t, cancel and try again.',
      big: code,
      ok: 'IT MATCHES',
      cancel: 'CANCEL',
    }),
    linkLost: { title: 'The link dropped', body: 'The phones stopped talking before the swap finished, so nothing was saved. Try again.' },
    waitThem: them => ({
      title: `Waiting for ${them}`,
      body: `${them} is looking at both cards. Nothing is saved until you both tap SWAP.`,
      cancel: 'CANCEL',
    }),
    notSetUp: {
      title: 'Offline swaps aren\u2019t set up yet',
      body: 'Open Blinko once with signal while signed in, and this phone is ready for swaps with no signal.',
    },
    offer: {
      title: 'Let them scan this',
      body: 'On their phone: open a card, tap SWAP, then SCAN IT. Then tap NEXT to scan their answer.',
      ok: 'NEXT',
      cancel: 'CANCEL',
    },
    scanOffer: { title: 'Scan their code', body: 'Point the camera at the code on the other player\u2019s phone.' },
    scanAnswer: { title: 'Scan their answer', body: 'Point the camera at the code on the other player\u2019s phone.' },
    scanFinish: { title: 'Scan their last code', body: 'Their phone now shows its yes. Scan it so this phone can send the swap too.' },
    review: (them, code) => ({
      title: 'Swap these cards?',
      body: `Match code ${code}. Check that ${them}\u2019s phone shows it too, then tap SWAP. The cards change hands once either phone has signal.`,
      ok: 'SWAP',
      cancel: 'NOT NOW',
    }),
    answer: them => ({
      title: `Let ${them} scan this`,
      body: 'This is your yes. Then tap NEXT to scan their last code.',
      ok: 'NEXT',
      cancel: 'CANCEL',
    }),
    finish: them => ({
      title: `Let ${them} scan this`,
      body: 'This is your yes. The swap goes through once either phone has signal.',
      ok: 'DONE',
      cancel: 'CANCEL',
    }),
    saved: them => ({
      title: 'Swap saved',
      body: `Your swap with ${them} goes through when this phone or theirs has signal. You\u2019ll see it in your collection then.`,
    }),
    wrong: { title: 'That isn\u2019t the right code', body: 'Scan the code from the other player\u2019s Blinko swap screen.' },
    badYes: {
      title: 'Their yes doesn\u2019t match',
      body: 'The code didn\u2019t match these two cards. Nothing was saved. Start the swap again.',
    },
    went: (got, them) => ({ title: 'Swap went through', body: `${got} from ${them} is in your collection now.` }),
    gone: them => ({
      title: 'Swap didn\u2019t go through',
      body: `One of the cards in your swap with ${them} had changed hands before the swap reached the server. Nothing moved.`,
    }),
    refused: them => ({
      title: 'Swap didn\u2019t go through',
      body: `The server couldn\u2019t accept your swap with ${them}. Nothing moved.`,
    }),
    expired: them => ({ title: 'Swap ran out of time', body: `Your swap with ${them} waited more than 3 days for signal. Nothing moved.` }),
    /** The card book's line while swaps wait (Grok's "pending swap" idea): never a card shown as yours before the server confirms it. */
    pending: list =>
      list.length === 1
        ? `Swap waiting for signal: ${nameOfCard(list[0].got)} from ${list[0].them}`
        : `${list.length} swaps waiting for signal`,
  };

  // ---- small helpers ----
  const codes = () => globalThis.CabinCodes;   // vendor/cabin-link/codes.js, the packing Cabin Link's own pages use
  const pack = obj => codes().packJSON(PREFIX, obj);
  function unpack(code, type) { const o = codes().unpackJSON(PREFIX, code); return o && o.t === type ? o : null; }
  const newId = () => { const b = new Uint8Array(12); globalThis.crypto.getRandomValues(b); return 'swo_' + codes().b64u(b); };
  const sideOf = x => ({ player: x.player, card: x.card, copy: x.copy });
  // The family version (src/familyMode.js, Dec 30): the swap's messages carry no player name, and the windows show none.
  const familyOn = () => !!(GB.Family && GB.Family.on());
  const nameToSend = who => (familyOn() ? undefined : who && who.name);
  const themOf = side => (!familyOn() && side && side.name) || 'the other player';
  const nameOfCard = id => { const k = (((GB.CONFIG || {}).card || {}).kinds || []).find(c => c.id === id); return k ? k.name : id; };
  const cardView = (id, copy) => ({
    name: nameOfCard(id),
    imageUrl: GB.CardGifts && GB.CardGifts.pictureOf ? GB.CardGifts.pictureOf({ card: id }) : null,
    copy: GB.CardSwaps ? GB.CardSwaps.WORDS.copyLine(copy) : `Copy No. ${copy}`,
  });
  /** A QR code's SVG, or null when there is no QR maker or the text is too long for one. */
  const qrOf = code => { try { return globalThis.kcQR ? globalThis.kcQR(code, { ecl: 'L' }).svg : null; } catch (e) { return null; } };
  const outboxAll = () => { try { return JSON.parse(globalThis.localStorage.getItem(OUTBOX) || '[]'); } catch (e) { return []; } };

  /** A link's swap messages, kept until asked for: the other phone may send before this one is ready to read (still on IT MATCHES). */
  function inboxOf(lk) {
    const got = [], waiters = [];
    lk.on('swap', m => { const w = waiters.shift(); if (w) w.ok(m); else got.push(m); });
    lk.onClose(() => { while (waiters.length) waiters.shift().no(new Error('closed')); });
    return {
      next: ms => (got.length ? Promise.resolve(got.shift()) : new Promise((ok, no) => {
        const t = setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) waiters.splice(i, 1); no(new Error('timeout')); }, ms);
        const w = { ok: m => { clearTimeout(t); ok(m); }, no: e => { clearTimeout(t); no(e); } };
        if (lk.open === false) w.no(new Error('closed')); else waiters.push(w);
      })),
    };
  }

  function create({ request, ui, keys, me, copies, refreshMe, whenHome, altPicked, now, link }) {
    const clock = now || (() => Date.now());
    const L = () => link || globalThis.CabinLink || null;
    const outbox = {
      all: outboxAll,
      put: list => { try { globalThis.localStorage.setItem(OUTBOX, JSON.stringify(list)); } catch (e) { /* private mode: the other phone still holds it */ } },
      add: ag => outbox.put(outbox.all().filter(x => x.id !== ag.id).concat([ag])),
      drop: id => outbox.put(outbox.all().filter(x => x.id !== id)),
    };
    const give = card => (copies() || []).filter(c => c.card === card).sort((x, y) => y.copy - x.copy)[0] || null;   // newest copy, as online

    // ==================== the swap itself: the same steps over any transport ====================
    // A transport: match(id, player) -> the 4 characters both screens show; sendOffer / sendAnswer (msg, them) -> true to go on;
    // getAnswer / getOffer / getFinish (them) -> the other phone's message or null; sendFinish(msg, them); cancel().

    /** Phone A: offers, checks B's yes, signs last. */
    async function runOffer(t, card, mine) {
      const id = newId(), until = clock() + WAIT_MS, who = me();
      const a = { player: who.id, card, copy: mine.copy, name: nameToSend(who), key: await keys.publicKey(who.id) };
      if (!(await t.sendOffer({ t: 'o', id, until, a }))) return t.cancel();
      const ans = await t.getAnswer();
      if (!ans) return t.cancel();
      if (ans.id !== id || !ans.b || ans.b.player === a.player) { t.cancel(); return ui.show(WORDS.wrong); }
      const text = GB.SwapTerms.text({ id, a: sideOf(a), b: sideOf(ans.b), until });
      if (!(await GB.SwapKeys.verify(ans.b.key, text, ans.sigB))) { t.cancel(); return ui.show(WORDS.badYes); }
      const them = themOf(ans.b);
      if (!(await ui.swap(Object.assign(WORDS.review(them, t.match(id, a.player)), { give: cardView(a.card, a.copy), get: cardView(ans.b.card, ans.b.copy) })))) return t.cancel();
      const sigA = await keys.sign(text, who.id);
      outbox.add({ id, a: sideOf(a), b: sideOf(ans.b), until, sigA, sigB: ans.sigB, me: 'a', them, got: ans.b.card });
      await t.sendFinish({ t: 'f', id, sigA }, them);
      sync();
      return ui.show(WORDS.saved(them));
    }

    /** Phone B: reads the offer, signs, sends its answer, keeps A's yes. */
    async function runAnswer(t, card, mine) {
      const off = await t.getOffer();
      if (!off) return t.cancel();
      const who = me();
      if (!off.a || off.a.player === who.id || !(off.until > clock())) { t.cancel(); return ui.show(WORDS.wrong); }
      const b = { player: who.id, card, copy: mine.copy, name: nameToSend(who), key: await keys.publicKey(who.id) };
      const text = GB.SwapTerms.text({ id: off.id, a: sideOf(off.a), b: sideOf(b), until: off.until });
      const them = themOf(off.a);
      if (!(await ui.swap(Object.assign(WORDS.review(them, t.match(off.id, off.a.player)), { give: cardView(b.card, b.copy), get: cardView(off.a.card, off.a.copy) })))) return t.cancel();
      const sigB = await keys.sign(text, who.id);
      if (!(await t.sendAnswer({ t: 'a', id: off.id, b, sigB }, them))) return t.cancel();
      const fin = await t.getFinish(them);
      // Without A's last message this phone can't send the swap, but A's phone holds it and sends it: the swap still goes through.
      if (fin && fin.id === off.id && await GB.SwapKeys.verify(off.a.key, text, fin.sigA)) {
        outbox.add({ id: off.id, a: sideOf(off.a), b: sideOf(b), until: off.until, sigA: fin.sigA, sigB, me: 'b', them, got: off.a.card });
        sync();
      }
      t.cancel();   // done with the link, if there was one
      return ui.show(WORDS.saved(them));
    }

    // ==================== transport 1: QR codes, with a Wi-Fi link riding along when the phones share Wi-Fi ====================

    /** Shows a code until the player taps ok (true) or cancel (false); `handle.close()` takes it down early. */
    const showCode = (words, code, handle) => ui.qr(Object.assign({}, words, { svg: qrOf(code), copyText: code, handle }));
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

    function codesTransport() {
      const CL = L();
      const wifiHere = !!(CL && CL.wifi && CL.wifi.available());
      let host = null, joined = null, wifiLink = null, inbox = null, wAnswer = null, finByWifi = null;
      /** The code with the Wi-Fi description inside, when a QR code can still hold it (or there is no QR maker, as in tests); else without. */
      const withWifi = (msg, w) => { if (w) { const c = pack(Object.assign({}, msg, { w })); if (qrOf(c) || !globalThis.kcQR) return c; } return pack(msg); };
      const opened = pipeP => pipeP.then(p => CL.linkOver(p, { app: APP, name: nameToSend(me()) })).then(lk => { inbox = inboxOf(lk); wifiLink = lk; return lk; });
      return {
        match: (id, player) => (CL ? CL.matchCode(id, player) : String(id).slice(-4).toUpperCase()),
        cancel() { try { if (wifiLink) wifiLink.close(); if (host) host.close(); if (joined) joined.close(); } catch (e) { /* already gone */ } },
        // ---- phone A ----
        async sendOffer(msg) {
          let w = null;
          if (wifiHere) { try { host = await CL.wifi.host([]); w = await codes().pack(host.offer); } catch (e) { host = null; } }
          return showCode(WORDS.offer, withWifi(msg, w));
        },
        async getAnswer() {
          const ans = await scanFor(WORDS.scanAnswer, 'a');
          if (ans && ans.w && host) codes().unpack(ans.w).then(d => opened(host.accept(d))).catch(() => {});   // B answered the Wi-Fi link too
          return ans;
        },
        async sendFinish(msg, them) {
          const until = Date.now() + WIFI_WAIT_MS;
          while (host && !wifiLink && Date.now() < until) await new Promise(r => setTimeout(r, 200));
          if (wifiLink && wifiLink.open !== false) {
            try { wifiLink.send('swap', { code: pack(msg) }); setTimeout(() => this.cancel(), 3000); return; } catch (e) { /* the third code instead */ }
          }
          await showCode(WORDS.finish(them), pack(msg));
          this.cancel();
        },
        // ---- phone B ----
        async getOffer() {
          const off = await scanFor(WORDS.scanOffer, 'o');
          if (off && off.w && wifiHere) {
            try { joined = await CL.wifi.join(await codes().unpack(off.w), []); wAnswer = await codes().pack(joined.answer); opened(joined.pipe).catch(() => {}); }
            catch (e) { joined = null; wAnswer = null; }
          }
          return off;
        },
        /** The answer stays up until B taps NEXT, or until A's finish arrives over the Wi-Fi link (then there is no third code to scan). */
        async sendAnswer(msg, them) {
          const handle = { close() {} };
          let showing = true;
          if (joined) {
            (async () => {
              while (showing && !inbox) await new Promise(r => setTimeout(r, 300));   // the link opens a moment after A scans
              if (!showing || !inbox) return;
              const m = await inbox.next(MSG_MS).catch(() => null);
              const f = m && unpack(m.code, 'f');
              if (f && showing) { finByWifi = f; handle.close(); }
            })();
          }
          const next = await showCode(WORDS.answer(them), withWifi(msg, wAnswer), handle);
          showing = false;
          return next || !!finByWifi;
        },
        getFinish: () => (finByWifi ? Promise.resolve(finByWifi) : scanFor(WORDS.scanFinish, 'f')),
      };
    }

    // ==================== transport 2: nearby, over the shared cabin-link link (Bluetooth now; the iPhone plug-in next) ====================

    function linkTransport(lk, inbox) {
      async function waitFor(type, them) {
        const w = ui.waiting(WORDS.waitThem(them));
        let cancelled = false;
        w.closed.then(byPlayer => { if (byPlayer) { cancelled = true; lk.close(); } });
        try { const m = await inbox.next(MSG_MS); w.close(); return unpack(m.code, type); }
        catch (e) { w.close(); if (!cancelled) await ui.show(WORDS.linkLost); return null; }
      }
      const send = msg => { try { lk.send('swap', { code: pack(msg) }); return true; } catch (e) { return false; } };
      const themName = () => themOf(lk.them);
      return {
        match: () => lk.match,
        cancel: () => lk.close(),
        sendOffer: async msg => send(msg),
        getAnswer: () => waitFor('a', themName()),
        sendFinish: async msg => { send(msg); await new Promise(r => setTimeout(r, 1500)); lk.close(); },   // a moment for the last write to leave
        getOffer: () => waitFor('o', themName()),
        sendAnswer: async msg => send(msg),
        getFinish: () => waitFor('f', themName()),
      };
    }

    /** Finds a phone nearby by Bluetooth and links to it. -> { lk, inbox, role: 'a' (this phone tapped the other: it offers) | 'b' } or null. */
    async function findNearby() {
      const CL = L(), state = await CL.ble.available();
      if (!state || !state.available) { await ui.show(WORDS.noBluetooth); return null; }
      const who = me(), token = CL.token(), found = {};
      const list = ui.pick(Object.assign({}, WORDS.finding, { items: [] }));
      const refresh = () => list.update(Object.values(found).sort((x, y) => (y.rssi || -999) - (x.rssi || -999)).map(f => ({ id: f.id, label: f.name || 'Blinko player' })));
      let incoming = null;
      const incomingP = new Promise(resolve => { incoming = resolve; });
      const nearP = CL.ble.nearby({ token, name: nameToSend(who) }, f => { found[f.id] = f; refresh(); }, pipe => incoming(pipe));
      nearP.catch(() => list.close());
      const stop = () => nearP.then(n => n.stop(), () => {});
      const picked = await Promise.race([
        list.chosen.then(id => (id ? nearP.then(n => n.connect(id)).then(pipe => ({ pipe, role: 'a' })) : null)),
        incomingP.then(pipe => ({ pipe, role: 'b' })),
      ]).catch(() => null);
      list.close();
      if (!picked) { stop(); await (nearP.then(() => null, () => ui.show(WORDS.noBluetooth))); return null; }
      let lk;
      try { lk = await CL.linkOver(picked.pipe, { app: APP, name: nameToSend(who), token }); }
      catch (e) { stop(); await ui.show(WORDS.linkLost); return null; }
      const inbox = inboxOf(lk);   // before IT MATCHES, so an offer sent while this phone is still on that screen waits here
      lk.onClose(stop);            // stopping Bluetooth also ends the link, so only once the swap is over
      if ((await ui.confirm(WORDS.linked(themOf(lk.them), lk.match))) !== true) { lk.close(); return null; }
      return { lk, inbox, role: picked.role };
    }

    // ==================== start ====================

    /** From the card viewer's SWAP button when there is no signal. */
    async function start({ card, name }) {
      const who = me();
      if (!who || !who.id || !keys.registeredFor(who.id)) return ui.show(WORDS.notSetUp);
      const mine = give(card);
      if (!mine) return ui.show(GB.CardSwaps.WORDS.phoneOnly(name));
      const CL = L();
      if (CL && CL.ble && CL.ble.plugin() && ui.pick && globalThis.CabinCodes) {   // the Play app (and the iPhone app once it has the plug-in)
        const pick = await ui.confirm(WORDS.nearby(name));
        if (pick === true) {
          const n = await findNearby();
          if (!n) return;
          const t = linkTransport(n.lk, n.inbox);
          return n.role === 'a' ? runOffer(t, card, mine) : runAnswer(t, card, mine);
        }
        if (pick !== altPicked) return;   // NOT NOW; NO BLUETOOTH? goes on to the QR codes
      }
      const pick = await ui.confirm(familyOn() ? Object.assign({}, WORDS.start(name), { body: `${WORDS.start(name).body} ${GB.Family.WORDS.swapSafety}` }) : WORDS.start(name));
      if (pick === altPicked) return runAnswer(codesTransport(), card, mine);
      if (pick) return runOffer(codesTransport(), card, mine);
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

  /** The card book's line while swaps wait for signal (view/cardBook.js), or null when none wait. */
  const pendingLine = () => { const list = outboxAll(); return list.length ? WORDS.pending(list) : null; };

  GB.OfflineSwaps = { create, WORDS, pack, unpack, pendingLine, inboxOf, PREFIX, APP };
})(globalThis.GBlinko = globalThis.GBlinko || {});
